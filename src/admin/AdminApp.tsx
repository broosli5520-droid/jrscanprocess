import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, setCsrf, upload, mediaUrl } from '../lib/api';
import { ENTITIES, ORDER_STATUSES, PAYMENT_STATUSES, SECTION_TYPES, type Field } from '../../shared/entities';
import { startTranslator, setLang, getLang, subscribe } from '../lib/i18n';
import { useSyncExternalStore } from 'react';
import { FieldInput, MediaPick, MediaList } from './fields';
import './admin.css';
import logoUrl from '../assets/logo.webp';

type U = { id: number; name: string; email: string; role: 'owner' | 'editor' | 'viewer' };
const fmt = (s?: string) => s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
function useToast() { const [t, setT] = useState(''); const show = (m: string) => { setT(m); setTimeout(() => setT(''), 2600); }; return { t, show }; }

export default function AdminApp() {
  const [st, setSt] = useState<{ setupNeeded: boolean; user: U | null } | null>(null);
  const load = useCallback(() => api('/api/auth/status').then(r => { setCsrf(r.csrf); setSt(r); }), []);
  useEffect(() => { load(); document.title = 'Dashboard — JR Scan Process'; }, [load]);
  useEffect(() => { // the dashboard always uses its own light colours, left-to-right, in English
    const h = document.documentElement; h.classList.add('is-admin'); startTranslator();
    return () => { h.classList.remove('is-admin'); };
  }, []);
  if (!st) return <div className="adm-c"><p>Loading…</p></div>;
  if (st.setupNeeded) return <Setup onDone={load} />;
  if (!st.user) return <Login onDone={load} />;
  return <Shell user={st.user} onLogout={async () => { await api('/api/auth/logout', { method: 'POST' }); setCsrf(null); load(); }} />;
}

function AuthBox({ title, children, sub }: { title: string; sub: string; children: React.ReactNode }) {
  return <div className="adm-auth"><div className="adm-ab"><img src={logoUrl} alt="JR Scan Process" width="56" height="56" /><h1>{title}</h1><p className="am">{sub}</p>{children}</div></div>;
}
function Login({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ email: '', password: '' }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  return <AuthBox title="Dashboard sign in" sub="JR Scan Process website management"><form className="af-col" onSubmit={async e => { e.preventDefault(); setBusy(true); setErr(''); try { await api('/api/auth/login', { method: 'POST', body: f }); onDone(); } catch (x: any) { setErr(x.message); } finally { setBusy(false); } }}>
    <label className="af"><span>Email</span><input className="ai" type="email" autoComplete="username" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} required /></label>
    <label className="af"><span>Password</span><input className="ai" type="password" autoComplete="current-password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} required /></label>
    {err && <p className="aerr" role="alert">{err}</p>}<button className="abtn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button><Link to="/" className="am">← Back to website</Link></form></AuthBox>;
}
function Setup({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ token: '', name: '', email: '', password: '' }); const [err, setErr] = useState('');
  return <AuthBox title="Create the owner account" sub="One-time setup. You need the SETUP_TOKEN from the deployment settings."><form className="af-col" onSubmit={async e => { e.preventDefault(); setErr(''); try { await api('/api/auth/setup', { method: 'POST', body: f }); onDone(); } catch (x: any) { setErr(x.message); } }}>
    {([['token', 'Setup token', 'password'], ['name', 'Your name', 'text'], ['email', 'Email', 'email'], ['password', 'Password (10+ characters, letters and numbers)', 'password']] as const).map(([k, l, t]) => <label key={k} className="af"><span>{l}</span><input className="ai" type={t} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} required autoComplete={k === 'password' ? 'new-password' : 'off'} /></label>)}
    {err && <p className="aerr" role="alert">{err}</p>}<button className="abtn">Create owner account</button></form></AuthBox>;
}

function Shell({ user, onLogout }: { user: U; onLogout: () => void }) {
  const [menu, setMenu] = useState(false); const [fresh, setFresh] = useState(0); const lang = useSyncExternalStore(subscribe, getLang);
  /* automation: check for new orders every minute; badge in menu + tab title + browser notification */
  useEffect(() => {
    let last = -1; let alive = true;
    const tick = () => api<any>('/api/admin/pulse').then(p => {
      if (!alive) return; setFresh(p.newCount); document.title = p.newCount ? `(${p.newCount}) JR Dashboard` : 'JR Dashboard';
      if (last >= 0 && p.lastId > last && 'Notification' in window && Notification.permission === 'granted') new Notification('New order on JR Scan Process', { body: 'Open the dashboard to review it.' });
      last = p.lastId;
    }).catch(() => {});
    tick(); const t = setInterval(tick, 60000); return () => { alive = false; clearInterval(t); };
  }, []);
  const links: [string, string, boolean?][] = [['/admin', 'Overview'], ['/admin/orders', 'Orders & quotes'], ['/admin/pages', 'Pages & sections'], ['/admin/c/services', 'Services'], ['/admin/c/service_categories', 'Service categories'],
    ['/admin/c/projects', 'Portfolio'], ['/admin/media', 'Media library'], ['/admin/c/faqs', 'FAQs'], ['/admin/c/testimonials', 'Testimonials'], ['/admin/settings', 'Site settings'], ['/admin/users', 'Users', user.role !== 'owner'], ['/admin/activity', 'Activity log'], ['/admin/backup', 'Backup & export', user.role !== 'owner']];
  return <div className="adm">
    <aside className={`adm-s ${menu ? 'open' : ''}`}><Link to="/admin" className="adm-brand"><img src={logoUrl} alt="" width="34" height="34" /><span>JR Dashboard</span></Link>
      <nav onClick={() => setMenu(false)}>{links.filter(l => !l[2]).map(([h, l]) => <NavLink key={h} to={h} end={h === '/admin'}>{l}{h === '/admin/orders' && fresh > 0 && <span className="nb">{fresh}</span>}</NavLink>)}</nav>
      {'Notification' in window && Notification.permission === 'default' && <button className="ab nbtn" onClick={() => Notification.requestPermission()}>🔔 New order alerts</button>}
      <button className="ab nbtn" data-no-tr onClick={() => setLang(lang === 'ur' ? 'en' : 'ur')}>{lang === 'ur' ? 'English' : 'اردو'}</button>
      <div className="adm-me"><b>{user.name}</b><span className="am">{user.email} · {user.role}</span><div className="adm-mb"><Link to="/" target="_blank">View site ↗</Link><button onClick={onLogout}>Sign out</button></div></div></aside>
    <div className="adm-m"><header className="adm-top"><button className="ab" onClick={() => setMenu(!menu)} aria-expanded={menu}>Menu</button><b>JR Scan Process</b></header>
      <Routes>
        <Route index element={<Overview />} /><Route path="orders" element={<Orders />} /><Route path="orders/:id" element={<OrderDetail user={user} />} />
        <Route path="c/:entity" element={<Collection user={user} />} /><Route path="c/:entity/:id" element={<Editor user={user} />} />
        <Route path="pages" element={<Pages />} /><Route path="pages/:key" element={<PageBuilder user={user} />} />
        <Route path="media" element={<Media user={user} />} /><Route path="settings" element={<Settings user={user} />} /><Route path="users" element={<Users me={user} />} />
        <Route path="activity" element={<Activity />} /><Route path="backup" element={<Backup />} /><Route path="*" element={<div className="adm-c"><h1>Not found</h1></div>} />
      </Routes></div>
  </div>;
}
const Page = ({ title, actions, children, sub }: { title: string; actions?: React.ReactNode; children: React.ReactNode; sub?: React.ReactNode }) => <div className="adm-c"><div className="adm-h"><div><h1>{title}</h1>{sub && <p className="am">{sub}</p>}</div><div className="adm-ha">{actions}</div></div>{children}</div>;

