import { Hono } from 'hono';
import type { Env, User } from '../lib/util';
import { J, bad, rateLimit, turnstile, getSettings, ip, HttpError } from '../lib/util';
import { randomCode, randomToken, sha256 } from '../lib/crypto';
import { checkUpload, ORDER_EXTS, safeName } from '../lib/files';
import { readSession } from '../lib/auth';

type V = { Bindings: Env; Variables: { user: User; csrf: string } };
export const pub = new Hono<V>();

const SVC_COLS = 'id,slug,title,category_id,summary,price_from,hero_media_id,verified,sort';
const parseSvc = (r: any) => r && ({ ...r, benefits: J(r.benefits, []), specs: J(r.specs, []), options: J(r.options, []), materials: J(r.materials, []), finishes: J(r.finishes, []), file_reqs: J(r.file_reqs, []), faqs: J(r.faqs, []), fields: J(r.fields, []), related: J(r.related, []), gallery: J(r.gallery, []) });
const parseProj = (r: any) => r && ({ ...r, gallery: J(r.gallery, []), videos: J(r.videos, []), services: J(r.services, []), client: r.client_public ? r.client : '' });

/* Public settings only — never expose internal keys. */
const PUBLIC_KEYS = ['business', 'contact', 'hours', 'social', 'whatsapp', 'brand', 'nav', 'footer', 'seo', 'forms', 'translations', 'reviews'];
const PUBLIC_AUTOMATION = (a: any) => ({ open_whatsapp_after_order: a?.open_whatsapp_after_order !== false });
pub.get('/bootstrap', async c => {
  const s = await getSettings(c.env.DB); const out: Record<string, unknown> = {};
  for (const k of PUBLIC_KEYS) out[k] = s[k] ?? null;
  out.automation = PUBLIC_AUTOMATION(s.automation);
  const svc = await c.env.DB.prepare(`SELECT ${SVC_COLS} FROM services WHERE published=1 ORDER BY sort,id`).all();
  const cats = await c.env.DB.prepare('SELECT id,name FROM service_categories ORDER BY sort,id').all();
  c.header('Cache-Control', 'public, max-age=30');
  return c.json({ settings: out, services: svc.results, categories: cats.results });
});

pub.get('/page/:key', async c => {
  const key = c.req.param('key');
  const p = await c.env.DB.prepare('SELECT key,title,seo_title,seo_description,published,draft FROM pages WHERE key=?').bind(key).first<any>();
  if (!p) throw new HttpError(404, 'Page not found');
  let content = J(p.published, { sections: [] });
  if (c.req.query('preview') === '1' && p.draft) { const s = await readSession(c as any); if (s) content = J(p.draft, content); }
  return c.json({ key: p.key, title: p.title, seo_title: p.seo_title, seo_description: p.seo_description, content });
});

pub.get('/services', async c => {
  const r = await c.env.DB.prepare('SELECT * FROM services WHERE published=1 ORDER BY sort,id').all();
  return c.json(r.results.map(parseSvc));
});
pub.get('/services/:slug', async c => {
  const s = parseSvc(await c.env.DB.prepare('SELECT * FROM services WHERE slug=? AND published=1').bind(c.req.param('slug')).first());
  if (!s) throw new HttpError(404, 'Service not found');
  const rel = s.related.length ? (await c.env.DB.prepare(`SELECT ${SVC_COLS} FROM services WHERE published=1 AND slug IN (${s.related.map(() => '?').join(',')})`).bind(...s.related).all()).results : [];
  const pr = (await c.env.DB.prepare(`SELECT id,slug,title,category,cover_media_id,demo FROM projects WHERE status='published' AND services LIKE ? ORDER BY sort LIMIT 6`).bind(`%"${s.slug}"%`).all()).results;
  return c.json({ ...s, relatedServices: rel, projects: pr });
});

pub.get('/projects', async c => {
  const r = await c.env.DB.prepare(`SELECT id,slug,title,category,brief,cover_media_id,gallery,featured,demo,services,client,client_public FROM projects WHERE status='published' ORDER BY sort,id`).all();
  return c.json(r.results.map(parseProj));
});
pub.get('/projects/:slug', async c => {
  const p = parseProj(await c.env.DB.prepare(`SELECT * FROM projects WHERE slug=? AND status='published'`).bind(c.req.param('slug')).first());
  if (!p) throw new HttpError(404, 'Project not found');
  const svc = p.services.length ? (await c.env.DB.prepare(`SELECT slug,title FROM services WHERE published=1 AND slug IN (${p.services.map(() => '?').join(',')})`).bind(...p.services).all()).results : [];
  const next = await c.env.DB.prepare(`SELECT slug,title,cover_media_id FROM projects WHERE status='published' AND (sort>? OR (sort=? AND id>?)) ORDER BY sort,id LIMIT 1`).bind(p.sort, p.sort, p.id).first()
    || await c.env.DB.prepare(`SELECT slug,title,cover_media_id FROM projects WHERE status='published' AND id<>? ORDER BY sort,id LIMIT 1`).bind(p.id).first();
  return c.json({ ...p, serviceLinks: svc, next });
});

