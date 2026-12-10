import { useEffect, useState } from 'react';
import type { Field } from '../../shared/entities';
import { slugify } from '../../shared/entities';
import { api, upload, mediaUrl } from '../lib/api';

const arr = (v: unknown): any[] => Array.isArray(v) ? v : (() => { try { const j = JSON.parse(String(v ?? '[]')); return Array.isArray(j) ? j : []; } catch { return []; } })();

export function FieldInput({ f, value, onChange, refs }: { f: Field; value: any; onChange: (v: any) => void; refs?: Record<string, any[]> }) {
  const id = `f-${f.key}`;
  const wrap = (el: React.ReactNode) => <div className={`af ${['longtext', 'list', 'pairs', 'qa', 'formfields', 'medialist', 'slugs'].includes(f.type) ? 'wide' : ''}`}>
    <label htmlFor={id}>{f.label}{f.required ? ' *' : ''}</label>{el}{f.help && <small>{f.help}</small>}{f.max && typeof value === 'string' && <small className="cnt">{value.length}/{f.max}</small>}</div>;
  switch (f.type) {
    case 'text': case 'date': return wrap(<input id={id} className="ai" type={f.type === 'date' ? 'date' : 'text'} value={value ?? ''} maxLength={f.max} onChange={e => onChange(e.target.value)} />);
    case 'slug': return wrap(<input id={id} className="ai mono" value={value ?? ''} onChange={e => onChange(slugify(e.target.value) || e.target.value.toLowerCase())} />);
    case 'longtext': return wrap(<textarea id={id} className="ai" rows={f.max && f.max > 3000 ? 12 : 4} value={value ?? ''} maxLength={f.max} onChange={e => onChange(e.target.value)} />);
    case 'int': return wrap(<input id={id} className="ai" type="number" value={value ?? ''} onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))} />);
    case 'bool': return <div className="af"><label className="tg"><input type="checkbox" checked={!!Number(value)} onChange={e => onChange(e.target.checked ? 1 : 0)} /><span>{f.label}</span></label>{f.help && <small>{f.help}</small>}</div>;
    case 'select': {
      const opts = f.options ? f.options.map(o => [o, o]) : (refs?.[f.ref || ''] || []).map((r: any) => [r.id, r.name || r.title]);
      return wrap(<select id={id} className="ai" value={value ?? ''} onChange={e => onChange(f.options ? e.target.value : (e.target.value ? Number(e.target.value) : null))}>{!f.options && <option value="">— none —</option>}{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>);
    }
    case 'list': return wrap(<ListEd value={arr(value)} onChange={onChange} />);
    case 'slugs': { const all = refs?.[f.ref || ''] || []; const cur = arr(value);
      return wrap(<div className="chk">{all.map((r: any) => <label key={r.slug} className="tg"><input type="checkbox" checked={cur.includes(r.slug)} onChange={e => onChange(e.target.checked ? [...cur, r.slug] : cur.filter((x: string) => x !== r.slug))} /><span>{r.title}</span></label>)}</div>); }
    case 'pairs': return wrap(<RowsEd value={arr(value)} onChange={onChange} cols={[['label', 'Label'], ['value', 'Value']]} />);
    case 'qa': return wrap(<RowsEd value={arr(value)} onChange={onChange} cols={[['q', 'Question'], ['a', 'Answer']]} long />);
    case 'formfields': return wrap(<FormFieldsEd value={arr(value)} onChange={onChange} />);
    case 'media': return wrap(<MediaPick value={value ? Number(value) : null} onChange={onChange} />);
    case 'medialist': return wrap(<MediaList value={arr(value)} onChange={onChange} />);
  }
  return null;
}