/* ---------------- overview ---------------- */
function Overview() {
  const [d, setD] = useState<any>(null); useEffect(() => { api('/api/admin/overview').then(setD); }, []);
  if (!d) return <Page title="Overview"><p>Loading…</p></Page>;
  const max = Math.max(1, ...d.views.map((v: any) => v.v));
  return <Page title="Overview" sub="Everything at a glance.">
    <div className="kpis">{[['Total orders', d.orders.total], ['New inquiries', d.orders.newInq], ['Pending quotations', d.orders.pendingQuotes], ['Confirmed / in production', d.orders.confirmed], ['Completed', d.orders.completed], ['Published services', d.services], ['Portfolio projects', d.projects]].map(([l, v]) => <div key={l} className="kpi"><span>{l}</span><b>{v}</b></div>)}</div>
    <div className="g2">
      <section className="card"><h2>Before launch — confirm with the business</h2><ul className="chkl">{d.checklist.map((c: any) => <li key={c.label} className={c.done ? 'ok' : ''}><span>{c.done ? '✓' : '!'}</span><Link to={c.link}>{c.label}</Link></li>)}</ul>
        <p className="am">Unverified items stay marked in the dashboard until you confirm them.</p></section>
      <section className="card"><h2>Visitors — last 14 days</h2>{d.views.length ? <div className="bars">{Array.from({ length: 14 }, (_, k) => { const day = new Date(Date.now() - (13 - k) * 864e5).toISOString().slice(0, 10); const v = d.views.find((x: any) => x.day === day)?.v || 0;
          return <div key={day} title={`${day}: ${v} views`}><b>{v || ''}</b><i style={{ height: `${v / max * 100}%` }} /><span>{day.slice(8)}</span></div>; })}</div> : <p className="am">No page views recorded yet. Counts appear as visitors arrive (no cookies used).</p>}
        {d.top.length > 0 && <table className="at sm"><tbody>{d.top.map((t: any) => <tr key={t.path}><td className="mono">{t.path}</td><td className="r">{t.v}</td></tr>)}</tbody></table>}</section>
      <section className="card"><h2>Needs follow-up</h2>{d.follow?.length ? <table className="at sm"><tbody>{d.follow.map((o: any) => <tr key={o.id}><td><Link to={`/admin/orders/${o.id}`} className="mono">{o.ref}</Link></td><td>{o.name}<br /><small className="am">{o.reason}</small></td><td><a className="abtn wa sm" target="_blank" rel="noreferrer" href={`https://wa.me/${String(o.phone).replace(/\D/g, '').replace(/^0/, '92')}?text=${encodeURIComponent(`Assalam o Alaikum ${o.name}, this is JR Scan Process about your order ${o.ref}. Just checking in — is there anything you need from us?`)}`}>Follow up</a></td></tr>)}</tbody></table> : <p className="am">All caught up — nothing waiting on you.</p>}</section>
      <section className="card"><h2>Latest orders</h2>{d.latest.length ? <table className="at sm"><tbody>{d.latest.map((o: any) => <tr key={o.id}><td><Link to={`/admin/orders/${o.id}`} className="mono">{o.ref}</Link></td><td>{o.name}</td><td><St s={o.status} /></td></tr>)}</tbody></table> : <p className="am">No orders yet.</p>}</section>
      <section className="card"><h2>Recent activity</h2><ul className="act">{d.recent.map((a: any, i: number) => <li key={i}><b>{a.name || 'System'}</b> {a.action} {a.entity} {a.detail && <span className="am">— {a.detail}</span>}<span className="am">{fmt(a.created_at)}</span></li>)}</ul></section>
    </div>
  </Page>;
}
const St = ({ s }: { s: string }) => <span className={`st st-${ORDER_STATUSES.indexOf(s as any)}`}>{s}</span>;

