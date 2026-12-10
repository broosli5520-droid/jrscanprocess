/* English ⇄ Urdu for the public site.
   Every visible English text (built-in labels and dashboard content alike) is looked up in one dictionary:
   the built-in Urdu list (ur.ts) plus anything added in Dashboard → Site settings → Urdu translations.
   Text without a translation simply stays in English. */
import { UR as SITE } from './ur';
import { ADMIN_UR } from './ur-admin';
const UR: Record<string, string> = { ...SITE, ...ADMIN_UR };

export type Lang = 'en' | 'ur';
const KEY = 'jr_lang';
const subs = new Set<() => void>();
let lang: Lang = (() => { try { return localStorage.getItem(KEY) === 'ur' ? 'ur' : 'en'; } catch { return 'en'; } })();
let extra: Record<string, string> = {};

export const getLang = () => lang;
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function setExtra(t: Record<string, string> | null | undefined) { extra = t || {}; if (lang === 'ur') translateTree(document.body); }

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
export function tr(s: string) { if (lang !== 'ur') return s; const k = norm(s); return extra[k] || UR[k] || s; }

const ORIG = new WeakMap<Node, string>();              // text node → its English text
const MINE = new WeakMap<Node, string>();              // text node → the Urdu we wrote (to ignore our own changes)
const ATTRS = ['placeholder', 'aria-label', 'title'];
const skip = (el: Element | null) => !el || !!el.closest('script,style,textarea,.wordmark,[data-no-tr]');

function doText(n: Text) {
  if (skip(n.parentElement)) return;
  const v = n.nodeValue || '';
  if (MINE.get(n) === v) return;
  const k = norm(v); if (!k || !/[A-Za-z]/.test(k)) return;
  const u = extra[k] || UR[k]; if (!u) return;
  ORIG.set(n, v);
  const out = v.replace(k, u); MINE.set(n, out); n.nodeValue = out;
}
function doAttrs(el: Element) {
  if (skip(el)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a); if (!v) continue;
    const mark = `data-en-${a}`; if (el.getAttribute(`data-ur-${a}`) === v) continue;
    const u = extra[norm(v)] || UR[norm(v)]; if (!u) continue;
    el.setAttribute(mark, v); el.setAttribute(`data-ur-${a}`, u); el.setAttribute(a, u);
  }
}
function translateTree(root: Node) {
  if (lang !== 'ur' || !root) return;
  if (root.nodeType === 3) { doText(root as Text); return; }
  if (root.nodeType !== 1) return;
  doAttrs(root as Element);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n: Node | null; while ((n = w.nextNode())) n.nodeType === 3 ? doText(n as Text) : doAttrs(n as Element);
}
function restoreTree() {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n: Node | null;
  while ((n = w.nextNode())) {
    if (n.nodeType === 3) { const o = ORIG.get(n); if (o != null && MINE.get(n) === n.nodeValue) n.nodeValue = o; ORIG.delete(n); MINE.delete(n); }
    else for (const a of ATTRS) { const el = n as Element; const o = el.getAttribute(`data-en-${a}`); if (o != null) { el.setAttribute(a, o); el.removeAttribute(`data-en-${a}`); el.removeAttribute(`data-ur-${a}`); } }
  }
}

let mo: MutationObserver | null = null;
let fontLoaded = false;
function applyDoc() {
  const h = document.documentElement; h.lang = lang; h.dir = lang === 'ur' ? 'rtl' : 'ltr';
  if (lang === 'ur' && !fontLoaded) { fontLoaded = true; import('@fontsource/noto-nastaliq-urdu/400.css'); import('@fontsource/noto-nastaliq-urdu/700.css'); }
}
export function startTranslator() {
  applyDoc();
  if (!mo) {
    mo = new MutationObserver(ms => { if (lang !== 'ur') return; for (const m of ms) { if (m.type === 'characterData') doText(m.target as Text); else if (m.type === 'attributes') doAttrs(m.target as Element); else m.addedNodes.forEach(translateTree); } });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  translateTree(document.body);
}
export function setLang(l: Lang) {
  if (l === lang) return; lang = l; try { localStorage.setItem(KEY, l); } catch { /* private mode */ }
  applyDoc(); if (l === 'ur') translateTree(document.body); else restoreTree();
  subs.forEach(f => f());
}
