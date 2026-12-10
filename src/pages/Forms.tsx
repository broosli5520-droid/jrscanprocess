import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHead } from '../components/Sections';
import { usePage } from '../lib/page';
import { useStore, type BasketItem } from '../lib/store';
import { api, upload, ApiError } from '../lib/api';
import { useFetch } from '../lib/hooks';
import { Arrow, Btn, WaIcon, Loading } from '../components/ui';

const EXTS = ['pdf', 'jpg', 'jpeg', 'png', 'tif', 'tiff', 'svg', 'ai', 'psd', 'cdr', 'eps', 'zip'];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
interface Up { key: string; name: string; size: number; progress: number; id?: number; token?: string; error?: string }

function useTurnstile(siteKey?: string) {
  const [token, setToken] = useState(''); const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!siteKey || !box.current) return; const w = window as any;
    const render = () => w.turnstile?.render(box.current, { sitekey: siteKey, callback: setToken });
    if (w.turnstile) render(); else { const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'; s.async = true; s.onload = render; document.head.appendChild(s); }
  }, [siteKey]);
  return { token, box };
}

function ItemEditor({ initial, onSave, onCancel }: { initial: Partial<BasketItem>; onSave: (i: Omit<BasketItem, 'uid'>) => void; onCancel?: () => void }) {
  const { data: svcs } = useFetch<any[]>('/api/public/services');
  const [it, setIt] = useState<Partial<BasketItem>>({ quantity: 1, specs: {}, ...initial }); const [err, setErr] = useState<Record<string, string>>({});
  const svc = svcs?.find(s => s.slug === it.service);
  const set = (k: keyof BasketItem, v: any) => setIt(x => ({ ...x, [k]: v }));
  const save = () => {
    const e: Record<string, string> = {}; if (!svc) e.service = 'Choose a service.';
    for (const f of svc?.fields || []) if (f.required && !String(it.specs?.[f.key] || '').trim()) e[f.key] = `${f.label} is required.`;
    if (!(Number(it.quantity) >= 1)) e.quantity = 'Enter a quantity of at least 1.';
    setErr(e); if (Object.keys(e).length) return;
    onSave({ service: svc.slug, title: svc.title, quantity: Number(it.quantity), width_mm: it.width_mm, height_mm: it.height_mm, material: it.material, finish: it.finish, specs: it.specs || {}, notes: it.notes });
  };
  if (!svcs) return <Loading />;
  return <div className="ied">
    <label className="field wide"><span>Service</span><select className="select" value={it.service || ''} onChange={e => setIt({ ...it, service: e.target.value, specs: {}, material: '', finish: '' })} aria-invalid={!!err.service}>
      <option value="">Choose a service…</option>{svcs.map(s => <option key={s.slug} value={s.slug}>{s.title}</option>)}</select>{err.service && <span className="err">{err.service}</span>}</label>
    {svc && <>
      <label className="field"><span>Quantity</span><input className="input" type="number" min={1} inputMode="numeric" value={it.quantity} onChange={e => set('quantity', e.target.value)} aria-invalid={!!err.quantity} />{err.quantity && <span className="err">{err.quantity}</span>}</label>
      <div className="field"><span>Finished size (mm, optional)</span><div className="dims"><input className="input" inputMode="decimal" placeholder="Width" aria-label="Width in millimetres" value={it.width_mm || ''} onChange={e => set('width_mm', e.target.value)} /><span aria-hidden="true">×</span><input className="input" inputMode="decimal" placeholder="Height" aria-label="Height in millimetres" value={it.height_mm || ''} onChange={e => set('height_mm', e.target.value)} /></div></div>
      {svc.materials.length > 0 && <fieldset className="field wide"><legend>Material</legend><div className="chips">{svc.materials.map((m: string) => <button type="button" key={m} className="chip" aria-pressed={it.material === m} onClick={() => set('material', it.material === m ? '' : m)}>{m}</button>)}</div></fieldset>}
      {svc.finishes.length > 0 && <fieldset className="field wide"><legend>Finishing</legend><div className="chips">{svc.finishes.map((m: string) => <button type="button" key={m} className="chip" aria-pressed={it.finish === m} onClick={() => set('finish', it.finish === m ? '' : m)}>{m}</button>)}</div></fieldset>}
      {svc.fields.map((f: any) => <label key={f.key} className={`field ${f.type === 'textarea' ? 'wide' : ''}`}><span>{f.label}{f.required ? ' *' : ''}</span>
        {f.type === 'select' ? <select className="select" value={it.specs?.[f.key] || ''} onChange={e => set('specs', { ...it.specs, [f.key]: e.target.value })} aria-invalid={!!err[f.key]}><option value="">Choose…</option>{f.options.map((o: string) => <option key={o}>{o}</option>)}</select>
          : f.type === 'textarea' ? <textarea className="textarea" value={it.specs?.[f.key] || ''} onChange={e => set('specs', { ...it.specs, [f.key]: e.target.value })} />
          : <input className="input" type={f.type === 'number' ? 'number' : 'text'} value={it.specs?.[f.key] || ''} onChange={e => set('specs', { ...it.specs, [f.key]: e.target.value })} aria-invalid={!!err[f.key]} />}
        {err[f.key] && <span className="err">{err[f.key]}</span>}</label>)}
      <label className="field wide"><span>Notes for this item (optional)</span><textarea className="textarea" rows={3} value={it.notes || ''} onChange={e => set('notes', e.target.value)} placeholder="Pantone codes, reference job, special instructions…" /></label>
    </>}
    <div className="ied-act wide"><button type="button" className="btn" onClick={save}>{initial.service && initial.title ? 'Save item' : 'Add to project'} <Arrow /></button>{onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>}</div>
  </div>;
}