/* ---------------- orders ---------------- */
function Orders() {
  const [sp, setSp] = useSearchParams(); const [d, setD] = useState<any>(null);
  const q = sp.get('q') || '', status = sp.get('status') || '', kind = sp.get('kind') || '', page = +(sp.get('page') || 1);
  useEffect(() => { api(`/api/admin/orders?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}&kind=${kind}&page=${page}`).then(setD); }, [q, status, kind, page]);
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); };
  const [xl, setXl] = useState(false); const { t, show } = useToast();
  const toExcel = async () => {
    setXl(true);
    try {
      const [{ default: writeXlsxFile }, rows] = await Promise.all([import('write-excel-file/browser'), api<any[]>(`/api/admin/orders.rows?status=${encodeURIComponent(status)}`)]);
      const T = (h: string, k: string, width = 16, type: any = String, format?: string) => ({ width, header: { value: h, fontWeight: 'bold', backgroundColor: '#F7963A' },
        cell: (r: any) => { const v = r[k]; if (v == null || v === '') return { value: null };
          return type === Number ? { value: Number(v), type: Number, format } : type === Date ? { value: new Date(String(v).replace(' ', 'T') + (String(v).length > 10 ? 'Z' : '')), type: Date, format: format || 'dd/mm/yyyy' } : { value: String(v), type: String }; } });
      const columns = [T('Reference', 'ref', 18), T('Type', 'kind', 10), T('Status', 'status', 16), T('Received', 'created_at', 18, Date, 'dd/mm/yyyy hh:mm'),
        T('Customer', 'name', 22), T('Company', 'company', 20), T('Phone', 'phone', 16), T('Email', 'email', 24), T('City', 'city', 12), T('Services', 'items', 40),
        T('Quotation (PKR)', 'quote_amount', 15, Number, '#,##0'), T('Payment', 'payment_status', 12), T('Est. delivery', 'est_delivery', 14), T('Needed by', 'required_date', 14), T('Files', 'files', 7, Number), T('Message', 'message', 50)];
      await (writeXlsxFile as any)(rows, { columns, sheet: 'Orders', stickyRowsCount: 1 }).toFile(`JR-orders-${status ? status.replace(/\s+/g, '-') + '-' : ''}${new Date().toISOString().slice(0, 10)}.xlsx`);
      show(`${rows.length} orders exported to Excel`);
    } catch (e: any) { show(e.message || 'Export failed'); } finally { setXl(false); }
  };
  return <Page title="Orders & quotations" actions={<><button className="abtn" onClick={toExcel} disabled={xl}>{xl ? 'Preparing…' : `⬇ Export to Excel${status ? ` (${status})` : ''}`}</button><a className="abtn sec" href="/api/admin/orders.csv">CSV</a></>}>
    <div className="fbar"><input className="ai" placeholder="Search reference, name, phone, company" defaultValue={q} onKeyDown={e => e.key === 'Enter' && set('q', (e.target as HTMLInputElement).value)} />
      <select className="ai" value={status} onChange={e => set('status', e.target.value)}><option value="">All statuses</option>{ORDER_STATUSES.map(s => <option key={s}>{s}</option>)}</select>
      <select className="ai" value={kind} onChange={e => set('kind', e.target.value)}><option value="">All types</option><option value="quote">Quotation</option><option value="order">Order</option><option value="contact">Contact message</option></select></div>
    {!d ? <p>Loading…</p> : !d.rows.length ? <p className="am">No orders match.</p> : <>
      <div className="tw"><table className="at"><thead><tr><th>Reference</th><th>Type</th><th>Customer</th><th>Services</th><th>Needed by</th><th>Status</th><th>Received</th></tr></thead>
        <tbody>{d.rows.map((o: any) => <tr key={o.id}><td><Link className="mono" to={`/admin/orders/${o.id}`}>{o.ref}</Link></td><td>{o.kind}</td><td>{o.name}<br /><span className="am">{o.company || o.phone}</span></td><td>{o.services || '—'}</td><td>{o.required_date || '—'}</td><td><St s={o.status} /></td><td className="am">{fmt(o.created_at)}</td></tr>)}</tbody></table></div>
      <div className="pg">{page > 1 && <button className="ab" onClick={() => set('page', String(page - 1))}>← Previous</button>}<span className="am">{d.total} total · page {page}</span>{page * d.per < d.total && <button className="ab" onClick={() => set('page', String(page + 1))}>Next →</button>}</div></>}
  {t && <div className="atoast">{t}</div>}</Page>;
}
function OrderDetail({ user }: { user: U }) {
  const { id } = useParams(); const [o, setO] = useState<any>(null); const [note, setNote] = useState(''); const [ed, setEd] = useState<any>({}); const { t, show } = useToast(); const [err, setErr] = useState('');
  const load = () => api(`/api/admin/orders/${id}`).then(r => { setO(r); setEd({ status: r.status, payment_status: r.payment_status, quote_amount: r.quote_amount ?? '', quote_note: r.quote_note, est_delivery: r.est_delivery || '', customer_note: r.customer_note }); });
  useEffect(() => { load(); }, [id]); // eslint-disable-line
  if (!o) return <Page title="Order"><p>Loading…</p></Page>;
  const ro = user.role === 'viewer';
  const save = async () => { setErr(''); try { const changed = ed.status !== o.status; await api(`/api/admin/orders/${id}`, { method: 'PATCH', body: ed }); show(changed ? 'Saved — use “WhatsApp customer” to send the status update' : 'Saved'); load(); } catch (e: any) { setErr(e.message); } };
  const phone = String(o.phone).replace(/\D/g, '').replace(/^0/, '92');
  const tpl = (o.settings_templates || {})[ed.status] as string | undefined;
  const fill = (x: string) => x.replace(/\{name\}/g, o.name).replace(/\{ref\}/g, o.ref).replace(/\{business\}/g, 'JR Scan Process').replace(/\{amount\}/g, ed.quote_amount ? Number(ed.quote_amount).toLocaleString() : '—').replace(/\{quote_note\}/g, ed.quote_note || '').replace(/\{date\}/g, ed.est_delivery || 'to be confirmed').replace(/\s+—/g, ' —');
  const waText = tpl ? fill(tpl) : `Assalam o Alaikum ${o.name}, regarding your ${o.kind === 'order' ? 'order' : 'quotation request'} ${o.ref} with JR Scan Process: ${ed.status}${ed.quote_amount ? `. Quotation: PKR ${Number(ed.quote_amount).toLocaleString()}` : ''}${ed.est_delivery ? `. Estimated delivery: ${ed.est_delivery}` : ''}.`;
  return <Page title={o.ref} sub={`${o.kind} · received ${fmt(o.created_at)}`} actions={<><a className="abtn wa" href={`https://wa.me/${phone}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noreferrer">WhatsApp customer</a><Link className="abtn sec" to="/admin/orders">← All orders</Link></>}>
    <div className="g2">
      <section className="card"><h2>Customer</h2><dl className="dl">{[['Name', o.name], ['Phone', o.phone], ['Email', o.email], ['Company', o.company], ['City', o.city], ['Required by', o.required_date]].filter(r => r[1]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {o.message && <><h3>Requirements</h3><p className="pre">{o.message}</p></>}</section>
      <section className="card"><h2>Status & quotation</h2>
        <div className="fg2"><label className="af"><span>Status</span><select className="ai" disabled={ro} value={ed.status} onChange={e => setEd({ ...ed, status: e.target.value })}>{ORDER_STATUSES.map(s => <option key={s}>{s}</option>)}</select></label>
          <label className="af"><span>Payment (recorded manually)</span><select className="ai" disabled={ro} value={ed.payment_status} onChange={e => setEd({ ...ed, payment_status: e.target.value })}>{PAYMENT_STATUSES.map(s => <option key={s}>{s}</option>)}</select></label>
          <label className="af"><span>Quotation amount (PKR)</span><input className="ai" disabled={ro} type="number" value={ed.quote_amount} onChange={e => setEd({ ...ed, quote_amount: e.target.value })} /></label>
          <label className="af"><span>Estimated delivery</span><input className="ai" disabled={ro} type="date" value={ed.est_delivery} onChange={e => setEd({ ...ed, est_delivery: e.target.value })} /></label>
          <label className="af wide"><span>Quotation note (shown to customer with the price)</span><textarea className="ai" disabled={ro} rows={2} value={ed.quote_note} onChange={e => setEd({ ...ed, quote_note: e.target.value })} /></label>
          <label className="af wide"><span>Message on tracking page</span><textarea className="ai" disabled={ro} rows={2} value={ed.customer_note} onChange={e => setEd({ ...ed, customer_note: e.target.value })} /></label></div>
        {err && <p className="aerr">{err}</p>}{!ro && <button className="abtn" onClick={save}>Save changes</button>}
        <h3>History</h3><ul className="act">{o.events.map((e: any, i: number) => <li key={i}><St s={e.status} /><span className="am">{fmt(e.created_at)}</span></li>)}</ul></section>
      <section className="card wide"><h2>Items</h2><div className="tw"><table className="at"><thead><tr><th>Service</th><th>Qty</th><th>Size (mm)</th><th>Material</th><th>Finish</th><th>Specifications</th><th>Notes</th></tr></thead>
        <tbody>{o.items.map((it: any) => <tr key={it.id}><td>{it.service_title}</td><td>{it.quantity}</td><td>{it.width_mm && it.height_mm ? `${it.width_mm} × ${it.height_mm}` : '—'}</td><td>{it.material || '—'}</td><td>{it.finish || '—'}</td><td>{Object.entries(it.specs).map(([k, v]) => <div key={k}><span className="am">{k}:</span> {String(v)}</div>)}</td><td>{it.notes}</td></tr>)}</tbody></table></div></section>
      <section className="card"><h2>Attachments</h2>{o.files.length ? <ul className="files">{o.files.map((f: any) => <li key={f.id}><a href={f.url}>{f.filename}</a><span className="am">{(f.size / 1048576).toFixed(2)} MB</span></li>)}</ul> : <p className="am">No files attached.</p>}
        <p className="am">Download links expire after 15 minutes and require you to be signed in. Files are never public.</p></section>
      <section className="card"><h2>Internal notes</h2>{!ro && <div className="af-col"><textarea className="ai" rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="Visible only to the team" /><button className="abtn sec" onClick={async () => { if (!note.trim()) return; await api(`/api/admin/orders/${id}/notes`, { method: 'POST', body: { body: note } }); setNote(''); load(); }}>Add note</button></div>}
        <ul className="act">{o.notes.map((n: any) => <li key={n.id}><b>{n.name}</b><p className="pre">{n.body}</p><span className="am">{fmt(n.created_at)}</span></li>)}</ul></section>
    </div>{t && <div className="atoast">{t}</div>}
  </Page>;
}

/* ---------------- generic collections ---------------- */
function useRefs(fields: Field[]) {
  const [refs, setRefs] = useState<Record<string, any[]>>({});
  useEffect(() => { const need = Array.from(new Set(fields.filter(f => f.ref).map(f => f.ref!)));
    Promise.all(need.map(r => api(`/api/admin/c/${r}`).then(rows => [r, rows]))).then(p => setRefs(Object.fromEntries(p))); }, [fields]);
  return refs;
}
function Collection({ user }: { user: U }) {
  const { entity = '' } = useParams(); const e = ENTITIES[entity]; const nav = useNavigate();
  const [rows, setRows] = useState<any[] | null>(null); const [q, setQ] = useState(''); const { t, show } = useToast();
  const load = () => api(`/api/admin/c/${entity}`).then(setRows); useEffect(() => { setRows(null); load(); }, [entity]); // eslint-disable-line
  if (!e) return <Page title="Not found"><p /></Page>;
  const ro = user.role === 'viewer';
  const move = async (i: number, d: number) => { if (!rows) return; const r = [...rows]; [r[i], r[i + d]] = [r[i + d], r[i]]; setRows(r); await api(`/api/admin/c/${entity}/reorder`, { method: 'POST', body: { ids: r.map(x => x.id) } }); show('Order saved'); };
  const flag = e.fields.find(f => f.key === 'published') ? 'published' : e.fields.find(f => f.key === 'status') ? 'status' : null;
  const toggle = async (r: any) => { const v = flag === 'status' ? (r.status === 'published' ? 'draft' : 'published') : (r.published ? 0 : 1); await api(`/api/admin/c/${entity}/${r.id}`, { method: 'PUT', body: { [flag!]: v } }); load(); };
  const list = (rows || []).filter(r => !q || String(r[e.title]).toLowerCase().includes(q.toLowerCase()));
  return <Page title={e.label} actions={!ro && <button className="abtn" onClick={() => nav(`/admin/c/${entity}/new`)}>+ New {e.singular.toLowerCase()}</button>}>
    <div className="fbar"><input className="ai" placeholder={`Search ${e.label.toLowerCase()}`} value={q} onChange={x => setQ(x.target.value)} /></div>
    {!rows ? <p>Loading…</p> : !list.length ? <p className="am">Nothing here yet.</p> : <div className="tw"><table className="at"><thead><tr><th>{e.fields[0].label}</th>{'verified' in (rows[0] || {}) && <th>Verified</th>}{'demo' in (rows[0] || {}) && <th>Content</th>}{flag && <th>Visibility</th>}<th className="r">Actions</th></tr></thead>
      <tbody>{list.map((r, i) => <tr key={r.id}><td><Link to={`/admin/c/${entity}/${r.id}`}><b>{r[e.title]}</b></Link>{r.slug && <div className="am mono">/{entity === 'projects' ? 'portfolio' : entity}/{r.slug}</div>}</td>
        {'verified' in r && <td>{r.verified ? <span className="st st-7">Confirmed</span> : <span className="st warn">Unverified</span>}</td>}
        {'demo' in r && <td>{r.demo ? <span className="st warn">Demonstration</span> : <span className="st st-7">Real project</span>}</td>}
        {flag && <td><button className="ab" disabled={ro} onClick={() => toggle(r)}>{(flag === 'status' ? r.status === 'published' : r.published) ? 'Published' : 'Hidden'}</button></td>}
        <td className="r nowrap">{!ro && !q && <><button className="ab" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button><button className="ab" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label="Move down">↓</button></>}
          {!ro && <button className="ab" onClick={async () => { const n = await api(`/api/admin/c/${entity}/${r.id}/duplicate`, { method: 'POST' }); nav(`/admin/c/${entity}/${n.id}`); }}>Duplicate</button>}
          {!ro && <button className="ab x" onClick={async () => { if (!window.confirm(`Delete “${r[e.title]}”? This cannot be undone.`)) return; await api(`/api/admin/c/${entity}/${r.id}`, { method: 'DELETE' }); load(); }}>Delete</button>}</td></tr>)}</tbody></table></div>}
    {t && <div className="atoast">{t}</div>}
  </Page>;
}
function Editor({ user }: { user: U }) {
  const { entity = '', id = 'new' } = useParams(); const e = ENTITIES[entity]; const nav = useNavigate();
  const [v, setV] = useState<any>(null); const [err, setErr] = useState(''); const [fe, setFe] = useState<Record<string, string>>({}); const { t, show } = useToast(); const refs = useRefs(e?.fields || []);
  useEffect(() => { if (!e) return; if (id === 'new') setV(Object.fromEntries(e.fields.map(f => [f.key, f.type === 'bool' ? (['published'].includes(f.key) ? 1 : 0) : f.type === 'select' && f.options ? f.options[0] : ['list', 'pairs', 'qa', 'formfields', 'medialist', 'slugs'].includes(f.type) ? [] : '']))); else api(`/api/admin/c/${entity}/${id}`).then(setV); }, [entity, id]); // eslint-disable-line
  if (!e) return null; if (!v) return <Page title={e.singular}><p>Loading…</p></Page>;
  const ro = user.role === 'viewer';
  const save = async () => { setErr(''); setFe({}); try { const r = await api(`/api/admin/c/${entity}${id === 'new' ? '' : '/' + id}`, { method: id === 'new' ? 'POST' : 'PUT', body: v }); show('Saved'); if (id === 'new') nav(`/admin/c/${entity}/${r.id}`, { replace: true }); else setV(r); } catch (x: any) { setErr(x.message); setFe(x.fields || {}); } };
  const pub = v.slug ? (entity === 'projects' ? `/portfolio/${v.slug}` : entity === 'services' ? `/services/${v.slug}` : entity === 'resources' ? `/resources/${v.slug}` : null) : null;
  return <Page title={id === 'new' ? `New ${e.singular.toLowerCase()}` : v[e.title] || e.singular} actions={<>{pub && id !== 'new' && <a className="abtn sec" href={pub} target="_blank" rel="noreferrer">View on site ↗</a>}<Link className="abtn sec" to={`/admin/c/${entity}`}>← {e.label}</Link></>}>
    <fieldset className="card form" disabled={ro}>{e.fields.map(f => <div key={f.key} className={fe[f.key] ? 'has-err' : ''}><FieldInput f={f} refs={refs} value={v[f.key]} onChange={x => setV((o: any) => ({ ...o, [f.key]: x, ...(f.key === e.slugFrom && id === 'new' && !o.slugTouched ? { slug: String(x).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-') } : {}) }))} />{fe[f.key] && <p className="aerr">{fe[f.key]}</p>}</div>)}</fieldset>
    <div className="savebar">{err && <p className="aerr" role="alert">{err}</p>}{!ro && <button className="abtn" onClick={save}>Save</button>}</div>{t && <div className="atoast">{t}</div>}
  </Page>;
}

/* ---------------- pages + visual builder ---------------- */
function Pages() {
  const [rows, setRows] = useState<any[] | null>(null); useEffect(() => { api('/api/admin/pages').then(setRows); }, []);
  return <Page title="Pages & sections" sub="Edit page text, SEO and the order of homepage sections. Changes stay in draft until you publish.">
    {!rows ? <p>Loading…</p> : <div className="tw"><table className="at"><thead><tr><th>Page</th><th>SEO title</th><th>Draft</th><th>Updated</th></tr></thead><tbody>{rows.map(r => <tr key={r.key}><td><Link to={`/admin/pages/${r.key}`}><b>{r.title}</b></Link><div className="am mono">/{r.key === 'home' ? '' : r.key}</div></td><td>{r.seo_title}</td><td>{r.has_draft ? <span className="st warn">Unpublished changes</span> : '—'}</td><td className="am">{fmt(r.updated_at)}</td></tr>)}</tbody></table></div>}
  </Page>;
}
function PageBuilder({ user }: { user: U }) {
  const { key = '' } = useParams(); const [p, setP] = useState<any>(null); const [content, setContent] = useState<any>(null); const [meta, setMeta] = useState({ title: '', seo_title: '', seo_description: '' });
  const [sel, setSel] = useState(0); const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop'); const [frame, setFrame] = useState(0); const [dirty, setDirty] = useState(false); const [err, setErr] = useState(''); const { t, show } = useToast(); const [dragI, setDragI] = useState<number | null>(null);
  const load = () => api(`/api/admin/pages/${key}`).then(r => { setP(r); setContent(r.draft || r.published); setMeta({ title: r.title, seo_title: r.seo_title, seo_description: r.seo_description }); setDirty(false); });
  useEffect(() => { load(); }, [key]); // eslint-disable-line
  const secs: any[] = content?.sections || [];
  const upd = (s: any[]) => { setContent({ sections: s }); setDirty(true); };
  const saveDraft = async () => { setErr(''); try { await api(`/api/admin/pages/${key}/draft`, { method: 'PUT', body: { content, ...meta } }); setDirty(false); setFrame(f => f + 1); show('Draft saved — preview updated'); } catch (e: any) { setErr(e.message); } };
  const publish = async () => { if (dirty) await saveDraft(); await api(`/api/admin/pages/${key}/publish`, { method: 'POST', body: { note: 'Published from page builder' } }); show('Published'); load(); setFrame(f => f + 1); };
  if (!p || !content) return <Page title="Page"><p>Loading…</p></Page>;
  const ro = user.role === 'viewer'; const s = secs[sel]; const def = s ? SECTION_TYPES.find(d => d.type === s.type) : undefined;
  const path = key === 'home' ? '/' : `/${key}`;
  const drop = (to: number) => { if (dragI === null || dragI === to) return; const a = [...secs]; const [m] = a.splice(dragI, 1); a.splice(to, 0, m); upd(a); setSel(to); setDragI(null); };
  return <Page title={`Page: ${p.title}`} sub={p.draft ? 'This page has unpublished draft changes.' : 'Live version shown. Edits create a draft.'} actions={<><a className="abtn sec" href={path} target="_blank" rel="noreferrer">View live ↗</a>{!ro && <><button className="abtn sec" onClick={saveDraft} disabled={!dirty}>Save draft</button><button className="abtn" onClick={publish}>Publish</button></>}</>}>
    {err && <p className="aerr">{err}</p>}
    <div className="pb">
      <div className="pb-l">
        <section className="card"><h2>Page details & SEO</h2><fieldset disabled={ro} className="af-col">
          <label className="af"><span>Page name</span><input className="ai" value={meta.title} onChange={e => { setMeta({ ...meta, title: e.target.value }); setDirty(true); }} /></label>
          <label className="af"><span>SEO title</span><input className="ai" maxLength={70} value={meta.seo_title} onChange={e => { setMeta({ ...meta, seo_title: e.target.value }); setDirty(true); }} /><small className="cnt">{meta.seo_title.length}/70</small></label>
          <label className="af"><span>SEO description</span><textarea className="ai" rows={2} maxLength={170} value={meta.seo_description} onChange={e => { setMeta({ ...meta, seo_description: e.target.value }); setDirty(true); }} /><small className="cnt">{meta.seo_description.length}/170</small></label></fieldset></section>
        <section className="card"><h2>Sections <span className="am">— drag to reorder</span></h2>
          <ol className="pb-list">{secs.map((x, i) => { const d = SECTION_TYPES.find(q => q.type === x.type); return <li key={x.id + i} draggable={!ro} onDragStart={() => setDragI(i)} onDragOver={e => e.preventDefault()} onDrop={() => drop(i)} className={`${i === sel ? 'on' : ''} ${x.enabled ? '' : 'off'}`}>
            <button className="pb-sel" onClick={() => setSel(i)}><span className="grip" aria-hidden="true">⋮⋮</span><b>{x.id === 'head' ? 'Page header' : d?.label}</b><span className="am">{x.data?.title?.slice?.(0, 38) || ''}</span></button>
            {!ro && <div className="pb-ac"><button className="ab" disabled={i === 0} onClick={() => { const a = [...secs]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; upd(a); setSel(i - 1); }} aria-label="Move up">↑</button><button className="ab" disabled={i === secs.length - 1} onClick={() => { const a = [...secs]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; upd(a); setSel(i + 1); }} aria-label="Move down">↓</button>
              <button className="ab" onClick={() => upd(secs.map((y, j) => j === i ? { ...y, enabled: !y.enabled } : y))}>{x.enabled ? 'On' : 'Off'}</button>{x.id !== 'head' && <button className="ab x" onClick={() => { if (window.confirm('Remove this section?')) { upd(secs.filter((_, j) => j !== i)); setSel(0); } }} aria-label="Remove section">×</button>}</div>}</li>; })}</ol>
          {!ro && <div className="pb-add"><select className="ai" id="addsec" defaultValue=""><option value="" disabled>Add a section…</option>{SECTION_TYPES.filter(d => d.type !== 'hero3d' || key === 'home').map(d => <option key={d.type} value={d.type}>{d.label}</option>)}</select>
            <button className="ab" onClick={() => { const el = document.getElementById('addsec') as HTMLSelectElement; if (!el.value) return; upd([...secs, { id: `${el.value}-${Date.now().toString(36)}`, type: el.value, enabled: true, theme: 'light', anim: 'rise', data: {} }]); setSel(secs.length); el.value = ''; }}>Add</button></div>}</section>
        {s && def && <section className="card"><h2>Edit: {s.id === 'head' ? 'Page header' : def.label}</h2><fieldset disabled={ro} className="form one">
          
          {def.fields.map((f: Field) => <FieldInput key={f.key} f={f} value={s.data?.[f.key]} onChange={v => upd(secs.map((y, j) => j === sel ? { ...y, data: { ...y.data, [f.key]: v } } : y))} />)}</fieldset></section>}
        <section className="card"><h2>Revision history</h2>{p.revisions.length ? <ul className="act">{p.revisions.map((r: any) => <li key={r.id}><span>{fmt(r.created_at)} · {r.name || '—'}</span><span className="am">{r.note}</span>{!ro && <button className="ab" onClick={async () => { await api(`/api/admin/pages/${key}/restore/${r.id}`, { method: 'POST' }); show('Revision loaded into draft'); load(); setFrame(f => f + 1); }}>Restore to draft</button>}</li>)}</ul> : <p className="am">Each publish saves the previous version here.</p>}
          {p.draft && !ro && <button className="ab x" onClick={async () => { await api(`/api/admin/pages/${key}/draft`, { method: 'DELETE' }); load(); setFrame(f => f + 1); }}>Discard draft</button>}</section>
      </div>
      <div className="pb-r"><div className="pb-tb"><div className="seg"><button className={device === 'desktop' ? 'on' : ''} onClick={() => setDevice('desktop')}>Desktop</button><button className={device === 'mobile' ? 'on' : ''} onClick={() => setDevice('mobile')}>Mobile</button></div><span className="am">{dirty ? 'Save draft to refresh preview' : 'Preview shows the draft'}</span></div>
        <div className={`pb-fr ${device}`}><iframe key={frame + device} src={`${path}?preview=1`} title="Page preview" /></div></div>
    </div>{t && <div className="atoast">{t}</div>}
  </Page>;
}

/* ---------------- media ---------------- */
function Media({ user }: { user: U }) {
  const [d, setD] = useState<any>(null); const [q, setQ] = useState(''); const [folder, setFolder] = useState(''); const [sel, setSel] = useState<any>(null); const [busy, setBusy] = useState(0); const [err, setErr] = useState(''); const [usage, setUsage] = useState<string[]>([]); const { t, show } = useToast();
  const load = () => api(`/api/admin/media?q=${encodeURIComponent(q)}&folder=${folder}`).then(setD); useEffect(() => { load(); }, [q, folder]); // eslint-disable-line
  useEffect(() => { if (sel) api(`/api/admin/media/${sel.id}/usage`).then(setUsage); }, [sel?.id]); // eslint-disable-line
  const ro = user.role === 'viewer';
  const up = async (files: FileList | null) => { if (!files) return; setErr(''); for (const f of Array.from(files)) { setBusy(b => b + 1); const fd = new FormData(); fd.append('file', f); fd.append('folder', folder || 'general'); try { await upload('/api/admin/media', fd); } catch (e: any) { setErr(`${f.name}: ${e.message}`); } setBusy(b => b - 1); } load(); };
  return <Page title="Media library" sub="Images, videos and documents used across the site." actions={!ro && <label className="abtn">{busy ? `Uploading ${busy}…` : 'Upload files'}<input type="file" multiple className="sr" accept="image/*,video/mp4,video/webm,application/pdf" onChange={e => { up(e.target.files); e.target.value = ''; }} /></label>}>
    <div className="fbar"><input className="ai" placeholder="Search filename or alt text" value={q} onChange={e => setQ(e.target.value)} /><select className="ai" value={folder} onChange={e => setFolder(e.target.value)}><option value="">All folders</option>{d?.folders.map((f: any) => <option key={f.folder} value={f.folder}>{f.folder} ({f.n})</option>)}</select></div>
    {err && <p className="aerr">{err}</p>}
    <div className="mlib">{d?.rows.map((m: any) => <button key={m.id} className={sel?.id === m.id ? 'on' : ''} onClick={() => setSel(m)}>{m.mime.startsWith('image/') ? <img src={mediaUrl(m.id)} alt={m.alt} loading="lazy" /> : <span className="fic">{m.mime.split('/')[1]}</span>}<span className="mn">{m.filename}</span>{m.demo ? <span className="dm">demo</span> : null}{!m.alt && m.mime.startsWith('image/') ? <span className="dm warn">no alt</span> : null}</button>)}</div>
    {sel && <div className="dlg" onClick={e => e.target === e.currentTarget && setSel(null)}><div className="dlg-b sm"><div className="dlg-h"><b>{sel.filename}</b><button className="ab" onClick={() => setSel(null)}>Close</button></div>
      {sel.mime.startsWith('image/') && <img src={mediaUrl(sel.id)} alt="" className="mprev" />}
      <p className="am">{sel.mime} · {sel.width ? `${sel.width}×${sel.height} · ` : ''}{sel.size ? `${(sel.size / 1048576).toFixed(2)} MB · ` : ''}<span className="mono">/media/{sel.id}</span>{sel.demo ? ' · demonstration asset' : ''}</p>
      <fieldset disabled={ro} className="af-col"><label className="af"><span>Alt text (describes the image for screen readers and Google)</span><input className="ai" value={sel.alt} onChange={e => setSel({ ...sel, alt: e.target.value })} /></label>
        <label className="af"><span>Folder</span><input className="ai" value={sel.folder} onChange={e => setSel({ ...sel, folder: e.target.value })} /><small>Use “gallery” to show an image on the Gallery page.</small></label>
        <p className="am"><b>Used in:</b> {usage.length ? usage.join(', ') : 'not used anywhere'}</p>
        <div className="row"><button className="abtn" onClick={async () => { await api(`/api/admin/media/${sel.id}`, { method: 'PUT', body: { alt: sel.alt, folder: sel.folder } }); show('Saved'); load(); }}>Save</button>
          <label className="abtn sec">Replace file<input type="file" className="sr" onChange={async e => { const f = e.target.files?.[0]; if (!f) return; const fd = new FormData(); fd.append('file', f); try { await upload(`/api/admin/media/${sel.id}/replace`, fd); show('Replaced'); load(); setSel(null); } catch (x: any) { setErr(x.message); } }} /></label>
          <button className="abtn danger" onClick={async () => { if (!window.confirm(usage.length ? `This file is used in: ${usage.join(', ')}. Delete anyway?` : 'Delete this file?')) return; await api(`/api/admin/media/${sel.id}${usage.length ? '?force=1' : ''}`, { method: 'DELETE' }); setSel(null); load(); }}>Delete</button></div></fieldset></div></div>}
    {t && <div className="atoast">{t}</div>}
  </Page>;
}

/* ---------------- settings ---------------- */
function Settings({ user }: { user: U }) {
  const [s, setS] = useState<any>(null); const [err, setErr] = useState(''); const { t, show } = useToast();
  useEffect(() => { api('/api/admin/settings').then(setS); }, []);
  if (!s) return <Page title="Site settings"><p>Loading…</p></Page>;
  const ro = user.role === 'viewer';
  const set = (sec: string, k: string, v: any) => setS({ ...s, [sec]: { ...(s[sec] || {}), [k]: v } });
  const save = async () => { setErr(''); try { await api('/api/admin/settings', { method: 'PUT', body: s }); show('Settings saved'); } catch (e: any) { setErr(e.message); } };
  const T = (sec: string, k: string, label: string, help?: string, type = 'text') => <label className="af"><span>{label}</span><input className="ai" type={type} value={s[sec]?.[k] ?? ''} onChange={e => set(sec, k, type === 'number' ? Number(e.target.value) : e.target.value)} />{help && <small>{help}</small>}</label>;
  const V = (sec: string) => <label className="tg vf"><input type="checkbox" checked={!!s[sec]?.verified} onChange={e => set(sec, 'verified', e.target.checked)} /><span>Confirmed by the business — OK to publish</span></label>;
  return <Page title="Site settings" actions={!ro && <button className="abtn" onClick={save}>Save settings</button>}>
    {err && <p className="aerr">{err}</p>}
    <fieldset disabled={ro} className="g2">
      <section className="card"><h2>Business</h2>{T('business', 'name', 'Business name')}{T('business', 'tagline', 'Tagline (shown under logo)')}{T('business', 'city', 'City')}</section>
      <section className="card"><h2>Contact details</h2>{T('contact', 'phone', 'Phone')}{T('contact', 'email', 'Email', '', 'email')}{T('contact', 'address', 'Street address')}{T('contact', 'map_url', 'Google Maps link (for “Get directions”)')}{T('contact', 'map_embed', 'Google Maps embed URL', 'From Google Maps → Share → Embed a map → copy only the src link (starts with https://www.google.com/maps/embed?).')}{V('contact')}</section>
      <section className="card"><h2>WhatsApp</h2>{T('whatsapp', 'number', 'WhatsApp number', 'Country code + number, digits only. Example: 923001234567')}<label className="af"><span>Default greeting</span><textarea className="ai" rows={2} value={s.whatsapp?.greeting || ''} onChange={e => set('whatsapp', 'greeting', e.target.value)} /></label>{V('whatsapp')}
        <p className="am">Messages open in the customer’s WhatsApp; they are sent only when the customer presses send. Automatic sending needs the WhatsApp Business API (see DEPLOYMENT.md).</p></section>
      <section className="card"><h2>Business hours</h2>{(s.hours?.rows || []).map((r: any, i: number) => <div key={i} className="row"><input className="ai" value={r.days} onChange={e => set('hours', 'rows', s.hours.rows.map((x: any, j: number) => j === i ? { ...x, days: e.target.value } : x))} /><input className="ai" placeholder="e.g. 10:00 am – 8:00 pm" value={r.time} onChange={e => set('hours', 'rows', s.hours.rows.map((x: any, j: number) => j === i ? { ...x, time: e.target.value } : x))} /><button className="ab x" onClick={() => set('hours', 'rows', s.hours.rows.filter((_: any, j: number) => j !== i))}>×</button></div>)}
        <button className="ab" onClick={() => set('hours', 'rows', [...(s.hours?.rows || []), { days: '', time: '' }])}>+ Add row</button>{V('hours')}</section>
      <section className="card wide"><h2>Google reviews</h2>
        <p className="am">Customers tap <b>Write a Google review</b> on the website and Google's review box opens straight away — no extra steps. Fill in <b>one</b> of these:</p>
        {T('reviews', 'write_url', 'Review link from Google', 'Google Business Profile → “Ask for reviews” / “Get more reviews” → copy the link (looks like https://g.page/r/…/review).', 'url')}
        {T('reviews', 'place_id', 'or Google Place ID', 'Starts with “ChIJ…”. Find it with Google’s “Place ID Finder”.')}
        {T('reviews', 'read_url', 'Link to read all reviews (optional)', 'Your Google Maps listing link.', 'url')}
        <div className="af"><span>Review screenshots</span><MediaList value={s.reviews?.screenshots || []} onChange={v => set('reviews', 'screenshots', v)} /><small>Take a screenshot of a Google review, upload it here. They show in the “Google reviews” section on the home page.</small></div>
      </section>
      <section className="card wide"><h2>Urdu translations</h2>
        <p className="am">The site has an اردو / EN button. Built-in text is already translated. Add or correct any line here: paste the exact English text on the left and its Urdu on the right.</p>
        {Object.entries(s.translations || {}).map(([en, ur], i) => <div key={i} className="trow"><input className="ai" value={en} onChange={e => { const t = { ...(s.translations || {}) }; const val = t[en]; delete t[en]; t[e.target.value] = val; setS({ ...s, translations: t }); }} placeholder="English text" /><input className="ai" dir="rtl" value={String(ur)} onChange={e => setS({ ...s, translations: { ...(s.translations || {}), [en]: e.target.value } })} placeholder="اردو" /><button className="abtn sec sm" onClick={() => { const t = { ...(s.translations || {}) }; delete t[en]; setS({ ...s, translations: t }); }} aria-label="Remove">×</button></div>)}
        <button className="abtn sec" onClick={() => setS({ ...s, translations: { ...(s.translations || {}), ['']: '' } })}>+ Add a translation</button>
      </section>
      <section className="card"><h2>Social media</h2>{['facebook', 'instagram', 'tiktok', 'youtube', 'linkedin', 'x'].map(k => T('social', k, ({ tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn', x: 'X (Twitter)' } as any)[k] || k[0].toUpperCase() + k.slice(1), 'Full URL starting with https://'))}</section>
      <section className="card"><h2>Brand colours</h2><div className="fg2">{Object.entries(s.brand?.colors || {}).map(([k, v]) => <label key={k} className="af"><span>{k}</span><div className="row"><input type="color" value={String(v)} onChange={e => set('brand', 'colors', { ...s.brand.colors, [k]: e.target.value.toUpperCase() })} /><input className="ai mono" value={String(v)} onChange={e => set('brand', 'colors', { ...s.brand.colors, [k]: e.target.value })} /></div></label>)}</div>
        <p className="am">Typeface: Instrument Sans with IBM Plex Mono for technical labels (self-hosted, open licence). Changing typefaces requires a code change to keep pages fast.</p>
        <div className="af"><span>Logo (optional override)</span><MediaPick value={s.brand?.logo || null} onChange={v => set('brand', 'logo', v)} /></div></section>
      <section className="card"><h2>Navigation</h2>{(s.nav?.main || []).map((n: any, i: number) => <div key={i} className="row"><input className="ai" value={n.label} onChange={e => set('nav', 'main', s.nav.main.map((x: any, j: number) => j === i ? { ...x, label: e.target.value } : x))} /><input className="ai mono" value={n.href} onChange={e => set('nav', 'main', s.nav.main.map((x: any, j: number) => j === i ? { ...x, href: e.target.value } : x))} />
        <button className="ab" disabled={i === 0} onClick={() => { const a = [...s.nav.main]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; set('nav', 'main', a); }}>↑</button><button className="ab x" onClick={() => set('nav', 'main', s.nav.main.filter((_: any, j: number) => j !== i))}>×</button></div>)}
        <button className="ab" onClick={() => set('nav', 'main', [...(s.nav?.main || []), { label: '', href: '/' }])}>+ Add link</button>
        <div className="fg2"><label className="af"><span>Header button text</span><input className="ai" value={s.nav?.cta?.label || ''} onChange={e => set('nav', 'cta', { ...s.nav.cta, label: e.target.value })} /></label><label className="af"><span>Header button link</span><input className="ai mono" value={s.nav?.cta?.href || ''} onChange={e => set('nav', 'cta', { ...s.nav.cta, href: e.target.value })} /></label></div></section>
      <section className="card"><h2>Footer & SEO</h2><label className="af"><span>Footer text</span><textarea className="ai" rows={2} value={s.footer?.text || ''} onChange={e => set('footer', 'text', e.target.value)} /></label><label className="af"><span>Default SEO description</span><textarea className="ai" rows={2} maxLength={170} value={s.seo?.description || ''} onChange={e => set('seo', 'description', e.target.value)} /></label></section>
      <section className="card wide"><h2>Automations</h2>
        <label className="tg"><input type="checkbox" checked={s.automation?.open_whatsapp_after_order !== false} onChange={e => set('automation', 'open_whatsapp_after_order', e.target.checked)} /><span>After a customer sends the order form, open WhatsApp with the order already typed</span></label>
        <label className="tg"><input type="checkbox" checked={s.automation?.notify_new_orders !== false} onChange={e => set('automation', 'notify_new_orders', e.target.checked)} /><span>Show a badge and browser alert in this dashboard for new orders</span></label>
        <label className="tg"><input type="checkbox" checked={s.automation?.review_on_open !== false} onChange={e => set('automation', 'review_on_open', e.target.checked)} /><span>Move a “New Inquiry” to “Under Review” when you open it</span></label>
        <p className="am">WhatsApp message for each order status. Use {'{name} {ref} {amount} {quote_note} {date} {business}'}. The “WhatsApp customer” button on an order fills this in for you.</p>
        {Object.entries(s.automation?.templates || {}).map(([k, v]) => <label key={k} className="af"><span>{k}</span><textarea className="ai" rows={2} value={String(v)} onChange={e => set('automation', 'templates', { ...s.automation.templates, [k]: e.target.value })} /></label>)}
      </section>
      <section className="card"><h2>Forms & security</h2>{T('forms', 'max_upload_mb', 'Maximum upload size shown to customers (MB)', 'The server limit is set with MAX_UPLOAD_MB.', 'number')}{T('forms', 'turnstile_site_key', 'Cloudflare Turnstile site key (optional)', 'Also set the TURNSTILE_SECRET secret. Leave empty to disable.')}</section>
    </fieldset>{t && <div className="atoast">{t}</div>}
  </Page>;
}

/* ---------------- users ---------------- */
function Users({ me }: { me: U }) {
  const [rows, setRows] = useState<any[]>([]); const [f, setF] = useState({ name: '', email: '', role: 'editor', password: '' }); const [err, setErr] = useState(''); const { t, show } = useToast(); const [pw, setPw] = useState({ current: '', password: '' });
  const load = () => api('/api/admin/users').then(setRows).catch(e => setErr(e.message)); useEffect(() => { load(); }, []);
  return <Page title="Users & roles" sub="Owner: everything. Editor: content and orders. Viewer: read-only.">
    {err && <p className="aerr">{err}</p>}
    <div className="tw"><table className="at"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last sign-in</th><th /></tr></thead><tbody>{rows.map(u => <tr key={u.id}><td>{u.name}</td><td>{u.email}</td>
      <td><select className="ai" value={u.role} disabled={u.id === me.id} onChange={async e => { await api(`/api/admin/users/${u.id}`, { method: 'PUT', body: { role: e.target.value } }); load(); }}><option>owner</option><option>editor</option><option>viewer</option></select></td>
      <td>{u.active ? 'Active' : 'Disabled'}</td><td className="am">{fmt(u.last_login)}</td>
      <td className="r nowrap">{u.id !== me.id && <button className="ab" onClick={async () => { await api(`/api/admin/users/${u.id}`, { method: 'PUT', body: { active: !u.active } }); load(); }}>{u.active ? 'Disable' : 'Enable'}</button>}
        <button className="ab" onClick={async () => { const p = window.prompt('New password (10+ characters, letters and numbers):'); if (!p) return; try { await api(`/api/admin/users/${u.id}`, { method: 'PUT', body: { password: p } }); show('Password changed'); } catch (e: any) { setErr(e.message); } }}>Reset password</button></td></tr>)}</tbody></table></div>
    <div className="g2"><section className="card"><h2>Add a user</h2><form className="af-col" onSubmit={async e => { e.preventDefault(); setErr(''); try { await api('/api/admin/users', { method: 'POST', body: f }); setF({ name: '', email: '', role: 'editor', password: '' }); load(); show('User added'); } catch (x: any) { setErr(x.message); } }}>
      <label className="af"><span>Name</span><input className="ai" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} required /></label><label className="af"><span>Email</span><input className="ai" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} required /></label>
      <label className="af"><span>Role</span><select className="ai" value={f.role} onChange={e => setF({ ...f, role: e.target.value })}><option>editor</option><option>viewer</option><option>owner</option></select></label>
      <label className="af"><span>Temporary password</span><input className="ai" type="password" autoComplete="new-password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} required /></label><button className="abtn">Add user</button></form></section>
      <section className="card"><h2>Change my password</h2><form className="af-col" onSubmit={async e => { e.preventDefault(); setErr(''); try { await api('/api/admin/me/password', { method: 'POST', body: pw }); setPw({ current: '', password: '' }); show('Password changed'); } catch (x: any) { setErr(x.message); } }}>
        <label className="af"><span>Current password</span><input className="ai" type="password" autoComplete="current-password" value={pw.current} onChange={e => setPw({ ...pw, current: e.target.value })} required /></label><label className="af"><span>New password</span><input className="ai" type="password" autoComplete="new-password" value={pw.password} onChange={e => setPw({ ...pw, password: e.target.value })} required /></label><button className="abtn sec">Change password</button></form></section></div>
    {t && <div className="atoast">{t}</div>}
  </Page>;
}
function Activity() {
  const [rows, setRows] = useState<any[]>([]); useEffect(() => { api('/api/admin/audit').then(setRows); }, []);
  return <Page title="Activity log" sub="Every sign-in and change, with who made it."><div className="tw"><table className="at"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Item</th><th>Detail</th><th>IP</th></tr></thead><tbody>{rows.map(r => <tr key={r.id}><td className="am nowrap">{fmt(r.created_at)}</td><td>{r.name || '—'}</td><td>{r.action}</td><td>{r.entity} {r.entity_id}</td><td>{r.detail}</td><td className="am mono">{r.ip}</td></tr>)}</tbody></table></div></Page>;
}
function Backup() {
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  return <Page title="Backup & export"><div className="g2">
    <section className="card"><h2>Download a backup</h2><p className="am">Content, settings, pages and media records as JSON. Uploaded files themselves live in R2 — see DEPLOYMENT.md for copying the bucket.</p><div className="row"><a className="abtn" href="/api/admin/backup">Download content backup</a><a className="abtn sec" href="/api/admin/backup?orders=1">Include orders</a></div><a className="ab" href="/api/admin/orders.csv">Orders as CSV (Excel)</a></section>
    <section className="card"><h2>Restore</h2><p className="am">Replaces all content and settings with the backup. Orders and users are not changed. A fresh backup is recommended first.</p>
      <label className="abtn danger">Choose backup file…<input type="file" accept="application/json" className="sr" onChange={async e => { const f = e.target.files?.[0]; if (!f) return; setErr(''); setOk(''); if (!window.confirm('Replace all website content with this backup?')) return; try { const r = await api('/api/admin/restore', { method: 'POST', body: JSON.parse(await f.text()) }); setOk(`Restored (${r.statements} records).`); } catch (x: any) { setErr(x.message || 'Restore failed'); } }} /></label>
      {err && <p className="aerr">{err}</p>}{ok && <p className="aok">{ok}</p>}</section></div></Page>;
}
