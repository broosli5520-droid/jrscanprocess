import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useStore } from '../lib/store';
import { WaIcon, Arrow } from './ui';
import { startReveal } from '../lib/hooks';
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
  const s = boot?.settings || {}; const nav = (s.nav?.main || [{label:'Home',href:'/'},{label:'Services',href:'/services'},{label:'About',href:'/about'},{label:'Contact',href:'/contact'},{label:'Track order',href:'/track-order'}]).filter((n: any) => !['/portfolio','/work'].includes(n.href) && String(n.label).toLowerCase() !== 'work'); const cta = s.nav?.cta || { label: 'Order now', href: '/order' };
  const logo = s.brand?.logo ? mediaUrl(s.brand.logo) : logoUrl;

  useEffect(() => startReveal(document.body), []);
  useEffect(() => { const f = () => setScrolled(scrollY > 12); f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f); }, []);
  useEffect(() => {
    setOpen(false);
    if (!loc.hash) { const top = () => { lenis.current?.scrollTo(0, { immediate: true, force: true }); scrollTo(0, 0); }; top(); setTimeout(top, 60); }
    const timer = setTimeout(() => { api('/api/public/pv', { method: 'POST', body: { path: loc.pathname } }).catch(() => {}); }, 1200); return () => clearTimeout(timer);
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
    <nav className="mobile-dock glass rim" aria-label="Mobile navigation">
      {[
        ['Home','/','M3 10 12 3l9 7v11h-6v-7H9v7H3z'],
        ['Services','/services','M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
        ['Order','/order','M4 7h16l-1 14H5z M8 7V5a4 4 0 0 1 8 0v2'],
        ['About','/about','M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 11v6 M12 7v.1'],
        ['Contact','/contact','M4 4h16v13H9l-5 4z M8 9h8 M8 13h5']
      ].map(([label,href,path]) => <NavLink key={href} to={href} end={href === '/'} className={href === '/order' ? 'dock-order' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg><span>{label}</span></NavLink>)}
    </nav>
    {waUrl && <a className="fab" href={waUrl} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp"><WaIcon /></a>}
  </>;
}
