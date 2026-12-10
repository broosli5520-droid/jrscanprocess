import { housekeepingIfDue } from '../lib/housekeeping';
import { blobPut, blobDelete } from '../lib/blob';
import { Hono } from 'hono';
import type { Env, User } from '../lib/util';
import { J, bad, audit, coerce, HttpError, getSettings, signingSecret } from '../lib/util';
import { requireAuth, allow, writers } from '../lib/auth';
import { ENTITIES, ORDER_STATUSES, PAYMENT_STATUSES, ROLES, SECTION_TYPES, PAGE_KEYS } from '../../shared/entities';
import { hashPassword, randomToken, signPath } from '../lib/crypto';
import { checkUpload, MEDIA_EXTS, safeName, imageSize } from '../lib/files';

type V = { Bindings: Env; Variables: { user: User; csrf: string } };
export const admin = new Hono<V>();
admin.use('*', requireAuth, writers);

const ent = (name: string) => { const e = ENTITIES[name]; if (!e) throw new HttpError(404, 'Unknown section'); return e; };

/* ---------------- overview ---------------- */
admin.get('/pulse', async c => {
  const r = await c.env.DB.prepare("SELECT COUNT(*) n, MAX(id) last FROM orders WHERE status='New Inquiry'").first<any>();
  return c.json({ newCount: r?.n || 0, lastId: r?.last || 0 });
});

admin.get('/overview', async c => {
  c.executionCtx.waitUntil(housekeepingIfDue(c.env).catch(() => {}));
  const db = c.env.DB;
  const by = (await db.prepare('SELECT status, COUNT(*) n FROM orders GROUP BY status').all<any>()).results;
  const n = (s: string) => by.find(x => x.status === s)?.n || 0;
  const one = async (q: string) => ((await db.prepare(q).first<any>())?.n) || 0;
  const views = (await db.prepare(`SELECT day, SUM(views) v FROM page_views WHERE day >= date('now','-13 day') GROUP BY day ORDER BY day`).all()).results;
  const top = (await db.prepare(`SELECT path, SUM(views) v FROM page_views WHERE day >= date('now','-29 day') GROUP BY path ORDER BY v DESC LIMIT 8`).all()).results;
  const recent = (await db.prepare('SELECT a.action,a.entity,a.entity_id,a.detail,a.created_at,u.name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 12').all()).results;
  const latest = (await db.prepare('SELECT id,ref,name,kind,status,created_at FROM orders ORDER BY id DESC LIMIT 6').all()).results;
  const st = await getSettings(db);
  // automation: orders that need a follow-up
  const follow = (await db.prepare(`SELECT id, ref, name, phone, status, est_delivery, updated_at,
      CASE WHEN status='New Inquiry' AND created_at < datetime('now','-2 hour') THEN 'Not opened for 2+ hours'
           WHEN status IN ('Quotation Sent','Awaiting Approval') AND updated_at < datetime('now','-3 day') THEN 'No reply to quotation for 3+ days'
           WHEN status IN ('Confirmed','In Production') AND est_delivery IS NOT NULL AND est_delivery < date('now') THEN 'Past the promised delivery date'
           WHEN status='Ready' AND updated_at < datetime('now','-2 day') THEN 'Ready but not collected for 2+ days' END AS reason
    FROM orders WHERE status NOT IN ('Completed','Cancelled') ORDER BY id DESC LIMIT 200`).all<any>()).results.filter(r => r.reason).slice(0, 12);
  const checklist = [
    { label: 'Services confirmed by the business', done: (await one('SELECT COUNT(*) n FROM services WHERE verified=0 AND published=1')) === 0, link: '/admin/c/services' },
    { label: 'Contact details confirmed (phone, address, email)', done: !!st.contact?.verified, link: '/admin/settings' },
    { label: 'WhatsApp number set and confirmed', done: !!st.whatsapp?.verified, link: '/admin/settings' },
    { label: 'Business hours confirmed', done: !!st.hours?.verified, link: '/admin/settings' },
    { label: 'Sample photos replaced with JR’s own photos (Media → demo)', done: (await one('SELECT COUNT(*) n FROM media WHERE demo=1')) === 0, link: '/admin/media' },
    { label: 'Demonstration portfolio replaced with real projects', done: (await one(`SELECT COUNT(*) n FROM projects WHERE demo=1 AND status='published'`)) === 0, link: '/admin/c/projects' },
  ];
  return c.json({
    orders: { total: await one('SELECT COUNT(*) n FROM orders'), newInq: n('New Inquiry'), pendingQuotes: n('Under Review') + n('Quotation Sent') + n('Awaiting Approval'), confirmed: n('Confirmed') + n('In Production') + n('Ready'), completed: n('Completed'), byStatus: by },
    services: await one('SELECT COUNT(*) n FROM services WHERE published=1'), projects: await one(`SELECT COUNT(*) n FROM projects WHERE status='published'`),
    views, top, recent, latest, checklist, follow,
  });
});