/* Simple WhatsApp order: pick services, describe the job, add name + phone, send.
   The order is saved (reference + tracking code) and WhatsApp opens with everything typed in. */
export function ProjectFormPage({ kind }: { kind: 'quote' | 'order' }) {
  const { head } = usePage(kind === 'quote' ? 'request-quote' : 'order');
  const { boot, wa, basket, setBasket } = useStore(); const [sp] = useSearchParams();
  const services = boot?.services || [];
  const [picked, setPicked] = useState<string[]>(() => Array.from(new Set([...(sp.get('service') ? sp.get('service')!.split(',').filter(Boolean) : []), ...basket.map(b => b.service)])));
  const [f, setF] = useState({ details: sp.get('details') || '', name: '', phone: '', city: '', website: '' });
  const [files, setFiles] = useState<Up[]>([]); const [err, setErr] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false); const [done, setDone] = useState<any>(null); const [formErr, setFormErr] = useState('');
  const ts = useTurnstile(boot?.settings.forms?.turnstile_site_key); const maxMb = Number(boot?.settings.forms?.max_upload_mb || 50);
  const toggle = (slug: string) => setPicked(p => p.includes(slug) ? p.filter(x => x !== slug) : [...p, slug]);
  const addFiles = (list: FileList | null) => {
    if (!list) return;
    for (const file of Array.from(list).slice(0, 10)) {
      const key = Math.random().toString(36).slice(2); const ext = file.name.split('.').pop()?.toLowerCase() || ''; const base: Up = { key, name: file.name, size: file.size, progress: 0 };
      if (!EXTS.includes(ext)) { setFiles(x => [...x, { ...base, error: `.${ext} not accepted` }]); continue; }
      if (file.size > maxMb * 1048576) { setFiles(x => [...x, { ...base, error: `Larger than ${maxMb} MB` }]); continue; }
      setFiles(x => [...x, base]); const fd = new FormData(); fd.append('file', file);
      upload<any>('/api/public/upload', fd, pr => setFiles(x => x.map(u => u.key === key ? { ...u, progress: pr } : u)))
        .then(r => setFiles(x => x.map(u => u.key === key ? { ...u, id: r.id, token: r.token, progress: 1 } : u)))
        .catch(e => setFiles(x => x.map(u => u.key === key ? { ...u, error: e.message } : u)));
    }
  };
  const titleOf = (slug: string) => services.find(x => x.slug === slug)?.title || slug;
  const buildMsg = (r: any) => [`Assalam o Alaikum ${boot?.settings.business?.name || 'JR Scan Process'},`, `New ${kind === 'quote' ? 'quotation request' : 'order'}: ${r.ref}`, '',
    `Services: ${picked.map(titleOf).join(', ')}`, f.details ? `Details: ${f.details}` : '', '', `Name: ${f.name}`, `Phone: ${f.phone}`, f.city ? `City: ${f.city}` : '',
    files.some(x => x.id) ? `Files uploaded on the website: ${files.filter(x => x.id).length}` : 'I will send my files in this chat.'].filter((l, i, a) => l || a[i - 1]).join('\n');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setFormErr('');
    const er: Record<string, string> = {};
    if (!picked.length) er.items = 'Choose at least one service.';
    if (f.name.trim().length < 2) er.name = 'Please enter your name.';
    if (!/^[+\d][\d\s-]{6,19}$/.test(f.phone.trim())) er.phone = 'Please enter a valid phone number, e.g. 0300 1234567.';
    if (files.some(x => !x.error && !x.id)) er.files = 'Please wait for uploads to finish.';
    setErr(er); if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const r = await api('/api/public/orders', { method: 'POST', body: { kind, simple: true, items: picked.map(sv => ({ service: sv, quantity: 1, notes: f.details })), contact: { name: f.name, phone: f.phone, city: f.city }, message: f.details, website: f.website, turnstile: ts.token, files: files.filter(x => x.id).map(x => ({ id: x.id, token: x.token })) } });
      const msg = buildMsg(r); const url = wa(msg); setDone({ ...r, msg, url }); setBasket([]); scrollTo(0, 0);
      if (url && boot?.settings.automation?.open_whatsapp_after_order !== false) setTimeout(() => { location.href = url; }, 900); // automation: open WhatsApp with the order typed in
    } catch (x) { const a = x as ApiError; setFormErr(a.message); if (a.fields) setErr(a.fields); } finally { setBusy(false); }
  };

  if (done) return <section className="wrap phd"><div className="ok-card glass rim">
    <p className="eyebrow">Order received</p><h1 className="t-1">Thank you, {f.name.split(' ')[0]}.</h1>
    <p className="lead">{done.url ? 'WhatsApp is opening with your order typed in. Just press send.' : 'Your order is saved. The studio will contact you shortly.'}</p>
    <dl className="codes"><div><dt className="label">Reference</dt><dd className="num">{done.ref}</dd></div><div><dt className="label">Tracking code</dt><dd className="num">{done.code}</dd></div></dl>
    <p className="mut sm">Save these two codes to track your order. The tracking code is shown only once.</p>
    <div className="row-btns">{done.url && <a className="btn wa" href={done.url}><WaIcon /> Open WhatsApp</a>}<Link className="btn ghost" to={`/track-order?ref=${done.ref}`}>Track order</Link></div>
  </div></section>;

  return <>
    <PageHead head={head} crumbs={[[kind === 'quote' ? 'Request a quote' : 'Order']]} />
    <section className="wrap"><form className="order glass rim" onSubmit={submit} noValidate>
      <div className="o-step"><span className="o-n">1</span><div className="o-b"><h2 className="t-4">What do you need?</h2>
        <div className="chips" role="group" aria-label="Services">{services.map(x => <button type="button" key={x.slug} className="chip" aria-pressed={picked.includes(x.slug)} onClick={() => toggle(x.slug)}>{x.title}</button>)}</div>
        {err.items && <p className="err">{err.items}</p>}
        <label className="field"><span>Details (optional)</span><textarea className="textarea" rows={3} value={f.details} onChange={e => setF({ ...f, details: e.target.value })} placeholder="e.g. 3 carton designs, 4 colours, size 120 × 180 mm, needed by Friday" /></label></div></div>
      <div className="o-step"><span className="o-n">2</span><div className="o-b"><h2 className="t-4">Your details</h2>
        <div className="fgrid">
          <label className="field"><span>Name *</span><input className="input" autoComplete="name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} aria-invalid={!!err.name} />{err.name && <span className="err">{err.name}</span>}</label>
          <label className="field"><span>Phone / WhatsApp *</span><input className="input" type="tel" autoComplete="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} aria-invalid={!!err.phone} />{err.phone && <span className="err">{err.phone}</span>}</label>
          <label className="field wide"><span>City (optional)</span><input className="input" autoComplete="address-level2" value={f.city} onChange={e => setF({ ...f, city: e.target.value })} /></label>
        </div></div></div>
      <div className="o-step"><span className="o-n">3</span><div className="o-b"><h2 className="t-4">Files <span className="mut sm">(optional — you can also send them on WhatsApp)</span></h2>
        <label className="drop"><input type="file" multiple accept={EXTS.map(x => '.' + x).join(',')} onChange={e => { addFiles(e.target.files); e.target.value = ''; }} className="sr" /><b>Choose files</b><span className="mut">PDF, AI, PSD, CDR, JPG, PNG… up to {maxMb} MB</span></label>
        {files.length > 0 && <ul className="ups">{files.map(u => <li key={u.key}><span>{u.name}</span><span className="mut">{(u.size / 1048576).toFixed(1)} MB</span>{u.error ? <span className="err">{u.error}</span> : u.id ? <span className="ok">Uploaded</span> : <span className="bar"><i style={{ transform: `scaleX(${u.progress})` }} /></span>}<button type="button" className="link" onClick={() => setFiles(files.filter(x => x.key !== u.key))} aria-label={`Remove ${u.name}`}>Remove</button></li>)}</ul>}
        {err.files && <p className="err">{err.files}</p>}</div></div>
      <label className="hp" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} /></label><div ref={ts.box} />
      <div className="o-sub">{formErr && <p className="err" role="alert">{formErr}</p>}
        <button className="btn wa big" type="submit" disabled={busy}><WaIcon /> {busy ? 'Sending…' : 'Send order on WhatsApp'}</button>
        <p className="mut sm">You get a reference number, and WhatsApp opens with your order written for you.</p></div>
    </form></section>
  </>;
}