pub.get('/faqs', async c => c.json((await c.env.DB.prepare('SELECT id,question,answer,topic FROM faqs WHERE published=1 ORDER BY sort,id').all()).results));
pub.get('/testimonials', async c => c.json((await c.env.DB.prepare('SELECT id,quote,author,company FROM testimonials WHERE published=1 AND verified=1 ORDER BY sort,id').all()).results));
pub.get('/resources', async c => c.json((await c.env.DB.prepare('SELECT id,slug,title,excerpt,topic,cover_media_id,updated_at FROM resources WHERE published=1 ORDER BY sort,id').all()).results));
pub.get('/resources/:slug', async c => {
  const r = await c.env.DB.prepare('SELECT * FROM resources WHERE slug=? AND published=1').bind(c.req.param('slug')).first();
  if (!r) throw new HttpError(404, 'Resource not found'); return c.json(r);
});
pub.get('/gallery', async c => {
  const r = await c.env.DB.prepare(`SELECT id,filename,alt,mime,width,height,demo,folder FROM media WHERE folder IN ('gallery','portfolio') AND mime LIKE 'image/%' ORDER BY id DESC LIMIT 200`).all();
  return c.json(r.results);
});
pub.get('/media-meta', async c => {
  const ids = (c.req.query('ids') || '').split(',').map(Number).filter(Number.isFinite).slice(0, 100);
  if (!ids.length) return c.json([]);
  return c.json((await c.env.DB.prepare(`SELECT id,alt,width,height,mime,demo FROM media WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all()).results);
});

/* ---------- uploads (customer artwork, stored privately) ---------- */
pub.post('/upload', async c => {
  await rateLimit(c as any, 'upload', 40, 600);
  const fd = await c.req.formData(); const file = fd.get('file') as unknown as File;
  const max = Number(c.env.MAX_UPLOAD_MB || 50);
  const { mime } = await checkUpload(file, max, ORDER_EXTS);
  const token = randomToken(18), key = `orders/pending/${randomToken(12)}/${safeName(file.name)}`;
  await c.env.FILES.put(key, file.stream(), { httpMetadata: { contentType: mime, contentDisposition: 'attachment' } });
  const r = await c.env.DB.prepare('INSERT INTO order_files (upload_token,r2_key,filename,mime,size) VALUES (?,?,?,?,?) RETURNING id')
    .bind(await sha256(token), key, safeName(file.name), mime, file.size).first<{ id: number }>();
  return c.json({ id: r!.id, token, name: safeName(file.name), size: file.size });
});

/* ---------- orders & quotations ---------- */
const s = (v: unknown, max: number) => (v == null ? '' : String(v)).trim().slice(0, max);
pub.post('/orders', async c => {
  await rateLimit(c as any, 'order', 12, 3600);
  const b = await c.req.json<any>().catch(() => { throw bad('Invalid request.'); });
  await turnstile(c as any, b.turnstile);
  if (b.website) throw bad('Invalid request.'); // honeypot
  const kind = ['order', 'quote', 'contact'].includes(b.kind) ? b.kind : 'quote';
  const ct = b.contact || {}; const errs: Record<string, string> = {};
  const name = s(ct.name, 120), phone = s(ct.phone, 30), email = s(ct.email, 160);
  if (name.length < 2) errs.name = 'Please enter your name.';
  if (!/^[+\d][\d\s-]{6,19}$/.test(phone)) errs.phone = 'Please enter a valid phone number.';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = 'Please enter a valid email.';
  const date = s(b.required_date, 10); if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) errs.required_date = 'Invalid date.';
  const items = Array.isArray(b.items) ? b.items.slice(0, 20) : [];
  if (kind !== 'contact' && !items.length) errs.items = 'Add at least one service to your project.';
  if (kind === 'contact' && s(b.message, 4000).length < 5) errs.message = 'Please write a message.';
  const svcRows = (await c.env.DB.prepare('SELECT slug,title,fields,materials,finishes FROM services WHERE published=1').all<any>()).results;
  const clean = items.map((it: any, i: number) => {
    const sv = svcRows.find(x => x.slug === it.service);
    if (!sv) { errs[`items.${i}`] = 'Unknown service.'; return null; }
    const fields = J<any[]>(sv.fields, []), specs: Record<string, string> = {};
    for (const f of fields) { const v = s(it.specs?.[f.key], 500); if (f.required && !v && !b.simple) errs[`items.${i}.${f.key}`] = `${f.label} is required.`; if (f.type === 'select' && v && !f.options.includes(v)) errs[`items.${i}.${f.key}`] = `Invalid ${f.label}.`; if (v) specs[f.label] = v; }
    const mats = J<string[]>(sv.materials, []), fins = J<string[]>(sv.finishes, []);
    const material = s(it.material, 120), finish = s(it.finish, 120);
    if (material && mats.length && !mats.includes(material)) errs[`items.${i}.material`] = 'Invalid material.';
    if (finish && fins.length && !fins.includes(finish)) errs[`items.${i}.finish`] = 'Invalid finish.';
    const q = Math.max(1, Math.min(1000000, parseInt(it.quantity) || 1));
    const num = (x: unknown) => { const n = Number(x); return Number.isFinite(n) && n > 0 && n < 100000 ? n : null; };
    return { slug: sv.slug, title: sv.title, quantity: q, w: num(it.width_mm), h: num(it.height_mm), material, finish, specs, notes: s(it.notes, 2000) };
  }).filter(Boolean);
  if (Object.keys(errs).length) throw bad('Please check the highlighted fields.', errs);

  const d = new Date(), p = (n: number) => String(n).padStart(2, '0');
  const ref = `JR-${String(d.getUTCFullYear()).slice(2)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${randomCode(5)}`;
  const code = randomCode(8);
  const o = await c.env.DB.prepare(`INSERT INTO orders (ref,track_hash,kind,name,company,phone,email,city,required_date,message,ip) VALUES (?,?,?,?,?,?,?,?,?,?,?) RETURNING id`)
    .bind(ref, await sha256(ref + ':' + code), kind, name, s(ct.company, 120), phone, email, s(ct.city, 80), date || null, s(b.message, 4000), ip(c as any)).first<{ id: number }>();
  const oid = o!.id; const stmts = [c.env.DB.prepare('INSERT INTO order_events (order_id,status) VALUES (?,?)').bind(oid, 'New Inquiry')];
  for (const it of clean as any[]) stmts.push(c.env.DB.prepare('INSERT INTO order_items (order_id,service_slug,service_title,quantity,width_mm,height_mm,material,finish,specs,notes) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .bind(oid, it.slug, it.title, it.quantity, it.w, it.h, it.material, it.finish, JSON.stringify(it.specs), it.notes));
  for (const f of (Array.isArray(b.files) ? b.files.slice(0, 20) : [])) stmts.push(c.env.DB.prepare('UPDATE order_files SET order_id=?, upload_token=NULL WHERE id=? AND upload_token=? AND order_id IS NULL').bind(oid, Number(f.id), await sha256(String(f.token))));
  await c.env.DB.batch(stmts);
  return c.json({ ref, code, kind, items: clean });
});

pub.post('/track', async c => {
  await rateLimit(c as any, 'track', 20, 600);
  const b = await c.req.json<any>().catch(() => ({}));
  const ref = s(b.ref, 30).toUpperCase(), code = s(b.code, 20).toUpperCase().replace(/\s/g, '');
  const o = await c.env.DB.prepare('SELECT id,ref,track_hash,kind,status,created_at,updated_at,est_delivery,customer_note,quote_amount,quote_note,payment_status,required_date FROM orders WHERE ref=?').bind(ref).first<any>();
  if (!o || o.track_hash !== await sha256(ref + ':' + code)) throw new HttpError(404, 'No order matches that reference and tracking code.');
  const items = (await c.env.DB.prepare('SELECT service_slug,service_title,quantity FROM order_items WHERE order_id=?').bind(o.id).all()).results;
  const events = (await c.env.DB.prepare('SELECT status,created_at FROM order_events WHERE order_id=? ORDER BY id').bind(o.id).all()).results;
  const showQuote = ['Quotation Sent', 'Awaiting Approval', 'Confirmed', 'In Production', 'Ready', 'Completed'].includes(o.status);
  return c.json({ ref: o.ref, kind: o.kind, status: o.status, created_at: o.created_at, updated_at: o.updated_at, est_delivery: o.est_delivery, required_date: o.required_date,
    customer_note: o.customer_note, payment_status: o.payment_status, quote_amount: showQuote ? o.quote_amount : null, quote_note: showQuote ? o.quote_note : '', items, events });
});

/* Privacy-friendly page-view counter (no cookies, no personal data). */
pub.post('/pv', async c => {
  const b = await c.req.json<any>().catch(() => ({})); const path = s(b.path, 120).split('?')[0];
  if (!path.startsWith('/') || path.startsWith('/admin')) return c.json({ ok: true });
  await c.env.DB.prepare('INSERT INTO page_views (day,path,views) VALUES (date(\'now\'),?,1) ON CONFLICT(day,path) DO UPDATE SET views=views+1').bind(path).run();
  return c.json({ ok: true });
});
