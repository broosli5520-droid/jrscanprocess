import type { Env } from './util';
import { blobDelete } from './blob';

/* Automation: daily housekeeping. Cloudflare Pages has no cron, so it runs by itself at most once a day,
   in the background, the first time someone opens the dashboard that day.
   - deletes customer uploads that were never attached to an order (after 24 h)
   - removes expired sessions and old rate-limit counters
   - auto-closes orders marked Ready for 14 days as Completed */
export async function housekeeping(env: Env) {
  const db = env.DB;
  const stale = (await db.prepare("SELECT id, r2_key FROM order_files WHERE order_id IS NULL AND created_at < datetime('now','-1 day') LIMIT 200").all<any>()).results;
  for (const f of stale) { await blobDelete(env, f.r2_key); await db.prepare('DELETE FROM order_files WHERE id=?').bind(f.id).run(); }
  await db.prepare("DELETE FROM sessions WHERE expires_at < datetime('now')").run();
  await db.prepare('DELETE FROM rate_limits WHERE expires_at < ?').bind(Math.floor(Date.now() / 1000)).run();
  const ready = (await db.prepare("SELECT id FROM orders WHERE status='Ready' AND updated_at < datetime('now','-14 day')").all<any>()).results;
  for (const o of ready) await db.batch([db.prepare("UPDATE orders SET status='Completed', updated_at=datetime('now') WHERE id=?").bind(o.id), db.prepare("INSERT INTO order_events (order_id,status) VALUES (?, 'Completed')").bind(o.id)]);
  return { uploadsRemoved: stale.length, autoCompleted: ready.length };
}

export async function housekeepingIfDue(env: Env) {
  const r = await env.DB.prepare("SELECT updated_at FROM settings WHERE key='housekeeping'").first<any>();
  if (r && r.updated_at > new Date(Date.now() - 864e5).toISOString().replace('T', ' ').slice(0, 19)) return;
  await env.DB.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('housekeeping', '{}', datetime('now')) ON CONFLICT(key) DO UPDATE SET updated_at=datetime('now')").run();
  const res = await housekeeping(env);
  await env.DB.prepare("UPDATE settings SET value=? WHERE key='housekeeping'").bind(JSON.stringify(res)).run();
}