export function TrackPage() {
  const { head } = usePage('track-order'); const [sp] = useSearchParams();
  const [ref, setRef] = useState(sp.get('ref') || ''); const [code, setCode] = useState(''); const [res, setRes] = useState<any>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const STEPS = ['New Inquiry', 'Under Review', 'Quotation Sent', 'Awaiting Approval', 'Confirmed', 'In Production', 'Ready', 'Completed'];
  const go = async (e: React.FormEvent) => { e.preventDefault(); setErr(''); setBusy(true); try { setRes(await api('/api/public/track', { method: 'POST', body: { ref, code } })); } catch (x: any) { setErr(x.message); setRes(null); } finally { setBusy(false); } };
  const at = res ? STEPS.indexOf(res.status) : -1;
  return <><PageHead head={head} crumbs={[['Track an order']]} />
    <section className="sec tight ivory"><div className="wrap grid">
      <form className="c1-5 trk-f" onSubmit={go}><label className="field"><span>Reference number</span><input className="input num" value={ref} onChange={e => setRef(e.target.value)} placeholder="JR-261210-XXXXX" required autoComplete="off" /></label>
        <label className="field"><span>Private tracking code</span><input className="input num" value={code} onChange={e => setCode(e.target.value)} placeholder="8 characters" required autoComplete="off" /></label>
        {err && <p className="err" role="alert">{err}</p>}<button className="btn" disabled={busy}>{busy ? 'Checking…' : 'Check status'} <Arrow /></button>
        <p className="mut" style={{ fontSize: '.85rem' }}>Lost your code? <Link to="/contact">Contact the studio</Link> with your reference number.</p></form>
      <div className="c7-12" aria-live="polite">{res && <div className="trk-r">
        <p className="label">{res.kind === 'order' ? 'Order' : 'Quotation request'} · {res.ref}</p>
        <h2 className="t-2">{res.status}</h2>
        {res.status === 'Cancelled' ? <p className="lead">This request was cancelled. Contact the studio if this is unexpected.</p> :
          <ol className="trk-s">{STEPS.map((s, i) => <li key={s} className={i < at ? 'done' : i === at ? 'now' : ''}><span />{s}</li>)}</ol>}
        <dl className="specs">{res.quote_amount != null && <div><dt className="label">Quotation</dt><dd>PKR {Number(res.quote_amount).toLocaleString()}{res.quote_note ? ` — ${res.quote_note}` : ''}</dd></div>}
          {res.est_delivery && <div><dt className="label">Estimated delivery</dt><dd>{res.est_delivery}</dd></div>}<div><dt className="label">Payment</dt><dd>{res.payment_status}</dd></div>
          <div><dt className="label">Items</dt><dd>{res.items.map((i: any) => `${i.service_title} × ${i.quantity}`).join(', ')}</dd></div>{res.customer_note && <div><dt className="label">Message from the studio</dt><dd>{res.customer_note}</dd></div>}</dl>
        <div className="row-btns"><Link className="btn sm" to={`/order?service=${[...new Set(res.items.map((i: any) => i.service_slug))].join(',')}&details=${encodeURIComponent(`Repeat of ${res.ref}`)}`}>Order this again <Arrow /></Link></div>
      </div>}</div>
    </div></section></>;
}

