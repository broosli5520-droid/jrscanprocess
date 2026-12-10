import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useStore } from '../lib/store';
import { WaIcon, Arrow } from './ui';
import { prefersReduced, startReveal } from '../lib/hooks';
import { api, mediaUrl } from '../lib/api';
import logoUrl from '../assets/logo.webp';

function ThemeToggle() {
  const [t, setT] = useState(() => document.documentElement.dataset.theme || 'dark');
  const flip = () => { const n = t === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = n; try { localStorage.setItem('jr_theme', n); } catch { /* private mode */ } setT(n); };
  return <button type="button" className="theme-t" onClick={flip} aria-label={t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={t === 'dark' ? 'Light mode' : 'Dark mode'}>
    {t === 'dark'
      ? <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor" /><g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" /></g></svg>
      : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1Z" fill="currentColor" /></svg>}
  </button>;
}

export default function Layout({ children }: { children: ReactNode }) {
  const loc = useLocation(); const { boot, wa, basket } = useStore();
  const [open, setOpen] = useState(false); const [scrolled, setScrolled] = useState(false); const lenis = useRef<any>(null);
  const s = boot?.settings || {}; const nav = s.nav?.main || []; const cta = s.nav?.cta || { label: 'Order now', href: '/order' };
  const logo = s.brand?.logo ? mediaUrl(s.brand.logo) : logoUrl;

  useEffect(() => startReveal(document.body), []);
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
    <div className="bg" aria-hidden="true"><i /><i /><i /></div>
    <a className="skip" href="#main">Skip to content</a>
    <header className={`hd ${scrolled ? 'sc' : ''}`}>
      <div className="hd-bar glass rim">
        <Link to="/" className="brand" aria-label={`${s.business?.name || 'JR Scan Process'} — home`}><img src={logo} alt="" width="38" height="38" /><b>{s.business?.name || 'JR Scan Process'}</b></Link>
        <nav className="nav" aria-label="Main">{nav.map((n: any) => <NavLink key={n.href} to={n.href} end={n.href === '/'}>{n.label}</NavLink>)}</nav>
        <div className="hd-act">
          {basket.length > 0 && <Link to="/order" className="basket" aria-label={`Order basket, ${basket.length} items`}><span>{basket.length}</span></Link>}
          <ThemeToggle />
          <Link to={cta.href} className="btn sm hd-cta">{cta.label}</Link>
          <button className="burger" aria-expanded={open} aria-controls="mmenu" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}><i /><i /></button>
        </div>
      </div>
      <div id="mmenu" className={`mmenu glass rim ${open ? 'open' : ''}`} hidden={!open}>
        {nav.map((n: any) => <NavLink key={n.href} to={n.href} end={n.href === '/'}>{n.label}</NavLink>)}
        <Link to={cta.href} className="btn">{cta.label} <Arrow /></Link>
      </div>
    </header>
    <main id="main" tabIndex={-1} key={loc.pathname} className="page">{children}</main>
    <footer className="ft wrap">
      <div className="ft-card glass rim">
        <div className="ft-brand">
          <Link to="/" className="brand"><img src={logo} alt="" width="38" height="38" /><span>{s.business?.name || 'JR Scan Process'}</span></Link>
          <p className="mut">{s.footer?.text || 'Packaging design, prepress and printing plates — prepared so your job prints right the first time.'}</p>
          <div className="row-btns">{waUrl && <a href={waUrl} target="_blank" rel="noopener noreferrer" className="btn wa sm"><WaIcon /> WhatsApp us</a>}<Link to="/order" className="btn ghost sm">Order now</Link></div>
        </div>
        <div className="ft-col"><p className="ft-h">Services</p>{(boot?.services || []).slice(0, 5).map(x => <Link key={x.slug} to={`/services/${x.slug}`}>{x.title}</Link>)}</div>
        <div className="ft-col"><p className="ft-h">Visit & contact</p>
          {s.contact?.verified && s.contact?.address ? <span>{s.contact.address}</span> : <span>{s.business?.city || 'Lahore'}, Pakistan</span>}
          {s.contact?.verified && s.contact?.phone && <a href={`tel:${String(s.contact.phone).replace(/\s/g, '')}`}>{s.contact.phone}</a>}
          {s.contact?.verified && s.contact?.email && <a href={`mailto:${s.contact.email}`}>{s.contact.email}</a>}
          {s.hours?.verified && (s.hours?.rows || []).map((r: any, i: number) => <span key={i} className="mut">{r.days}: {r.time}</span>)}
          {s.contact?.map_url && <a href={s.contact.map_url} target="_blank" rel="noopener noreferrer">Get directions ↗</a>}
        </div>
      </div>
      <div className="ft-bot"><span>© {new Date().getFullYear()} {s.business?.name || 'JR Scan Process'}. All rights reserved.</span><span className="ft-r"><Link to="/faq">FAQ</Link><Link to="/privacy-policy">Privacy</Link><Link to="/terms">Terms</Link></span></div>
    </footer>
    {waUrl && <a className="fab" href={waUrl} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp"><WaIcon /></a>}
  </>;
}
