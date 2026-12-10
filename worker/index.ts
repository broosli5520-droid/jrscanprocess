import { Hono } from 'hono';
import type { Env, User } from './lib/util';
import { HttpError, bad, rateLimit, audit, J, getSettings } from './lib/util';
import { hashPassword, verifyPassword, verifySigned } from './lib/crypto';
import { createSession, destroySession, readSession } from './lib/auth';
import { pub } from './routes/public';
import { admin } from './routes/admin';
import { seoFor } from './seo';

type V = { Bindings: Env; Variables: { user: User; csrf: string } };
const app = new Hono<V>();

/* Security headers on every response */
app.use('*', async (c, next) => {
  await next();
  c.res = new Response(c.res.body, c.res); // responses from ASSETS/R2 have immutable headers
  const h = c.res.headers;
  if (/^\/assets\//.test(c.req.path)) h.set('Cache-Control', 'public, max-age=31536000, immutable');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (c.env.COOKIE_SECURE === 'true') h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (!h.has('Content-Security-Policy')) h.set('Content-Security-Policy', [
    "default-src 'self'", "script-src 'self' https://challenges.cloudflare.com", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://images.unsplash.com", "font-src 'self'", "connect-src 'self' https://challenges.cloudflare.com",
    "frame-src https://challenges.cloudflare.com https://www.google.com https://www.youtube-nocookie.com https://player.vimeo.com",
    "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
  ].join('; '));
  if (c.req.path.startsWith('/api/')) h.set('Cache-Control', h.get('Cache-Control') || 'no-store');
});

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message, fields: err.fields }, err.status as any);
  console.error(err); return c.json({ error: 'Something went wrong on our side. Please try again.' }, 500);
});

