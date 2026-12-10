export class ApiError extends Error { constructor(public status: number, msg: string, public fields?: Record<string, string>) { super(msg); } }
let csrf: string | null = null;
export const setCsrf = (t: string | null) => { csrf = t; };

/* Static preview mode (VITE_STATIC=1): answers GET requests from a captured snapshot, refuses writes. */
const STATIC = import.meta.env.VITE_STATIC === '1';
let snap: Promise<{ data: Record<string, any>; media: Record<string, string> }> | null = null;
const getSnap = () => (snap ||= fetch(`${import.meta.env.BASE_URL}snapshot.json`).then(r => r.json()));
let mediaMap: Record<string, string> = {};
if (STATIC) getSnap().then(s => { mediaMap = s.media; });
export const PREVIEW_MSG = 'This is a design preview. Forms, uploads and saving work once the site is deployed with its database.';
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal } = {}): Promise<T> {
  if (STATIC) {
    const m = opts.method || 'GET'; if (m !== 'GET') { if (path === '/api/public/pv') return {} as T; throw new ApiError(0, PREVIEW_MSG); }
    const s = await getSnap(); mediaMap = s.media; if (path in s.data) return structuredClone(s.data[path]); throw new ApiError(404, 'Not available in the preview.');
  }
  const h: Record<string, string> = {};
  if (opts.body !== undefined) h['Content-Type'] = 'application/json';
  if (csrf && opts.method && opts.method !== 'GET') h['X-CSRF'] = csrf;
  const r = await fetch(path, { method: opts.method || 'GET', headers: h, credentials: 'same-origin', signal: opts.signal,
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined) });
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : await r.text();
  if (!r.ok) throw new ApiError(r.status, (data && data.error) || `Request failed (${r.status})`, data?.fields);
  if (!ct.includes('json')) throw new ApiError(502, 'The website API returned an unexpected response. Please try again.');
  return data as T;
}
/* Upload with progress (fetch has no upload progress). */
export function upload<T = any>(path: string, form: FormData, onProgress?: (p: number) => void): Promise<T> {
  return new Promise((res, rej) => {
    if (STATIC) { rej(new ApiError(0, PREVIEW_MSG)); return; }
    const x = new XMLHttpRequest(); x.open('POST', path); if (csrf) x.setRequestHeader('X-CSRF', csrf);
    x.upload.onprogress = e => e.lengthComputable && onProgress?.(e.loaded / e.total);
    x.onload = () => { let d: any = null; try { d = JSON.parse(x.responseText); } catch { /* not json */ } x.status < 300 ? res(d) : rej(new ApiError(x.status, d?.error || 'Upload failed')); };
    x.onerror = () => rej(new ApiError(0, 'Network error during upload')); x.send(form);
  });
}
export const mediaUrl = (id?: number | null) => (id ? (STATIC ? (mediaMap[id] ? (/^https:/.test(mediaMap[id]) ? mediaMap[id] : import.meta.env.BASE_URL + mediaMap[id]) : '') : `/media/${id}`) : '');
export const isStatic = STATIC;