export function ContactPage() {
  const { head } = usePage('contact'); const { boot, wa } = useStore(); const s = boot?.settings || {}; const c = s.contact || {};
  const [f, setF] = useState({ name: '', phone: '', email: '', topic: '', message: '', website: '' }); const [err, setErr] = useState<Record<string, string>>({}); const [ok, setOk] = useState<any>(null); const [busy, setBusy] = useState(false); const [fe, setFe] = useState('');
  const ts = useTurnstile(s.forms?.turnstile_site_key); const waUrl = wa(s.whatsapp?.greeting);
  const send = async (e: React.FormEvent) => { e.preventDefault(); setFe(''); setBusy(true);
    try { setOk(await api('/api/public/orders', { method: 'POST', body: { kind: 'contact', contact: f, message: (f.topic ? `[${f.topic}] ` : '') + f.message, items: [], website: f.website, turnstile: ts.token } })); }
    catch (x: any) { setErr(x.fields || {}); setFe(x.message); } finally { setBusy(false); } };
  const rows = s.hours?.rows || [];
  const tel = c.phone ? `tel:${String(c.phone).replace(/\s/g, '')}` : '';
  return <><PageHead head={head} crumbs={[['Contact']]} />
    <section className="wrap ctx">
      <div className="ctx-cards">
        {waUrl && <a className="ctx-c ctx-wa glass rim" href={waUrl} target="_blank" rel="noopener noreferrer"><WaIcon /><span className="label">WhatsApp</span><b>Chat with the studio</b><span className="mut">{s.whatsapp?.number ? `+${s.whatsapp.number}` : ''}</span></a>}
        {c.phone && <a className="ctx-c glass rim" href={tel}><span className="ctx-i">☎</span><span className="label">Phone</span><b>{c.phone}</b><span className="mut">Tap to call</span></a>}
        {c.email && <a className="ctx-c glass rim" href={`mailto:${c.email}`}><span className="ctx-i">✉</span><span className="label">Email</span><b className="ctx-em">{c.email}</b><span className="mut">We reply within a day</span></a>}
        <a className="ctx-c glass rim" href={c.map_url || '#'} target="_blank" rel="noopener noreferrer"><span className="ctx-i">⌖</span><span className="label">Studio</span><b>{c.address || `${s.business?.city || 'Lahore'}, Pakistan`}</b><span className="mut">{c.map_url ? 'Get directions ↗' : ''}</span></a>
        {s.hours?.verified && rows.length > 0 && <div className="ctx-c glass rim"><span className="ctx-i">◷</span><span className="label">Hours</span>{rows.map((r: any) => <span key={r.days}>{r.days}{r.time ? ` · ${r.time}` : ''}</span>)}</div>}
      </div>
      {c.map_embed && /^https:\/\/www\.google\.com\/maps\/embed\?/.test(c.map_embed) && <div className="map ctx-map glass"><iframe src={c.map_embed} title="Map to JR Scan Process" loading="lazy" referrerPolicy="no-referrer-when-downgrade" /></div>}
      <div className="ctx-form glass rim">
        <div className="ctx-fh"><p className="eyebrow">Message</p><h2 className="t-2">Send a question.</h2><p className="mut">For a job with files, use the <Link to="/order">order form</Link> — it opens WhatsApp for you.</p></div>
        {ok ? <div className="ok-card"><p className="label">Received · {ok.ref}</p><h3 className="t-3">Thank you. The studio will reply soon.</h3></div> :
        <form className="fgrid" onSubmit={send} noValidate>
          {([['name', 'Name *', 'text', 'name'], ['phone', 'Phone / WhatsApp *', 'tel', 'tel'], ['email', 'Email', 'email', 'email']] as const).map(([k, l, t, ac]) => <label key={k} className="field"><span>{l}</span><input className="input" type={t} autoComplete={ac} value={(f as any)[k]} onChange={e => setF({ ...f, [k]: e.target.value })} aria-invalid={!!err[k]} />{err[k] && <span className="err">{err[k]}</span>}</label>)}
          <label className="field"><span>Topic</span><select className="select" value={f.topic} onChange={e => setF({ ...f, topic: e.target.value })}><option value="">General question</option>{(boot?.services || []).map(x => <option key={x.slug}>{x.title}</option>)}</select></label>
          <label className="field wide"><span>Message *</span><textarea className="textarea" rows={4} value={f.message} onChange={e => setF({ ...f, message: e.target.value })} aria-invalid={!!err.message} />{err.message && <span className="err">{err.message}</span>}</label>
          <label className="hp" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} /></label><div ref={ts.box} className="wide" />
          <div className="wide">{fe && <p className="err" role="alert">{fe}</p>}<Btn type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send message'} <Arrow /></Btn></div>
        </form>}
      </div>
    </section></>;
}
