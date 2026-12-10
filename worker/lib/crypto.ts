/* Password hashing (PBKDF2-SHA256, 210k iterations, per-user salt), tokens and HMAC signing.
   Uses only WebCrypto, which is available in Cloudflare Workers. */
const enc = new TextEncoder();
export const b64u = (buf: ArrayBuffer | Uint8Array) => {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));

export function randomToken(bytes = 32) { return b64u(crypto.getRandomValues(new Uint8Array(bytes))); }
/* Human-friendly code without look-alike characters (no 0/O, 1/I/L). */
export function randomCode(len = 10) {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; const r = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(r, x => A[x % A.length]).join('');
}
export async function sha256(s: string) { return b64u(await crypto.subtle.digest('SHA-256', enc.encode(s))); }

const ITER = 100000; // Cloudflare Workers cap PBKDF2 at 100k iterations
export async function hashPassword(pw: string, iter = ITER) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
  return `pbkdf2$${iter}$${b64u(salt)}$${b64u(bits)}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [alg, it, s, h] = stored.split('$'); if (alg !== 'pbkdf2') return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64u(s), iterations: +it }, key, 256));
  return timingSafeEqual(bits, fromB64u(h));
}
export function timingSafeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0;
}
export async function hmac(secret: string, data: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}
/* Expiring signed link for private files: /files/<id>?exp=..&sig=.. */
export async function signPath(secret: string, path: string, ttlSec = 600) {
  const exp = Math.floor(Date.now() / 1000) + ttlSec; const sig = await hmac(secret, `${path}|${exp}`);
  return `${path}?exp=${exp}&sig=${sig}`;
}
export async function verifySigned(secret: string, path: string, exp: string | null, sig: string | null) {
  if (!exp || !sig || +exp < Date.now() / 1000) return false;
  const want = await hmac(secret, `${path}|${exp}`);
  return timingSafeEqual(enc.encode(want), enc.encode(sig));
}
