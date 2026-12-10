import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword, signPath, verifySigned, randomCode } from '../../worker/lib/crypto';
import { checkUpload, imageSize } from '../../worker/lib/files';
import { coerce } from '../../worker/lib/util';
import { ENTITIES, slugify } from '../../shared/entities';

describe('passwords', () => {
  it('hashes with a per-user salt and verifies', async () => {
    const a = await hashPassword('Correct-horse-9', 1000), b = await hashPassword('Correct-horse-9', 1000);
    expect(a).not.toEqual(b);
    expect(await verifyPassword('Correct-horse-9', a)).toBe(true);
    expect(await verifyPassword('wrong-password-9', a)).toBe(false);
  });
});

describe('signed download links', () => {
  it('accepts valid and rejects tampered or expired links', async () => {
    const url = await signPath('s'.repeat(40), '/files/7', 60); const u = new URL('http://x' + url);
    expect(await verifySigned('s'.repeat(40), '/files/7', u.searchParams.get('exp'), u.searchParams.get('sig'))).toBe(true);
    expect(await verifySigned('s'.repeat(40), '/files/8', u.searchParams.get('exp'), u.searchParams.get('sig'))).toBe(false);
    expect(await verifySigned('s'.repeat(40), '/files/7', '1', u.searchParams.get('sig'))).toBe(false);
  });
  it('tracking codes avoid look-alike characters', () => { for (let i = 0; i < 50; i++) expect(randomCode(8)).toMatch(/^[A-HJ-NP-Z2-9]{8}$/); });
});

describe('upload validation', () => {
  const f = (bytes: number[] | string, name: string) => new File([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)], name);
  it('accepts a real PDF', async () => { await expect(checkUpload(f('%PDF-1.7 hello', 'a.pdf'), 5, ['pdf'])).resolves.toMatchObject({ ext: 'pdf' }); });
  it('rejects a renamed executable', async () => { await expect(checkUpload(f('MZ\x90\x00', 'a.pdf'), 5, ['pdf'])).rejects.toThrow(/does not look like/); });
  it('rejects disallowed extensions', async () => { await expect(checkUpload(f('x', 'a.exe'), 5, ['pdf'])).rejects.toThrow(/not accepted/); });
  it('rejects SVG with script', async () => { await expect(checkUpload(f('<svg><script>alert(1)</script></svg>', 'a.svg'), 5, ['svg'])).rejects.toThrow(/scripts/); });
  it('rejects oversized files', async () => { await expect(checkUpload(f('%PDF' + 'x'.repeat(2 * 1048576), 'a.pdf'), 1, ['pdf'])).rejects.toThrow(/larger/); });
  it('reads PNG dimensions', async () => {
    const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 3, 0x20, 0, 0, 2, 0x58];
    expect(await imageSize(f(png, 'a.png'))).toEqual([800, 600]);
  });
});

describe('content validation', () => {
  const svc = ENTITIES.services.fields;
  const F = (k: string) => svc.find(x => x.key === k)!;
  it('requires titles and enforces length', () => {
    expect(() => coerce(F('title'), '')).toThrow(/required/);
    expect(() => coerce(F('title'), 'x'.repeat(500))).toThrow(/too long/);
  });
  it('normalises slugs, booleans and lists', () => {
    expect(coerce(F('slug'), ' CTP Plate Making! ')).toBe('ctp-plate-making');
    expect(coerce(F('published'), 'true')).toBe(1);
    expect(JSON.parse(coerce(F('benefits'), [' a ', '', 'b']) as string)).toEqual(['a', 'b']);
  });
  it('sanitises custom order-form fields', () => {
    const v = JSON.parse(coerce(F('fields'), [{ label: 'Plate size', type: 'evil', options: 'A, B' }]) as string);
    expect(v[0]).toMatchObject({ key: 'plate_size', type: 'text', options: ['A', 'B'], required: false });
  });
  it('slugify', () => expect(slugify('Noor Tea — premium carton')).toBe('noor-tea-premium-carton'));
});

