import type { MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Env, User, Ctx } from './util';
import { HttpError, ip } from './util';
import { randomToken, sha256 } from './crypto';

type V = { Bindings: Env; Variables: { user: User; csrf: string } };
export const COOKIE = 'jr_s';
const TTL_H = 12;

export async function createSession(c: Ctx, userId: number) {
  const token = randomToken(32), csrf = randomToken(18);
  const exp = new Date(Date.now() + TTL_H * 3600e3).toISOString();
  await c.env.DB.prepare('INSERT INTO sessions (id,user_id,csrf,expires_at,ip,ua) VALUES (?,?,?,?,?,?)')
    .bind(await sha256(token), userId, csrf, exp, ip(c), (c.req.header('user-agent') || '').slice(0, 200)).run();
  setCookie(c, COOKIE, token, { httpOnly: true, sameSite: 'Strict', secure: c.env.COOKIE_SECURE === 'true', path: '/', maxAge: TTL_H * 3600 });
  return csrf;
}
export async function destroySession(c: Ctx) {
  const t = getCookie(c, COOKIE); if (t) await c.env.DB.prepare('DELETE FROM sessions WHERE id=?').bind(await sha256(t)).run();
  deleteCookie(c, COOKIE, { path: '/' });
}
export async function readSession(c: Ctx): Promise<{ user: User; csrf: string } | null> {
  const t = getCookie(c, COOKIE); if (!t) return null;
  const r = await c.env.DB.prepare(
    `SELECT u.id,u.email,u.name,u.role,s.csrf,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND u.active=1`
  ).bind(await sha256(t)).first<any>();
  if (!r || new Date(r.expires_at) < new Date()) return null;
  return { user: { id: r.id, email: r.email, name: r.name, role: r.role }, csrf: r.csrf };
}

/* Server-side authorization for every /api/admin request. State-changing requests
   must echo the per-session CSRF token in X-CSRF (cookie is also SameSite=Strict). */
export const requireAuth: MiddlewareHandler<V> = async (c, next) => {
  const s = await readSession(c as unknown as Ctx);
  if (!s) throw new HttpError(401, 'Please sign in.');
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD' && c.req.header('x-csrf') !== s.csrf) throw new HttpError(403, 'Session check failed. Reload the page and try again.');
  c.set('user', s.user); c.set('csrf', s.csrf);
  await next();
};
export const allow = (...roles: User['role'][]): MiddlewareHandler<V> => async (c, next) => {
  if (!roles.includes(c.get('user').role)) throw new HttpError(403, 'Your role does not allow this action.');
  await next();
};
/* Viewers may read; only owners and editors may write. */
export const writers: MiddlewareHandler<V> = async (c, next) => {
  if (c.req.method !== 'GET' && c.get('user').role === 'viewer') throw new HttpError(403, 'Viewers have read-only access.');
  await next();
};
