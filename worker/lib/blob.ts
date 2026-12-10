/* File storage. Uses R2 (binding FILES) when the account has it, otherwise Workers KV (binding KV),
   which is free on every Cloudflare account. KV keeps each file up to 25 MB. */
import { HttpError, type Env } from './util';

export const KV_LIMIT = 25 * 1024 * 1024;
type Meta = { contentType?: string; cacheControl?: string };

export async function blobPut(env: Env, key: string, file: File | Blob, meta: Meta) {
  if (env.FILES) { await env.FILES.put(key, (file as File).stream(), { httpMetadata: { contentType: meta.contentType, cacheControl: meta.cacheControl } }); return; }
  if (!env.KV) throw new HttpError(503, 'File storage is not set up. Add a KV namespace binding named KV (or an R2 bucket named FILES).');
  if (file.size > KV_LIMIT) throw new HttpError(413, 'Files larger than 25 MB cannot be stored. Please send big files on WhatsApp.');
  await env.KV.put(key, await file.arrayBuffer(), { metadata: meta });
}

export async function blobGet(env: Env, key: string): Promise<{ body: ReadableStream | ArrayBuffer; contentType?: string } | null> {
  if (env.FILES) { const o = await env.FILES.get(key); if (!o) return null; return { body: o.body, contentType: o.httpMetadata?.contentType }; }
  if (!env.KV) return null;
  const r = await env.KV.getWithMetadata<Meta>(key, 'arrayBuffer'); if (!r.value) return null;
  return { body: r.value, contentType: r.metadata?.contentType };
}

export async function blobDelete(env: Env, key: string) {
  if (env.FILES) return env.FILES.delete(key);
  if (env.KV) return env.KV.delete(key);
}