/* ---------------- auth ---------------- */
app.get('/api/auth/status', async c => {
  const n = (await c.env.DB.prepare('SELECT COUNT(*) n FROM users').first<any>()).n;
  const s = await readSession(c as any);
  return c.json({ setupNeeded: n === 0, user: s?.user || null, csrf: s?.csrf || null });
});
app.post('/api/auth/setup', async c => {
  await rateLimit(c as any, 'setup', 5, 900);
  const n = (await c.env.DB.prepare('SELECT COUNT(*) n FROM users').first<any>()).n;
  if (n > 0) throw new HttpError(403, 'Setup has already been completed.');
  const b = await c.req.json<any>();
  if (!c.env.SETUP_TOKEN || b.token !== c.env.SETUP_TOKEN) throw new HttpError(403, 'Setup token is not correct.');
  const email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Enter a valid email.');
  if (pw.length < 10 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw bad('Password must be at least 10 characters with letters and numbers.');
  const r = await c.env.DB.prepare('INSERT INTO users (email,name,role,pass_hash) VALUES (?,?,?,?) RETURNING id').bind(email, String(b.name || 'Owner').slice(0, 80), 'owner', await hashPassword(pw)).first<any>();
  const csrf = await createSession(c as any, r.id);
  c.set('user', { id: r.id, email, name: b.name, role: 'owner' }); await audit(c as any, 'setup', 'users', r.id);
  return c.json({ ok: true, csrf });
});
app.post('/api/auth/login', async c => {
  await rateLimit(c as any, 'login', 8, 900);
  const b = await c.req.json<any>().catch(() => ({}));
  const u = await c.env.DB.prepare('SELECT * FROM users WHERE email=? AND active=1').bind(String(b.email || '').trim().toLowerCase()).first<any>();
  const ok = u ? await verifyPassword(String(b.password || ''), u.pass_hash) : (await verifyPassword('x', 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'), false);
  if (!ok) throw new HttpError(401, 'Email or password is not correct.');
  const csrf = await createSession(c as any, u.id);
  await c.env.DB.prepare("UPDATE users SET last_login=datetime('now') WHERE id=?").bind(u.id).run();
  c.set('user', { id: u.id, email: u.email, name: u.name, role: u.role }); await audit(c as any, 'login', 'users', u.id);
  return c.json({ user: { id: u.id, email: u.email, name: u.name, role: u.role }, csrf });
});
app.post('/api/auth/logout', async c => { await destroySession(c as any); return c.json({ ok: true }); });

app.route('/api/public', pub);
app.route('/api/admin', admin);
app.all('/api/*', c => c.json({ error: 'Not found' }, 404));

/* ---------------- media (public) and private order files ---------------- */
app.get('/media/:id/:name?', async c => {
  const m = await c.env.DB.prepare('SELECT r2_key,mime FROM media WHERE id=?').bind(+c.req.param('id')).first<any>();
  if (!m) return c.text('Not found', 404);
  // demonstration photos hosted by Unsplash (free licence); replace them from the dashboard with JR's own photos
  if (m.r2_key.startsWith('https://images.unsplash.com/')) return c.redirect(m.r2_key, 302);
  if (m.r2_key.startsWith('demo/')) return c.env.ASSETS.fetch(new Request(new URL('/' + m.r2_key, c.req.url)));
  const o = await c.env.FILES.get(m.r2_key); if (!o) return c.text('Not found', 404);
  const h = new Headers(); o.writeHttpMetadata(h); h.set('Cache-Control', 'public, max-age=31536000, immutable'); h.set('ETag', o.httpEtag);
  if (m.mime === 'image/svg+xml') h.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  return new Response(o.body, { headers: h });
});
app.get('/files/:id', async c => {
  const path = `/files/${c.req.param('id')}`;
  if (!(await verifySigned(c.env.SIGNING_SECRET || 'dev-only-secret', path, c.req.query('exp') || null, c.req.query('sig') || null))) return c.text('This download link has expired. Open the order again in the dashboard.', 403);
  const s = await readSession(c as any); if (!s) return c.text('Please sign in to the dashboard to download customer files.', 401);
  const f = await c.env.DB.prepare('SELECT r2_key,filename,mime FROM order_files WHERE id=?').bind(+c.req.param('id')).first<any>();
  if (!f) return c.text('Not found', 404);
  const o = await c.env.FILES.get(f.r2_key); if (!o) return c.text('Not found', 404);
  return new Response(o.body, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${f.filename.replace(/"/g, '')}"`, 'Cache-Control': 'private, no-store' } });
});

/* ---------------- SEO files ---------------- */
app.get('/robots.txt', c => c.text(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /track-order\n\nSitemap: ${c.env.SITE_URL}/sitemap.xml\n`));
app.get('/sitemap.xml', async c => {
  const base = c.env.SITE_URL.replace(/\/$/, ''); const db = c.env.DB;
  const urls = ['/', '/about', '/services', '/portfolio', '/process', '/industries', '/gallery', '/resources', '/faq', '/request-quote', '/order', '/contact', '/privacy-policy', '/terms'];
  for (const r of (await db.prepare('SELECT slug FROM services WHERE published=1').all<any>()).results) urls.push(`/services/${r.slug}`);
  for (const r of (await db.prepare(`SELECT slug FROM projects WHERE status='published'`).all<any>()).results) urls.push(`/portfolio/${r.slug}`);
  for (const r of (await db.prepare('SELECT slug FROM resources WHERE published=1').all<any>()).results) urls.push(`/resources/${r.slug}`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${base}${u}</loc></url>`).join('\n')}\n</urlset>`;
  return c.body(xml, 200, { 'Content-Type': 'application/xml' });
});

/* ---------------- SPA with server-injected metadata ---------------- */
app.get('*', async c => {
  const url = new URL(c.req.url);
  if (/\.[a-z0-9]{2,5}$/i.test(url.pathname)) return c.env.ASSETS.fetch(c.req.raw);
  const shell = await c.env.ASSETS.fetch(new Request(new URL('/', url))); // asset server maps / to index.html
  const meta = await seoFor(c.env, url.pathname).catch(() => null);
  const html = (await shell.text()).replace('<!--SEO-->', meta?.head || '').replace('<!--SSR-->', meta?.body || '');
  return c.html(html, (meta?.status || 200) as any, { 'Cache-Control': 'no-cache' });
});

/* Automation: nightly housekeeping (Cron Trigger, see wrangler.jsonc "triggers").
   - deletes customer uploads that were never attached to an order (after 24 h)
   - removes expired sessions and old rate-limit counters
   - auto-closes orders marked Ready for 14 days as Completed */
export async function housekeeping(env: Env) {
  const db = env.DB;
  const stale = (await db.prepare("SELECT id, r2_key FROM order_files WHERE order_id IS NULL AND created_at < datetime('now','-1 day') LIMIT 200").all<any>()).results;
  for (const f of stale) { await env.FILES.delete(f.r2_key); await db.prepare('DELETE FROM order_files WHERE id=?').bind(f.id).run(); }
  await db.prepare("DELETE FROM sessions WHERE expires_at < datetime('now')").run();
  await db.prepare('DELETE FROM rate_limits WHERE expires_at < ?').bind(Math.floor(Date.now() / 1000)).run();
  const ready = (await db.prepare("SELECT id FROM orders WHERE status='Ready' AND updated_at < datetime('now','-14 day')").all<any>()).results;
  for (const o of ready) await db.batch([db.prepare("UPDATE orders SET status='Completed', updated_at=datetime('now') WHERE id=?").bind(o.id), db.prepare("INSERT INTO order_events (order_id,status) VALUES (?, 'Completed')").bind(o.id)]);
  return { uploadsRemoved: stale.length, autoCompleted: ready.length };
}

export default { fetch: app.fetch, scheduled: (_e: ScheduledEvent, env: Env, ctx: ExecutionContext) => { ctx.waitUntil(housekeeping(env)); } };
export { J, getSettings };
