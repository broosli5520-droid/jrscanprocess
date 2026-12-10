import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { mediaUrl } from '../lib/api';
import logoUrl from '../assets/logo.webp';

export const Arrow = ({ className = 'ar' }: { className?: string }) => (
  <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" /></svg>
);
export const WaIcon = () => (
  <svg viewBox="0 0 32 32" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.6c-2 0-4-.6-5.7-1.6l-.4-.2-3.9 1 1-3.8-.3-.4A10.6 10.6 0 1 1 16 26.6zm5.8-7.9c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.2-.7.1a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5 1-1.7.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8s1.2 3.2 1.4 3.4c.2.2 2.4 3.6 5.7 5 2.1.9 2.9 1 4 .8.6-.1 1.9-.8 2.2-1.5.3-.8.3-1.4.2-1.5-.1-.2-.3-.2-.6-.4z" /></svg>
);

/* Split a heading into masked lines for the layered reveal. Lines are separated by | or newline. */
export function Lines({ text, as: Tag = 'h2', className = '', style }: { text: string; as?: any; className?: string; style?: CSSProperties }) {
  const parts = String(text || '').split(/\||\n/);
  return <Tag className={`lm ${className}`} style={style}>{parts.map((p, i) => <span key={i} className="line-mask"><span style={{ transitionDelay: `${i * 90}ms` }}>{p}</span></span>)}</Tag>;
}

/* Magnetic hover for primary calls to action (pointer devices only). */
export function Magnetic({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el || !matchMedia('(pointer:fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const mv = (e: PointerEvent) => { const r = el.getBoundingClientRect(); const x = (e.clientX - r.left - r.width / 2) * .22, y = (e.clientY - r.top - r.height / 2) * .3; el.style.transform = `translate(${x}px,${y}px)`; };
    const out = () => { el.style.transform = ''; };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerleave', out);
    return () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerleave', out); };
  }, []);
  return <span ref={ref} style={{ display: 'inline-block', transition: 'transform .6s cubic-bezier(.22,.7,.12,1)' }}>{children}</span>;
}

export function Btn({ to, href, children, variant = '', onClick, type = 'button', disabled, magnetic }: { to?: string; href?: string; children: ReactNode; variant?: string; onClick?: () => void; type?: 'button' | 'submit'; disabled?: boolean; magnetic?: boolean }) {
  const cls = `btn ${variant}`;
  const el = to ? <Link className={cls} to={to}>{children}</Link>
    : href ? <a className={cls} href={href} target="_blank" rel="noopener noreferrer">{children}</a>
    : <button className={cls} type={type} onClick={onClick} disabled={disabled}>{children}</button>;
  return magnetic ? <Magnetic>{el}</Magnetic> : el;
}

export const sized = (u: string, w: number) => /images\.unsplash\.com/.test(u) ? u.replace(/([?&])w=\d+/, `$1w=${w}`) : u.startsWith('/media/') ? `${u}?w=${w}` : u;
export function Img({ id, src, alt, className = '', sizes, eager, ratio }: { id?: number | null; src?: string; alt: string; className?: string; sizes?: string; eager?: boolean; ratio?: string }) {
  const [ok, setOk] = useState(true); const u = src || mediaUrl(id);
  if (!u || !ok) return <div className={`media-frame ${ratio || ''} ${className} ph`} aria-hidden="true"><img className="ph-logo" src={logoUrl} alt="" /></div>;
  // speed: phones download a small copy, big screens a large one
  const at = (w: number) => (sized(u, w) !== u || /images\.unsplash\.com/.test(u) ? sized(u, w) : '');
  const srcSet = at(600) ? `${at(600)} 600w, ${at(1000)} 1000w, ${at(1600)} 1600w` : undefined;
  return <div className={`media-frame ${ratio || ''} ${className}`}><img src={srcSet ? at(1000) : u} srcSet={srcSet} sizes={sizes || '(max-width: 760px) 100vw, 50vw'} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setOk(false)} /></div>;
}

export function Crumbs({ items, dark }: { items: [string, string?][]; dark?: boolean }) {
  return <nav aria-label="Breadcrumb"><ol className={`crumbs ${dark ? 'dark' : ''}`}><li><Link to="/">Home</Link></li>{items.map(([l, h], i) => <li key={i}>{h ? <Link to={h}>{l}</Link> : <span aria-current="page">{l}</span>}</li>)}</ol></nav>;
}

export function Accordion({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(0);
  return <div className="acc">{items.map((it, i) => (
    <div key={i} className={`acc-i ${open === i ? 'open' : ''}`}>
      <h3><button aria-expanded={open === i} aria-controls={`acc-${i}`} id={`acc-b-${i}`} onClick={() => setOpen(open === i ? null : i)}>
        <span className="label num">{String(i + 1).padStart(2, '0')}</span><span className="q">{it.q}</span><span className="pm" aria-hidden="true" /></button></h3>
      <div className="acc-p" id={`acc-${i}`} role="region" aria-labelledby={`acc-b-${i}`}><div><p>{it.a}</p></div></div>
    </div>))}</div>;
}

export function Paras({ text, className = 'prose' }: { text: string; className?: string }) {
  const blocks = String(text || '').split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
  return <div className={className}>{blocks.map((b, i) => {
    if (b.startsWith('## ')) return <h2 key={i}>{b.slice(3)}</h2>;
    const lines = b.split('\n');
    if (lines.every(l => l.startsWith('- '))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul>;
    if (lines[0].startsWith('## ')) return <div key={i}><h2>{lines[0].slice(3)}</h2>{lines.slice(1).every(l => l.startsWith('- ')) ? <ul>{lines.slice(1).map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul> : <p>{lines.slice(1).join(' ')}</p>}</div>;
    return <p key={i}>{b}</p>;
  })}</div>;
}

export function Lightbox({ items, index, onClose }: { items: { id: number; alt: string }[]; index: number; onClose: () => void }) {
  const [i, setI] = useState(index); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null; ref.current?.focus(); document.body.style.overflow = 'hidden';
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') setI(x => (x + 1) % items.length); if (e.key === 'ArrowLeft') setI(x => (x - 1 + items.length) % items.length); };
    addEventListener('keydown', k); return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; prev?.focus(); };
  }, [items.length, onClose]);
  const it = items[i];
  return <div className="lb" role="dialog" aria-modal="true" aria-label="Image viewer" tabIndex={-1} ref={ref} onClick={e => e.target === e.currentTarget && onClose()}>
    <img src={mediaUrl(it.id)} alt={it.alt} />
    <p className="label lb-cap">{it.alt} · {i + 1} / {items.length}</p>
    <button className="lb-x" onClick={onClose} aria-label="Close viewer">×</button>
    {items.length > 1 && <><button className="lb-p" onClick={() => setI((i - 1 + items.length) % items.length)} aria-label="Previous image">←</button><button className="lb-n" onClick={() => setI((i + 1) % items.length)} aria-label="Next image">→</button></>}
  </div>;
}

export const DemoNote = ({ children = 'Demonstration content — to be replaced with real JR Scan Process work.' }: { children?: ReactNode }) => <span className="badge demo">{children}</span>;
export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return <div className="empty"><span className="reg" /><h3 className="t-3">{title}</h3>{text && <p className="mut">{text}</p>}{action}</div>;
}
export const Loading = ({ label = 'Loading' }: { label?: string }) => <div className="loading" role="status"><span className="spin" />{label}…</div>;
