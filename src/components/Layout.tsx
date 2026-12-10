import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useStore } from '../lib/store';
import { WaIcon, Arrow } from './ui';
import { prefersReduced, startReveal } from '../lib/hooks';
import { api, mediaUrl } from '../lib/api';
import logoUrl from '../assets/logo.webp';
import { startTranslator, setExtra, getLang, setLang, subscribe } from '../lib/i18n';
import { useSyncExternalStore } from 'react';

function LangToggle() {
  const l = useSyncExternalStore(subscribe, getLang);
  return <button type="button" className="lang-t" data-no-tr onClick={() => setLang(l === 'en' ? 'ur' : 'en')} aria-label={l === 'en' ? 'اردو میں دیکھیں' : 'View in English'} title={l === 'en' ? 'اردو' : 'English'}>{l === 'en' ? 'اردو' : 'EN'}</button>;
}

/* simple brand-neutral icons for the social links set in the dashboard */
const SOCIAL: [string, string, string][] = [
  ['facebook', 'Facebook', 'M14 8h3V4h-3a4 4 0 0 0-4 4v2H8v4h2v6h4v-6h3l1-4h-4V8z'],
  ['instagram', 'Instagram', 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm5.5-1.5h.01'],
  ['tiktok', 'TikTok', 'M14 3v11.5a3.5 3.5 0 1 1-3-3.46M14 3c.5 2.5 2.2 4 5 4'],
  ['youtube', 'YouTube', 'M3 8.5C3 6.6 4.6 5 6.5 5h11C19.4 5 21 6.6 21 8.5v7c0 1.9-1.6 3.5-3.5 3.5h-11A3.5 3.5 0 0 1 3 15.5zM10 9l5 3-5 3z'],
  ['linkedin', 'LinkedIn', 'M4 9h4v11H4zM6 3.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM10 9h4v1.6c.6-1 1.8-1.8 3.5-1.8 2.5 0 3.5 1.6 3.5 4.4V20h-4v-6c0-1.3-.5-2-1.6-2-1.2 0-1.9.8-1.9 2.2V20h-3.5z'],
  ['x', 'X', 'M4 4l16 16M20 4 4 20'],
];

function ThemeToggle() {
  const [t, setT] = useState(() => document.documentElement.dataset.theme || 'dark');
  const flip = () => { const n = t === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = n; try { localStorage.setItem('jr_theme', n); } catch { /* private mode */ } setT(n); };
  return <button type="button" className="theme-t" onClick={flip} aria-label={t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={t === 'dark' ? 'Light mode' : 'Dark mode'}>
    {t === 'dark'
      ? <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor" /><g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" /></g></svg>
      : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1Z" fill="currentColor" /></svg>}
  </button>;
}

/* one tap straight to Google's "write a review" box */
export const reviewUrl = (s: any): string | null => { const r = s?.reviews || {}; if (r.place_id) return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(r.place_id)}`; return r.write_url && /^https:\/\//.test(r.write_url) ? r.write_url : null; };

const Ico = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;

export default function Layout({ children }: { children: ReactNode }) {
  const loc = useLocation(); const { boot, wa } = useStore();
  const [open, setOpen] = useState(false); const [scrolled, setScrolled] = useState(false); const lenis = useRef<any>(null);
  const s = boot?.settings || {}; const nav = s.nav?.main || []; const cta = s.nav?.cta || { label: 'Order now', href: '/order' };
  const logo = s.brand?.logo ? mediaUrl(s.brand.logo) : logoUrl;

  useEffect(() => startReveal(document.body), []);
  useEffect(() => { startTranslator(); }, []);
  useEffect(() => { setExtra(s.translations); }, [s.translations]);
  useEffect(() => { // gentle smooth scrolling on desktop
    if (prefersReduced() || matchMedia('(pointer: coarse)').matches) return; let raf = 0, l: any;
    import('lenis').then(({ default: Lenis }) => { l = new Lenis({ duration: 1 }); lenis.current = l; const f = (t: number) => { l.raf(t); raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); });
    return () => { cancelAnimationFrame(raf); l?.destroy(); };
  }, []);
  useEffect(() => { const f = () => setScrolled(scrollY > 12); f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f); }, []);
  useEffect(() => {
    setOpen(false);
    if (!loc.hash) { const top = () => { lenis.current?.scrollTo(0, { immediate: true, force: true }); scrollTo(0, 0); }; top(); setTimeout(top, 60); }
    api('/api/public/pv', { method: 'POST', body: { path: loc.pathname } }).catch(() => {});
  }, [loc.pathname]); // eslint-disable-line
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; if (open) lenis.current?.stop(); else lenis.current?.start(); }, [open]);

  const waUrl = wa(s.whatsapp?.greeting);
  return <>
    <div className="scroll-bar" aria-hidden="true" />
    <div className="bg" aria-hidden="true"><i /><i /><i /></div>
    <a className="skip" href="#main">Skip to content</a>
    <header className={`hd ${scrolled ? 'sc' : ''}`}>
      <div className="hd-bar glass rim">
        <Link to="/" className="brand" aria-label={`${s.business?.name || 'JR Scan Process'} — home`}><img src={logo} alt="" width="38" height="38" /><b>{s.business?.name || 'JR Scan Process'}</b></Link>
        <nav className="nav" aria-label="Main">{nav.map((n: any) => <NavLink key={n.href} to={n.href} end={n.href === '/'}>{n.label}</NavLink>)}</nav>
        <div className="hd-act">
          <LangToggle />
          <ThemeToggle />
          <Link to={cta.href} className="btn sm hd-cta">{cta.label}</Link>
        </div>
      </div>
    </header>
    {/* mobile & tablet: bottom tab bar with Order in the middle */}
    <nav className="tabbar glass rim" aria-label="Quick menu">
      <NavLink to="/" end><Ico d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /><span>Home</span></NavLink>
      <NavLink to="/services"><Ico d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /><span>Services</span></NavLink>
      <NavLink to={cta.href} className="tb-order" aria-label={cta.label}><i><Ico d="M12 5v14M5 12h14" /></i><span>Order</span></NavLink>
      <NavLink to="/portfolio"><Ico d="M3 6h18v13H3zM8 6V4h8v2M3 11h18" /><span>Work</span></NavLink>
      <button type="button" className={open ? 'on' : ''} aria-expanded={open} aria-controls="sheet" onClick={() => setOpen(!open)}><Ico d={open ? 'M6 6l12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'} /><span>{open ? 'Close' : 'More'}</span></button>
    </nav>
    {open && <div className="sheet-bg" onClick={() => setOpen(false)} aria-hidden="true" />}
    <div id="sheet" className={`sheet glass rim ${open ? 'open' : ''}`} hidden={!open}>
      {nav.filter((n: any) => !['/', '/services', '/portfolio'].includes(n.href)).map((n: any) => <NavLink key={n.href} to={n.href}>{n.label}</NavLink>)}
      <NavLink to="/faq">FAQ</NavLink>
      {waUrl && <a href={waUrl} target="_blank" rel="noopener noreferrer" className="btn wa"><WaIcon /> WhatsApp</a>}
    </div>
    <main id="main" tabIndex={-1} key={loc.pathname} className="page">{children}</main>
    <footer className="ft wrap">
      <div className="ft-card glass rim">
        <div className="ft-brand">
          <Link to="/" className="brand"><img src={logo} alt="" width="38" height="38" /><span>{s.business?.name || 'JR Scan Process'}</span></Link>
          <p className="mut">{s.footer?.text || 'Packaging design, prepress and printing plates — prepared so your job prints right the first time.'}</p>
          {SOCIAL.some(([k]) => s.social?.[k]) && <div className="ft-soc">{SOCIAL.filter(([k]) => s.social?.[k]).map(([k, label, d]) => <a key={k} href={s.social[k]} target="_blank" rel="noopener noreferrer me" aria-label={label} title={label}><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg></a>)}</div>}
          <div className="row-btns">{waUrl && <a href={waUrl} target="_blank" rel="noopener noreferrer" className="btn wa sm"><WaIcon /> WhatsApp us</a>}<Link to="/order" className="btn ghost sm">Order now</Link></div>
        </div>
        <div className="ft-col"><p className="ft-h">Services</p>{(boot?.services || []).slice(0, 5).map(x => <Link key={x.slug} to={`/services/${x.slug}`}>{x.title}</Link>)}</div>
        <div className="ft-col"><p className="ft-h">Visit & contact</p>
          {s.contact?.verified && s.contact?.address ? <span>{s.contact.address}</span> : <span>{s.business?.city || 'Lahore'}, Pakistan</span>}
          {s.contact?.verified && s.contact?.phone && <a href={`tel:${String(s.contact.phone).replace(/\s/g, '')}`}>{s.contact.phone}</a>}
          {s.contact?.verified && s.contact?.email && <a href={`mailto:${s.contact.email}`}>{s.contact.email}</a>}
          {s.hours?.verified && (s.hours?.rows || []).map((r: any, i: number) => <span key={i} className="mut">{r.days}: {r.time}</span>)}
          {s.contact?.map_url && <a href={s.contact.map_url} target="_blank" rel="noopener noreferrer">Get directions ↗</a>}
          {reviewUrl(s) && <a href={reviewUrl(s)!} target="_blank" rel="noopener noreferrer">★ Review us on Google</a>}
        </div>
      </div>
      <div className="ft-bot"><span>© {new Date().getFullYear()} {s.business?.name || 'JR Scan Process'}. All rights reserved.</span><span className="ft-r"><Link to="/faq">FAQ</Link><Link to="/privacy-policy">Privacy</Link><Link to="/terms">Terms</Link></span></div>
    </footer>
    {waUrl && <a className="fab" href={waUrl} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp"><WaIcon /></a>}
  </>;
}
