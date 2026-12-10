import { UPLOAD_TYPES } from '../../shared/entities';
import { bad } from './util';

/* Check the first bytes of an upload so a renamed executable cannot pass as artwork. */
const MAGIC: Record<string, (b: Uint8Array) => boolean> = {
  pdf: b => s(b, 0, '%PDF'),
  ai: b => s(b, 0, '%PDF') || s(b, 0, '%!PS'),
  eps: b => s(b, 0, '%!PS') || (b[0] === 0xc5 && b[1] === 0xd0 && b[2] === 0xd3 && b[3] === 0xc6),
  png: b => b[0] === 0x89 && s(b, 1, 'PNG'),
  jpg: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  jpeg: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  tif: b => s(b, 0, 'II*\0') || s(b, 0, 'MM\0*'),
  tiff: b => s(b, 0, 'II*\0') || s(b, 0, 'MM\0*'),
  psd: b => s(b, 0, '8BPS'),
  cdr: b => s(b, 0, 'RIFF') || (b[0] === 0x50 && b[1] === 0x4b), // CorelDRAW: RIFF (old) or ZIP container (X4+)
  zip: b => b[0] === 0x50 && b[1] === 0x4b,
  svg: b => { const t = new TextDecoder().decode(b.slice(0, 512)).toLowerCase(); return t.includes('<svg') || t.includes('<?xml'); },
  webp: b => s(b, 0, 'RIFF') && s(b, 8, 'WEBP'),
  avif: b => s(b, 4, 'ftyp'),
  mp4: b => s(b, 4, 'ftyp'),
  webm: b => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3,
};
function s(b: Uint8Array, at: number, str: string) { for (let i = 0; i < str.length; i++) if (b[at + i] !== str.charCodeAt(i)) return false; return true; }

export const ext = (name: string) => (name.split('.').pop() || '').toLowerCase();
export const safeName = (name: string) => name.replace(/[^\w.\- ]+/g, '_').replace(/\s+/g, ' ').slice(-120) || 'file';

export async function checkUpload(file: File, maxMb: number, allowed: string[]) {
  if (!file || typeof file === 'string') throw bad('No file received.');
  const e = ext(file.name);
  if (!allowed.includes(e)) throw bad(`.${e || '?'} files are not accepted. Allowed: ${allowed.map(x => x.toUpperCase()).join(', ')}.`);
  if (file.size > maxMb * 1024 * 1024) throw bad(`File is larger than ${maxMb} MB.`);
  if (file.size === 0) throw bad('File is empty.');
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const check = MAGIC[e]; if (check && !check(head)) throw bad(`This file does not look like a real .${e} file.`);
  if (e === 'svg') { const txt = (await file.text()).toLowerCase(); if (/<script|on\w+\s*=|javascript:|<foreignobject/.test(txt)) throw bad('SVG files with scripts are not accepted.'); }
  const mime = UPLOAD_TYPES[e]?.[0] || ({ webp: 'image/webp', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm' } as Record<string, string>)[e] || 'application/octet-stream';
  return { ext: e, mime };
}
export const ORDER_EXTS = Object.keys(UPLOAD_TYPES);
export const MEDIA_EXTS = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'svg', 'mp4', 'webm', 'pdf'];

/* Read width/height from PNG, JPEG or WebP headers (no image library needed). */
export async function imageSize(file: File): Promise<[number, number] | null> {
  const b = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
  const dv = new DataView(b.buffer);
  if (b[0] === 0x89 && b[1] === 0x50) return [dv.getUint32(16), dv.getUint32(20)];
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2; while (i < b.length - 9) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; const len = dv.getUint16(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [dv.getUint16(i + 7), dv.getUint16(i + 5)]; i += 2 + len; }
  }
  if (s(b, 0, 'RIFF') && s(b, 8, 'WEBP')) {
    if (s(b, 12, 'VP8X')) return [1 + (b[24] | b[25] << 8 | b[26] << 16), 1 + (b[27] | b[28] << 8 | b[29] << 16)];
    if (s(b, 12, 'VP8L')) { const v = dv.getUint32(21, true); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
    if (s(b, 12, 'VP8 ')) return [dv.getUint16(26, true) & 0x3fff, dv.getUint16(28, true) & 0x3fff];
  }
  return null;
}
