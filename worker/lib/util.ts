import type { Context } from 'hono';
import type { Field } from '../../shared/entities';
import { slugify } from '../../shared/entities';

export interface Env {
  DB: D1Database; FILES?: R2Bucket; KV?: KVNamespace; ASSETS: Fetcher;
  SITE_URL: string; MAX_UPLOAD_MB: string; COOKIE_SECURE: string;
  SETUP_TOKEN?: string; SIGNING_SECRET?: string; TURNSTILE_SECRET?: string;
}
export interface User { id: number; email: string; name: string; role: 'owner' | 'editor' | 'viewer' }
export type Ctx = Context<{ Bindings: Env; Variables: { user: User; csrf: string } }>;

export class HttpError extends Error { constructor(public status: number, msg: string, public fields?: Record<string, string>) { super(msg); } }
export const bad = (msg: string, fields?: Record<string, string>) => new HttpError(400, msg, fields);

export const ip = (c: Ctx) => c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || '127.0.0.1';
export const J = <T = unknown>(s: unknown, d: T): T => { if (typeof s !== 'string') return d; try { return JSON.parse(s) as T; } catch { return d; } };
export const nowIso = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

/* Validate a value against a shared Field definition and return the DB-ready value. */
export function coerce(f: Field, v: unknown): unknown {
  const str = (x: unknown) => (x == null ? '' : String(x)).trim();
  const lim = (s: string) => { if (f.max && s.length > f.max) throw bad(`${f.label} is too long (max ${f.max} characters).`, { [f.key]: 'Too long' }); return s; };
  switch (f.type) {
    case 'text': case 'longtext': { const s = lim(str(v)); if (f.required && !s) throw bad(`${f.label} is required.`, { [f.key]: 'Required' }); return s; }
    case 'slug': { const s = slugify(str(v)); if (!s) throw bad(`${f.label} is required.`, { [f.key]: 'Required' }); return s; }
    case 'int': case 'media': case 'select': {
      if (f.type === 'select' && f.options) { const s = str(v); if (s && !f.options.includes(s)) throw bad(`Invalid ${f.label}.`); return s || f.options[0]; }
      if (v === '' || v == null) return null; const n = Number(v); if (!Number.isFinite(n)) throw bad(`${f.label} must be a number.`); return Math.round(n);
    }
    case 'bool': return v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0;
    case 'date': { const s = str(v); if (s && !/^\d{4}-\d{2}-\d{2}$/.test(s)) throw bad(`${f.label} must be a date.`); return s || null; }
    case 'list': case 'slugs': { const a = Array.isArray(v) ? v : J<unknown[]>(v, []); return JSON.stringify(a.map(str).filter(Boolean).slice(0, 100).map(x => x.slice(0, 500))); }
    case 'medialist': { const a = Array.isArray(v) ? v : J<unknown[]>(v, []); return JSON.stringify(a.map(Number).filter(Number.isFinite).slice(0, 60)); }
    case 'pairs': { const a = Array.isArray(v) ? v : J<any[]>(v, []); return JSON.stringify(a.filter(x => x && (x.label || x.value)).slice(0, 60).map(x => ({ label: str(x.label).slice(0, 200), value: str(x.value).slice(0, 1000) }))); }
    case 'qa': { const a = Array.isArray(v) ? v : J<any[]>(v, []); return JSON.stringify(a.filter(x => x && x.q).slice(0, 40).map(x => ({ q: str(x.q).slice(0, 300), a: str(x.a).slice(0, 2000) }))); }
    case 'formfields': {
      const a = Array.isArray(v) ? v : J<any[]>(v, []);
      return JSON.stringify(a.filter(x => x && x.label).slice(0, 20).map(x => ({
        key: slugify(str(x.key || x.label)).replace(/-/g, '_').slice(0, 40), label: str(x.label).slice(0, 120),
        type: ['text', 'number', 'select', 'textarea'].includes(x.type) ? x.type : 'text',
        options: Array.isArray(x.options) ? x.options.map(str).filter(Boolean).slice(0, 30) : str(x.options).split(',').map(s => s.trim()).filter(Boolean).slice(0, 30),
        required: !!x.required,
      })));
    }
  }
  return null;
}

export async function audit(c: Ctx, action: string, entity = '', entityId: string | number = '', detail = '') {
  const u = c.get('user');
  await c.env.DB.prepare('INSERT INTO audit_log (user_id,action,entity,entity_id,detail,ip) VALUES (?,?,?,?,?,?)')
    .bind(u?.id ?? null, action, entity, String(entityId), detail.slice(0, 1000), ip(c)).run();
}

/* Fixed-window rate limiter stored in D1. */
export async function rateLimit(c: Ctx, name: string, limit: number, windowSec: number) {
  const now = Math.floor(Date.now() / 1000), win = Math.floor(now / windowSec);
  const bucket = `${name}:${ip(c)}:${win}`;
  const row = await c.env.DB.prepare(
    `INSERT INTO rate_limits (bucket,count,expires_at) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count`
  ).bind(bucket, (win + 1) * windowSec).first<{ count: number }>();
  if (Math.random() < 0.02) await c.env.DB.prepare('DELETE FROM rate_limits WHERE expires_at < ?').bind(now).run();
  if ((row?.count ?? 0) > limit) throw new HttpError(429, 'Too many requests. Please wait a few minutes and try again.');
}

export async function turnstile(c: Ctx, token: unknown) {
  if (!c.env.TURNSTILE_SECRET) return; // not configured
  const fd = new FormData(); fd.append('secret', c.env.TURNSTILE_SECRET); fd.append('response', String(token || '')); fd.append('remoteip', ip(c));
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: fd });
  const j = await r.json<{ success: boolean }>(); if (!j.success) throw bad('Security check failed. Please try again.');
}

export async function getSettings(db: D1Database) {
  const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>();
  const o: Record<string, any> = {}; for (const r of results) o[r.key] = J(r.value, null); return o;
}

/* Secret used to sign private download links. Uses the SIGNING_SECRET secret when set; otherwise a random
   value is created once and kept in its own table (never returned by any API or included in backups). */
let cachedSigning: string | null = null;
export async function signingSecret(env: Env): Promise<string> {
  if (env.SIGNING_SECRET) return env.SIGNING_SECRET;
  if (cachedSigning) return cachedSigning;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS app_secrets (key TEXT PRIMARY KEY, value TEXT NOT NULL)').run();
  let r = await env.DB.prepare("SELECT value FROM app_secrets WHERE key='signing'").first<{ value: string }>();
  if (!r) {
    const b = new Uint8Array(32); crypto.getRandomValues(b); const v = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    await env.DB.prepare("INSERT OR IGNORE INTO app_secrets (key, value) VALUES ('signing', ?)").bind(v).run();
    r = await env.DB.prepare("SELECT value FROM app_secrets WHERE key='signing'").first<{ value: string }>();
  }
  cachedSigning = r!.value; return cachedSigning;
}
