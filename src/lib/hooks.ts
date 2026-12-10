import { useEffect, useRef, useState } from 'react';
import { api } from './api';

export const prefersReduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Reveal-on-scroll for .rv / .rv-mask / .lm elements, including ones rendered later by async data.
   One IntersectionObserver + one MutationObserver for the whole app. */
export function startReveal(root: HTMLElement) {
  const reduce = prefersReduced() || !('IntersectionObserver' in window);
  const SEL = '.rv:not(.in), .rv-mask:not(.in), .lm:not(.in)'; const seen = new WeakSet<Element>();
  const io = reduce ? null : new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io!.unobserve(e.target); } }), { rootMargin: '100px 0px 100px 0px', threshold: 0.01 });
  const scan = () => root.querySelectorAll<HTMLElement>(SEL).forEach(el => { if (reduce) el.classList.add('in'); else if (!seen.has(el)) { seen.add(el); io!.observe(el); } });
  scan(); const mo = new MutationObserver(scan); mo.observe(root, { childList: true, subtree: true });
  return () => { mo.disconnect(); io?.disconnect(); };
}
export function useReveal(_dep: unknown = null) { /* handled globally by startReveal */ }

/* Client-side title/description updates after navigation (the Worker sets them on first load). */
export function useSeo(title?: string, description?: string) {
  useEffect(() => {
    if (title) document.title = title;
    if (description) { let m = document.querySelector('meta[name="description"]'); if (!m) { m = document.createElement('meta'); m.setAttribute('name', 'description'); document.head.appendChild(m); } m.setAttribute('content', description); }
    const c = document.querySelector('link[rel="canonical"]'); if (c) c.setAttribute('href', location.origin + location.pathname);
  }, [title, description]);
}

export function useFetch<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null); const [error, setError] = useState<{ status: number; message: string } | null>(null); const [loading, setLoading] = useState(!!path);
  const n = useRef(0);
  useEffect(() => {
    if (!path) return; const id = ++n.current; const ac = new AbortController(); setLoading(true); setError(null);
    api<T>(path, { signal: ac.signal }).then(d => { if (id === n.current) setData(d); }).catch(e => { if (id === n.current && e.name !== 'AbortError') setError({ status: e.status || 0, message: e.message }); }).finally(() => id === n.current && setLoading(false));
    return () => ac.abort();
  }, [path]);
  return { data, error, loading, setData };
}