function ListEd({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return <div className="rows">{value.map((v, i) => <div key={i} className="row"><input className="ai" value={v} onChange={e => onChange(value.map((x, j) => j === i ? e.target.value : x))} />
    <Mv i={i} n={value.length} on={(a, b) => { const c = [...value]; [c[a], c[b]] = [c[b], c[a]]; onChange(c); }} /><button type="button" className="ab x" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove">×</button></div>)}
    <button type="button" className="ab" onClick={() => onChange([...value, ''])}>+ Add</button></div>;
}
function RowsEd({ value, onChange, cols, long }: { value: any[]; onChange: (v: any[]) => void; cols: [string, string][]; long?: boolean }) {
  return <div className="rows">{value.map((v, i) => <div key={i} className={`row ${long ? 'col' : ''}`}>{cols.map(([k, l]) => long && k !== cols[0][0]
    ? <textarea key={k} className="ai" rows={2} placeholder={l} value={v[k] || ''} onChange={e => onChange(value.map((x, j) => j === i ? { ...x, [k]: e.target.value } : x))} />
    : <input key={k} className="ai" placeholder={l} value={v[k] || ''} onChange={e => onChange(value.map((x, j) => j === i ? { ...x, [k]: e.target.value } : x))} />)}
    <div className="rowb"><Mv i={i} n={value.length} on={(a, b) => { const c = [...value]; [c[a], c[b]] = [c[b], c[a]]; onChange(c); }} /><button type="button" className="ab x" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove">×</button></div></div>)}
    <button type="button" className="ab" onClick={() => onChange([...value, {}])}>+ Add</button></div>;
}
function FormFieldsEd({ value, onChange }: { value: any[]; onChange: (v: any[]) => void }) {
  const up = (i: number, k: string, v: any) => onChange(value.map((x, j) => j === i ? { ...x, [k]: v } : x));
  return <div className="rows">{value.map((v, i) => <div key={i} className="row ff">
    <input className="ai" placeholder="Question shown to customer" value={v.label || ''} onChange={e => up(i, 'label', e.target.value)} />
    <select className="ai" value={v.type || 'text'} onChange={e => up(i, 'type', e.target.value)}><option value="text">Short text</option><option value="number">Number</option><option value="select">Choice list</option><option value="textarea">Long text</option></select>
    {v.type === 'select' && <input className="ai" placeholder="Choices, separated by commas" value={Array.isArray(v.options) ? v.options.join(', ') : v.options || ''} onChange={e => up(i, 'options', e.target.value.split(',').map(s => s.trim()))} />}
    <label className="tg"><input type="checkbox" checked={!!v.required} onChange={e => up(i, 'required', e.target.checked)} /><span>Required</span></label>
    <button type="button" className="ab x" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove field">×</button></div>)}
    <button type="button" className="ab" onClick={() => onChange([...value, { label: '', type: 'text', options: [], required: false }])}>+ Add form field</button></div>;
}
const Mv = ({ i, n, on }: { i: number; n: number; on: (a: number, b: number) => void }) => <><button type="button" className="ab" disabled={i === 0} onClick={() => on(i, i - 1)} aria-label="Move up">↑</button><button type="button" className="ab" disabled={i === n - 1} onClick={() => on(i, i + 1)} aria-label="Move down">↓</button></>;

export function MediaPick({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [open, setOpen] = useState(false);
  return <div className="mp">{value ? <img src={mediaUrl(value)} alt="" /> : <div className="mp-e">No image</div>}
    <div className="mp-b"><button type="button" className="ab" onClick={() => setOpen(true)}>{value ? 'Change' : 'Choose image'}</button>{value && <button type="button" className="ab" onClick={() => onChange(null)}>Remove</button>}</div>
    {open && <MediaDialog onPick={id => { onChange(id); setOpen(false); }} onClose={() => setOpen(false)} />}</div>;
}
export function MediaList({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const [open, setOpen] = useState(false);
  return <div><div className="ml">{value.map((id, i) => <div key={id + '-' + i} className="ml-i"><img src={mediaUrl(id)} alt="" /><div><Mv i={i} n={value.length} on={(a, b) => { const c = [...value]; [c[a], c[b]] = [c[b], c[a]]; onChange(c); }} /><button type="button" className="ab x" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove">×</button></div></div>)}</div>
    <button type="button" className="ab" onClick={() => setOpen(true)}>+ Add images</button>{open && <MediaDialog multi onPick={id => onChange([...value, id])} onClose={() => setOpen(false)} />}</div>;
}
export function MediaDialog({ onPick, onClose, multi }: { onPick: (id: number) => void; onClose: () => void; multi?: boolean }) {
  const [rows, setRows] = useState<any[]>([]); const [q, setQ] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const load = () => api(`/api/admin/media?q=${encodeURIComponent(q)}`).then(r => setRows(r.rows.filter((m: any) => m.mime.startsWith('image/'))));
  useEffect(() => { load(); }, [q]); // eslint-disable-line
  const up = async (files: FileList | null) => { if (!files) return; setBusy(true); setErr(''); try { for (const f of Array.from(files)) { const fd = new FormData(); fd.append('file', f); fd.append('folder', 'general'); const m = await upload('/api/admin/media', fd); onPick(m.id); } await load(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  return <div className="dlg" role="dialog" aria-modal="true" aria-label="Media library" onClick={e => e.target === e.currentTarget && onClose()}><div className="dlg-b">
    <div className="dlg-h"><b>Choose {multi ? 'images' : 'an image'}</b><input className="ai" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} /><label className="ab">{busy ? 'Uploading…' : 'Upload new'}<input type="file" accept="image/*" multiple className="sr" onChange={e => up(e.target.files)} /></label><button className="ab" onClick={onClose}>Done</button></div>
    {err && <p className="aerr">{err}</p>}
    <div className="mg">{rows.map(m => <button key={m.id} type="button" onClick={() => onPick(m.id)} title={m.alt || m.filename}><img src={mediaUrl(m.id)} alt={m.alt} loading="lazy" />{m.demo ? <span className="dm">demo</span> : null}</button>)}</div>
  </div></div>;
}