/* ---------------- generic content CRUD ---------------- */
admin.get('/c/:e', async c => {
  const e = ent(c.req.param('e'));
  return c.json((await c.env.DB.prepare(`SELECT * FROM ${e.table} ORDER BY ${e.order}`).all()).results);
});
admin.get('/c/:e/:id', async c => {
  const e = ent(c.req.param('e')); const r = await c.env.DB.prepare(`SELECT * FROM ${e.table} WHERE id=?`).bind(+c.req.param('id')).first();
  if (!r) throw new HttpError(404, 'Not found'); return c.json(r);
});
async function saveEntity(c: any, id: number | null) {
  const e = ent(c.req.param('e')); const b = await c.req.json();
  const cols: string[] = [], vals: unknown[] = [];
  for (const f of e.fields) {
    if (!(f.key in b) && id) continue; const v = coerce(f, b[f.key]);
    if (v === null && (f.key === 'sort' || !id)) { if (f.key === 'sort' && !id) { cols.push('sort'); vals.push(((await c.env.DB.prepare(`SELECT COALESCE(MAX(sort),-1)+1 n FROM ${e.table}`).first()) as any).n); } continue; }
    cols.push(f.key); vals.push(v);
  }
  const hasUpdated = ['services', 'projects', 'resources'].includes(e.table);
  try {
    if (id) {
      await c.env.DB.prepare(`UPDATE ${e.table} SET ${cols.map(k => `${k}=?`).join(',')}${hasUpdated ? `, updated_at=datetime('now')` : ''} WHERE id=?`).bind(...vals, id).run();
    } else {
      const r: any = await c.env.DB.prepare(`INSERT INTO ${e.table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) RETURNING id`).bind(...vals).first(); id = r.id;
    }
  } catch (err: any) {
    if (String(err.message).includes('UNIQUE')) throw bad('That URL slug or name is already used. Choose another.', { slug: 'Already used' });
    throw err;
  }
  await audit(c, id && b.id ? 'update' : 'save', e.table, id!, String(b[e.title] || ''));
  return c.json(await c.env.DB.prepare(`SELECT * FROM ${e.table} WHERE id=?`).bind(id).first());
}
admin.post('/c/:e', c => saveEntity(c, null));
admin.put('/c/:e/:id', c => saveEntity(c, +c.req.param('id')));
admin.delete('/c/:e/:id', async c => {
  const e = ent(c.req.param('e')); await c.env.DB.prepare(`DELETE FROM ${e.table} WHERE id=?`).bind(+c.req.param('id')).run();
  await audit(c as any, 'delete', e.table, c.req.param('id')); return c.json({ ok: true });
});
admin.post('/c/:e/:id/duplicate', async c => {
  const e = ent(c.req.param('e')); const r = await c.env.DB.prepare(`SELECT * FROM ${e.table} WHERE id=?`).bind(+c.req.param('id')).first<any>();
  if (!r) throw new HttpError(404, 'Not found');
  const cols = e.fields.map(f => f.key); const vals = cols.map(k => r[k]);
  const si = cols.indexOf('slug'); if (si >= 0) vals[si] = `${r.slug}-copy-${randomToken(3).toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  const ti = cols.indexOf(e.title); if (ti >= 0) vals[ti] = `${r[e.title]} (copy)`;
  if (cols.includes('published')) vals[cols.indexOf('published')] = 0;
  if (cols.includes('status')) vals[cols.indexOf('status')] = 'draft';
  const n = await c.env.DB.prepare(`INSERT INTO ${e.table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) RETURNING id`).bind(...vals).first<{ id: number }>();
  await audit(c as any, 'duplicate', e.table, n!.id); return c.json({ id: n!.id });
});
admin.post('/c/:e/reorder', async c => {
  const e = ent(c.req.param('e')); const { ids } = await c.req.json<{ ids: number[] }>();
  if (!Array.isArray(ids)) throw bad('ids required');
  await c.env.DB.batch(ids.slice(0, 500).map((id, i) => c.env.DB.prepare(`UPDATE ${e.table} SET sort=? WHERE id=?`).bind(i, Number(id))));
  await audit(c as any, 'reorder', e.table); return c.json({ ok: true });
});

/* ---------------- orders ---------------- */
admin.get('/orders', async c => {
  const q = (c.req.query('q') || '').trim(), st = c.req.query('status') || '', kind = c.req.query('kind') || '';
  const where: string[] = [], args: unknown[] = [];
  if (st) { where.push('status=?'); args.push(st); }
  if (kind) { where.push('kind=?'); args.push(kind); }
  if (q) { where.push('(ref LIKE ? OR name LIKE ? OR phone LIKE ? OR company LIKE ? OR email LIKE ?)'); args.push(...Array(5).fill(`%${q}%`)); }
  const page = Math.max(1, +(c.req.query('page') || 1)), per = 30;
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = (await c.env.DB.prepare(`SELECT COUNT(*) n FROM orders ${w}`).bind(...args).first<any>()).n;
  const rows = (await c.env.DB.prepare(`SELECT o.id,o.ref,o.kind,o.status,o.name,o.company,o.phone,o.city,o.required_date,o.payment_status,o.created_at,
    (SELECT GROUP_CONCAT(service_title, ', ') FROM order_items WHERE order_id=o.id) services FROM orders o ${w} ORDER BY o.id DESC LIMIT ? OFFSET ?`).bind(...args, per, (page - 1) * per).all()).results;
  return c.json({ rows, total, page, per });
});
admin.get('/orders.rows', async c => { // all orders as rows, for the Excel export (respects the status filter)
  const st = c.req.query('status') || '';
  const rows = (await c.env.DB.prepare(`SELECT o.ref,o.kind,o.status,o.created_at,o.name,o.company,o.phone,o.email,o.city,o.required_date,o.quote_amount,o.est_delivery,o.payment_status,
    (SELECT GROUP_CONCAT(service_title || ' x' || quantity, '; ') FROM order_items WHERE order_id=o.id) items, o.message,
    (SELECT COUNT(*) FROM order_files WHERE order_id=o.id) files FROM orders o WHERE (?1 = '' OR o.status = ?1) ORDER BY o.id DESC`).bind(st).all<any>()).results;
  await audit(c as any, 'export', 'orders');
  return c.json(rows);
});
admin.get('/orders.csv', async c => {
  const rows = (await c.env.DB.prepare(`SELECT o.ref,o.kind,o.status,o.created_at,o.name,o.company,o.phone,o.email,o.city,o.required_date,o.quote_amount,o.est_delivery,o.payment_status,
    (SELECT GROUP_CONCAT(service_title || ' x' || quantity, '; ') FROM order_items WHERE order_id=o.id) items, o.message FROM orders o ORDER BY o.id DESC`).all<any>()).results;
  const cols = ['ref', 'kind', 'status', 'created_at', 'name', 'company', 'phone', 'email', 'city', 'required_date', 'quote_amount', 'est_delivery', 'payment_status', 'items', 'message'];
  const esc = (v: unknown) => { let s = v == null ? '' : String(v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  await audit(c as any, 'export', 'orders');
  return new Response('﻿' + [cols.join(','), ...rows.map(r => cols.map(k => esc(r[k])).join(','))].join('\n'), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="jr-orders.csv"' } });
});
admin.get('/orders/:id', async c => {
  const id = +c.req.param('id'); const db = c.env.DB;
  const o = await db.prepare('SELECT * FROM orders WHERE id=?').bind(id).first<any>(); if (!o) throw new HttpError(404, 'Order not found');
  delete o.track_hash;
  const st = await getSettings(db); o.settings_templates = st.automation?.templates || {};
  // automation: opening a new inquiry marks it as under review (customer sees it on the tracking page)
  if (o.status === 'New Inquiry' && st.automation?.review_on_open !== false && c.get('user')?.role !== 'viewer') {
    await db.batch([db.prepare("UPDATE orders SET status='Under Review', updated_at=datetime('now') WHERE id=?").bind(id), db.prepare("INSERT INTO order_events (order_id,status) VALUES (?, 'Under Review')").bind(id)]);
    o.status = 'Under Review';
  }
  const items = (await db.prepare('SELECT * FROM order_items WHERE order_id=?').bind(id).all<any>()).results.map(i => ({ ...i, specs: J(i.specs, {}) }));
  const files = await Promise.all((await db.prepare('SELECT id,filename,mime,size,created_at FROM order_files WHERE order_id=?').bind(id).all<any>()).results
    .map(async f => ({ ...f, url: await signPath(await signingSecret(c.env), `/files/${f.id}`, 900) })));
  const notes = (await db.prepare('SELECT n.id,n.body,n.created_at,u.name FROM order_notes n LEFT JOIN users u ON u.id=n.user_id WHERE order_id=? ORDER BY n.id DESC').bind(id).all()).results;
  const events = (await db.prepare('SELECT status,created_at FROM order_events WHERE order_id=? ORDER BY id').bind(id).all()).results;
  return c.json({ ...o, items, files, notes, events, statuses: ORDER_STATUSES, payments: PAYMENT_STATUSES });
});
admin.patch('/orders/:id', async c => {
  const id = +c.req.param('id'); const b = await c.req.json<any>();
  const o = await c.env.DB.prepare('SELECT status FROM orders WHERE id=?').bind(id).first<any>(); if (!o) throw new HttpError(404, 'Order not found');
  const set: string[] = [], args: unknown[] = [];
  if (b.status !== undefined) { if (!ORDER_STATUSES.includes(b.status)) throw bad('Invalid status'); set.push('status=?'); args.push(b.status); }
  if (b.payment_status !== undefined) { if (!PAYMENT_STATUSES.includes(b.payment_status)) throw bad('Invalid payment status'); set.push('payment_status=?'); args.push(b.payment_status); }
  if (b.quote_amount !== undefined) { const n = b.quote_amount === '' || b.quote_amount == null ? null : Math.round(+b.quote_amount); if (n !== null && !(n >= 0)) throw bad('Invalid amount'); set.push('quote_amount=?'); args.push(n); }
  for (const k of ['quote_note', 'customer_note']) if (b[k] !== undefined) { set.push(`${k}=?`); args.push(String(b[k]).slice(0, 2000)); }
  if (b.est_delivery !== undefined) { if (b.est_delivery && !/^\d{4}-\d{2}-\d{2}$/.test(b.est_delivery)) throw bad('Invalid date'); set.push('est_delivery=?'); args.push(b.est_delivery || null); }
  if (!set.length) throw bad('Nothing to update');
  const stmts = [c.env.DB.prepare(`UPDATE orders SET ${set.join(',')}, updated_at=datetime('now') WHERE id=?`).bind(...args, id)];
  if (b.status && b.status !== o.status) stmts.push(c.env.DB.prepare('INSERT INTO order_events (order_id,status) VALUES (?,?)').bind(id, b.status));
  await c.env.DB.batch(stmts);
  await audit(c as any, 'update', 'orders', id, b.status ? `status → ${b.status}` : Object.keys(b).join(', '));
  return c.json({ ok: true });
});
admin.post('/orders/:id/notes', async c => {
  const id = +c.req.param('id'); const { body } = await c.req.json<any>(); const t = String(body || '').trim().slice(0, 4000);
  if (!t) throw bad('Note is empty');
  await c.env.DB.prepare('INSERT INTO order_notes (order_id,user_id,body) VALUES (?,?,?)').bind(id, c.get('user').id, t).run();
  await audit(c as any, 'note', 'orders', id); return c.json({ ok: true });
});
admin.delete('/orders/:id', allow('owner'), async c => {
  const id = +c.req.param('id'); const files = (await c.env.DB.prepare('SELECT r2_key FROM order_files WHERE order_id=?').bind(id).all<any>()).results;
  for (const f of files) await blobDelete(c.env, f.r2_key);
  await c.env.DB.prepare('DELETE FROM orders WHERE id=?').bind(id).run(); await audit(c as any, 'delete', 'orders', id); return c.json({ ok: true });
});

/* ---------------- media library ---------------- */
admin.get('/media', async c => {
  const q = c.req.query('q') || '', f = c.req.query('folder') || ''; const w: string[] = [], a: unknown[] = [];
  if (q) { w.push('(filename LIKE ? OR alt LIKE ?)'); a.push(`%${q}%`, `%${q}%`); }
  if (f) { w.push('folder=?'); a.push(f); }
  const rows = (await c.env.DB.prepare(`SELECT * FROM media ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT 500`).bind(...a).all()).results;
  const folders = (await c.env.DB.prepare('SELECT folder, COUNT(*) n FROM media GROUP BY folder ORDER BY folder').all()).results;
  return c.json({ rows, folders });
});
async function storeMedia(c: any, file: File, key?: string) {
  const { mime, ext } = await checkUpload(file, Number(c.env.MAX_UPLOAD_MB || 50), MEDIA_EXTS);
  const k = key || `media/${randomToken(9)}-${safeName(file.name)}`;
  await blobPut(c.env, k, file, { contentType: mime, cacheControl: 'public, max-age=31536000, immutable' });
  const dim = ['png', 'jpg', 'jpeg', 'webp'].includes(ext) ? await imageSize(file) : null;
  return { key: k, mime, dim };
}
admin.post('/media', async c => {
  const fd = await c.req.formData(); const file = fd.get('file') as unknown as File;
  const folder = String(fd.get('folder') || 'general').replace(/[^\w-]/g, '').slice(0, 40) || 'general';
  const { key, mime, dim } = await storeMedia(c, file);
  const r = await c.env.DB.prepare('INSERT INTO media (r2_key,filename,mime,size,folder,alt,width,height) VALUES (?,?,?,?,?,?,?,?) RETURNING *')
    .bind(key, safeName(file.name), mime, file.size, folder, String(fd.get('alt') || '').slice(0, 300), dim?.[0] ?? null, dim?.[1] ?? null).first();
  await audit(c as any, 'upload', 'media', (r as any).id, safeName(file.name)); return c.json(r);
});
admin.put('/media/:id', async c => {
  const b = await c.req.json<any>(); const id = +c.req.param('id');
  await c.env.DB.prepare('UPDATE media SET alt=?, folder=? WHERE id=?').bind(String(b.alt || '').slice(0, 300), String(b.folder || 'general').replace(/[^\w-]/g, '').slice(0, 40) || 'general', id).run();
  await audit(c as any, 'update', 'media', id); return c.json({ ok: true });
});
admin.post('/media/:id/replace', async c => {
  const id = +c.req.param('id'); const m = await c.env.DB.prepare('SELECT * FROM media WHERE id=?').bind(id).first<any>(); if (!m) throw new HttpError(404, 'Not found');
  const fd = await c.req.formData(); const file = fd.get('file') as unknown as File;
  const { key, mime, dim } = await storeMedia(c, file);
  if (!m.r2_key.startsWith('demo/') && !m.r2_key.startsWith('https://')) await blobDelete(c.env, m.r2_key);
  await c.env.DB.prepare('UPDATE media SET r2_key=?, filename=?, mime=?, size=?, width=?, height=?, demo=0 WHERE id=?').bind(key, safeName(file.name), mime, file.size, dim?.[0] ?? null, dim?.[1] ?? null, id).run();
  await audit(c as any, 'replace', 'media', id); return c.json({ ok: true });
});
async function mediaUsage(db: D1Database, id: number) {
  const used: string[] = []; const has = (j: string) => J<number[]>(j, []).includes(id);
  for (const r of (await db.prepare('SELECT title,hero_media_id,gallery FROM services').all<any>()).results) if (r.hero_media_id === id || has(r.gallery)) used.push(`Service: ${r.title}`);
  for (const r of (await db.prepare('SELECT title,cover_media_id,gallery FROM projects').all<any>()).results) if (r.cover_media_id === id || has(r.gallery)) used.push(`Project: ${r.title}`);
  for (const r of (await db.prepare('SELECT title FROM resources WHERE cover_media_id=?').bind(id).all<any>()).results) used.push(`Resource: ${r.title}`);
  const re = new RegExp(`"media":${id}(?!\\d)`);
  for (const r of (await db.prepare('SELECT title,published,draft FROM pages').all<any>()).results) if (re.test(r.published) || re.test(r.draft || '')) used.push(`Page: ${r.title}`);
  const br = await db.prepare(`SELECT value FROM settings WHERE key='brand'`).first<any>(); if (br && J<any>(br.value, {}).logo === id) used.push('Settings: logo');
  return used;
}
admin.get('/media/:id/usage', async c => c.json(await mediaUsage(c.env.DB, +c.req.param('id'))));
admin.delete('/media/:id', async c => {
  const id = +c.req.param('id'); const m = await c.env.DB.prepare('SELECT * FROM media WHERE id=?').bind(id).first<any>(); if (!m) throw new HttpError(404, 'Not found');
  const used = await mediaUsage(c.env.DB, id); if (used.length && c.req.query('force') !== '1') throw new HttpError(409, `This file is used in: ${used.join(', ')}`);
  if (!m.r2_key.startsWith('demo/') && !m.r2_key.startsWith('https://')) await blobDelete(c.env, m.r2_key);
  await c.env.DB.prepare('DELETE FROM media WHERE id=?').bind(id).run(); await audit(c as any, 'delete', 'media', id, m.filename); return c.json({ ok: true });
});

/* ---------------- pages + visual builder ---------------- */
function cleanContent(input: any) {
  const sections = Array.isArray(input?.sections) ? input.sections.slice(0, 40) : [];
  return { sections: sections.map((s: any, i: number) => {
    const def = SECTION_TYPES.find(d => d.type === s.type); if (!def) throw bad(`Unknown section type ${s.type}`);
    const data: Record<string, unknown> = {};
    for (const f of def.fields) { const v = coerce({ ...f, max: f.max || 5000 }, s.data?.[f.key]); data[f.key] = ['list', 'pairs', 'qa', 'medialist', 'slugs', 'formfields'].includes(f.type) ? J(v as string, []) : v; }
    const theme = ['light', 'dark', 'ivory'].includes(s.theme) ? s.theme : 'light';
    const anim = ['none', 'fade', 'rise', 'mask'].includes(s.anim) ? s.anim : 'rise';
    return { id: String(s.id || `s${i}${randomToken(3)}`).replace(/[^\w-]/g, '').slice(0, 24), type: def.type, enabled: s.enabled !== false, theme, anim, data };
  }) };
}
admin.get('/pages', async c => c.json((await c.env.DB.prepare('SELECT key,title,seo_title,seo_description,updated_at, draft IS NOT NULL has_draft FROM pages ORDER BY rowid').all()).results));
admin.get('/pages/:key', async c => {
  const p = await c.env.DB.prepare('SELECT * FROM pages WHERE key=?').bind(c.req.param('key')).first<any>(); if (!p) throw new HttpError(404, 'Page not found');
  const revs = (await c.env.DB.prepare('SELECT r.id,r.note,r.created_at,u.name FROM page_revisions r LEFT JOIN users u ON u.id=r.user_id WHERE page_key=? ORDER BY r.id DESC LIMIT 30').bind(p.key).all()).results;
  return c.json({ ...p, published: J(p.published, { sections: [] }), draft: J(p.draft, null), revisions: revs, sectionTypes: SECTION_TYPES });
});
admin.put('/pages/:key/draft', async c => {
  const key = c.req.param('key'); const b = await c.req.json<any>();
  const content = cleanContent(b.content);
  const r = await c.env.DB.prepare('UPDATE pages SET draft=?, title=?, seo_title=?, seo_description=?, updated_at=datetime(\'now\') WHERE key=?')
    .bind(JSON.stringify(content), String(b.title || key).slice(0, 120), String(b.seo_title || '').slice(0, 70), String(b.seo_description || '').slice(0, 170), key).run();
  if (!r.meta.changes) throw new HttpError(404, 'Page not found');
  return c.json({ ok: true, content });
});
admin.post('/pages/:key/publish', async c => {
  const key = c.req.param('key'); const p = await c.env.DB.prepare('SELECT * FROM pages WHERE key=?').bind(key).first<any>(); if (!p) throw new HttpError(404, 'Page not found');
  const b = await c.req.json<any>().catch(() => ({}));
  const content = p.draft || p.published;
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO page_revisions (page_key,content,seo_title,seo_description,user_id,note) VALUES (?,?,?,?,?,?)').bind(key, p.published, p.seo_title, p.seo_description, c.get('user').id, String(b.note || 'Before publish').slice(0, 200)),
    c.env.DB.prepare(`UPDATE pages SET published=?, draft=NULL, updated_at=datetime('now') WHERE key=?`).bind(content, key),
  ]);
  await audit(c as any, 'publish', 'pages', key); return c.json({ ok: true });
});
admin.delete('/pages/:key/draft', async c => { await c.env.DB.prepare('UPDATE pages SET draft=NULL WHERE key=?').bind(c.req.param('key')).run(); return c.json({ ok: true }); });
admin.post('/pages/:key/restore/:rev', async c => {
  const r = await c.env.DB.prepare('SELECT * FROM page_revisions WHERE id=? AND page_key=?').bind(+c.req.param('rev'), c.req.param('key')).first<any>();
  if (!r) throw new HttpError(404, 'Revision not found');
  await c.env.DB.prepare('UPDATE pages SET draft=? WHERE key=?').bind(r.content, r.page_key).run();
  await audit(c as any, 'restore', 'pages', r.page_key, `revision ${r.id}`); return c.json({ ok: true });
});

/* ---------------- settings ---------------- */
const SETTING_KEYS = ['business', 'contact', 'hours', 'social', 'whatsapp', 'brand', 'nav', 'footer', 'seo', 'forms', 'automation', 'translations', 'reviews'];
admin.get('/settings', async c => c.json(await getSettings(c.env.DB)));
admin.put('/settings', async c => {
  const b = await c.req.json<Record<string, unknown>>(); const stmts = [];
  for (const k of SETTING_KEYS) if (k in b) {
    const v = JSON.stringify(b[k]); if (v.length > 20000) throw bad(`${k} settings are too large`);
    if (k === 'whatsapp') { const n = String((b[k] as any)?.number || '').replace(/\D/g, ''); if (n && (n.length < 10 || n.length > 15)) throw bad('WhatsApp number must include country code, e.g. 923001234567.'); }
    if (k === 'social') { for (const [n, u] of Object.entries((b[k] as any) || {})) if (u && !/^https:\/\/[^\s<>"]+$/.test(String(u))) throw bad(`The ${n} link must be a full address starting with https://`); }
    if (k === 'reviews') { const r = (b[k] as any) || {};
      if (r.place_id && !/^[A-Za-z0-9_-]{10,200}$/.test(r.place_id)) throw bad('The Google Place ID looks wrong. It usually starts with "ChIJ".');
      for (const f of ['write_url', 'read_url']) if (r[f] && !/^https:\/\/[^\s<>"]+$/.test(r[f])) throw bad('Review links must start with https://');
      if (r.screenshots && (!Array.isArray(r.screenshots) || r.screenshots.some((x: any) => !Number.isInteger(x)))) throw bad('Screenshots must be images from the media library.'); }
    if (k === 'translations') { const t = (b[k] as any) || {}; if (typeof t !== 'object' || Array.isArray(t)) throw bad('Translations must be a list of English → Urdu pairs.');
      for (const [en, ur] of Object.entries(t)) if (String(en).length > 2000 || String(ur).length > 3000) throw bad('A translation is too long.'); }
    if (k === 'brand') { for (const col of Object.values(((b[k] as any)?.colors) || {})) if (!/^#[0-9a-fA-F]{6}$/.test(String(col))) throw bad('Colours must be hex values like #F28A1E.'); }
    stmts.push(c.env.DB.prepare(`INSERT INTO settings (key,value,updated_at) VALUES (?,?,datetime('now')) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`).bind(k, v));
  }
  if (stmts.length) await c.env.DB.batch(stmts);
  await audit(c as any, 'update', 'settings', '', Object.keys(b).join(', ')); return c.json({ ok: true });
});

/* ---------------- users (owner only) ---------------- */
admin.get('/users', allow('owner'), async c => c.json((await c.env.DB.prepare('SELECT id,email,name,role,active,created_at,last_login FROM users ORDER BY id').all()).results));
const strong = (p: string) => { if (p.length < 10) throw bad('Password must be at least 10 characters.'); if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) throw bad('Password must contain letters and numbers.'); };
admin.post('/users', allow('owner'), async c => {
  const b = await c.req.json<any>(); const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Valid email required'); if (!ROLES.includes(b.role)) throw bad('Invalid role'); strong(String(b.password || ''));
  try { await c.env.DB.prepare('INSERT INTO users (email,name,role,pass_hash) VALUES (?,?,?,?)').bind(email, String(b.name || email).slice(0, 80), b.role, await hashPassword(b.password)).run(); }
  catch { throw bad('A user with that email already exists.'); }
  await audit(c as any, 'create', 'users', email); return c.json({ ok: true });
});
admin.put('/users/:id', allow('owner'), async c => {
  const id = +c.req.param('id'); const b = await c.req.json<any>(); const me = c.get('user');
  if (id === me.id && (b.role && b.role !== 'owner' || b.active === false)) throw bad('You cannot remove your own owner access.');
  if (b.role && !ROLES.includes(b.role)) throw bad('Invalid role');
  if (b.role) await c.env.DB.prepare('UPDATE users SET role=? WHERE id=?').bind(b.role, id).run();
  if (b.active !== undefined) { await c.env.DB.prepare('UPDATE users SET active=? WHERE id=?').bind(b.active ? 1 : 0, id).run(); if (!b.active) await c.env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(id).run(); }
  if (b.password) { strong(String(b.password)); await c.env.DB.prepare('UPDATE users SET pass_hash=? WHERE id=?').bind(await hashPassword(b.password), id).run(); await c.env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(id).run(); }
  await audit(c as any, 'update', 'users', id, Object.keys(b).filter(k => k !== 'password').join(', ') + (b.password ? ' password' : '')); return c.json({ ok: true });
});
admin.post('/me/password', async c => {
  const b = await c.req.json<any>(); const me = c.get('user'); strong(String(b.password || ''));
  const { verifyPassword } = await import('../lib/crypto');
  const u = await c.env.DB.prepare('SELECT pass_hash FROM users WHERE id=?').bind(me.id).first<any>();
  if (!(await verifyPassword(String(b.current || ''), u.pass_hash))) throw bad('Current password is wrong.');
  await c.env.DB.prepare('UPDATE users SET pass_hash=? WHERE id=?').bind(await hashPassword(b.password), me.id).run();
  await audit(c as any, 'password', 'users', me.id); return c.json({ ok: true });
});

/* ---------------- activity + backup ---------------- */
admin.get('/audit', async c => c.json((await c.env.DB.prepare('SELECT a.*, u.name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 300').all()).results));
const BACKUP_TABLES = ['settings', 'service_categories', 'media', 'services', 'projects', 'faqs', 'testimonials', 'resources', 'pages', 'page_revisions'];
admin.get('/backup', allow('owner'), async c => {
  const out: Record<string, unknown[]> = {};
  for (const t of BACKUP_TABLES) out[t] = (await c.env.DB.prepare(`SELECT * FROM ${t}`).all()).results;
  if (c.req.query('orders') === '1') for (const t of ['orders', 'order_items', 'order_notes', 'order_events', 'order_files']) out[t] = (await c.env.DB.prepare(`SELECT * FROM ${t}`).all()).results;
  await audit(c as any, 'backup', 'site'); c.header('Content-Disposition', `attachment; filename="jr-backup-${new Date().toISOString().slice(0, 10)}.json"`);
  return c.json({ version: 1, created: new Date().toISOString(), tables: out });
});
admin.post('/restore', allow('owner'), async c => {
  const b = await c.req.json<any>(); if (b?.version !== 1 || !b.tables) throw bad('This is not a JR backup file.');
  const db = c.env.DB; const stmts: D1PreparedStatement[] = [];
  const colsOf = async (t: string) => (await db.prepare(`PRAGMA table_info(${t})`).all<any>()).results.map(r => r.name);
  for (const t of [...BACKUP_TABLES].reverse()) if (Array.isArray(b.tables[t])) stmts.push(db.prepare(`DELETE FROM ${t}`));
  for (const t of BACKUP_TABLES) {
    const rows = b.tables[t]; if (!Array.isArray(rows)) continue; const cols = await colsOf(t);
    for (const r of rows.slice(0, 5000)) { const k = cols.filter(x => x in r); stmts.push(db.prepare(`INSERT INTO ${t} (${k.join(',')}) VALUES (${k.map(() => '?').join(',')})`).bind(...k.map(x => r[x]))); }
  }
  await db.batch(stmts); await audit(c as any, 'restore', 'site'); return c.json({ ok: true, statements: stmts.length });
});

admin.get('/meta', c => c.json({ entities: ENTITIES, sectionTypes: SECTION_TYPES, pageKeys: PAGE_KEYS, statuses: ORDER_STATUSES, payments: PAYMENT_STATUSES, roles: ROLES }));
