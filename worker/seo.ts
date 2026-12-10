import type { Env } from './lib/util';
import { J, getSettings } from './lib/util';

const e = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const jsonld = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

const STATIC: Record<string, string> = {
  '/': 'home', '/about': 'about', '/services': 'services', '/portfolio': 'portfolio', '/process': 'process', '/industries': 'industries', '/gallery': 'gallery',
  '/resources': 'resources', '/faq': 'faq', '/request-quote': 'request-quote', '/order': 'order', '/track-order': 'track-order', '/contact': 'contact',
  '/privacy-policy': 'privacy-policy', '/terms': 'terms',
};

/* Builds <head> tags and a crawler-readable body for each route, from the database. */
export async function seoFor(env: Env, path: string) {
  const db = env.DB; const base = env.SITE_URL.replace(/\/$/, ''); const st = await getSettings(db);
  const brand = st.business?.name || 'JR Scan Process';
  const p = path.replace(/\/+$/, '') || '/';
  let title = brand, desc = st.seo?.description || '', h1 = brand, status = 200, extra = '', crumbs: [string, string][] = [['Home', '/']], image = '/og-image.jpg';
  const noindex = p.startsWith('/admin') || p === '/track-order';
  const m = p.match(/^\/(services|portfolio|resources)\/([\w-]+)$/);
  if (STATIC[p]) {
    const pg = await db.prepare('SELECT title,seo_title,seo_description FROM pages WHERE key=?').bind(STATIC[p]).first<any>();
    if (pg) { title = pg.seo_title || `${pg.title} — ${brand}`; desc = pg.seo_description || desc; h1 = pg.title; if (p !== '/') crumbs.push([pg.title, p]); }
  } else if (m) {
    const [, kind, slug] = m;
    const q = kind === 'services' ? 'SELECT title,summary d,seo_title,seo_description FROM services WHERE slug=? AND published=1'
      : kind === 'portfolio' ? `SELECT title,brief d,seo_title,seo_description,cover_media_id img FROM projects WHERE slug=? AND status='published'`
      : 'SELECT title,excerpt d,seo_title,seo_description,cover_media_id img FROM resources WHERE slug=? AND published=1';
    const r = await db.prepare(q).bind(slug).first<any>();
    if (r) {
      title = r.seo_title || `${r.title} — ${brand}`; desc = r.seo_description || r.d || desc; h1 = r.title;
      if (r.img) image = `/media/${r.img}`;
      crumbs.push([kind[0].toUpperCase() + kind.slice(1), `/${kind}`], [r.title, p]);
      if (kind === 'services') extra = jsonld({ '@context': 'https://schema.org', '@type': 'Service', name: r.title, description: desc, provider: { '@type': 'LocalBusiness', name: brand }, areaServed: st.business?.city || 'Lahore' });
    } else { status = 404; title = `Not found — ${brand}`; h1 = 'Page not found'; }
  } else if (p.startsWith('/admin')) { title = `Dashboard — ${brand}`; }
  else { status = 404; title = `Not found — ${brand}`; h1 = 'Page not found'; }

  const canonical = base + (p === '/' ? '/' : p);
  const lb = (p === '/' || p === '/contact') ? jsonld({
    '@context': 'https://schema.org', '@type': 'LocalBusiness', name: brand, url: base, image: base + image,
    address: st.contact?.verified ? { '@type': 'PostalAddress', streetAddress: st.contact?.address, addressLocality: st.business?.city || 'Lahore', addressCountry: 'PK' } : undefined,
    telephone: st.contact?.verified ? st.contact?.phone : undefined, sameAs: Object.values(st.social || {}).filter(v => typeof v === 'string' && v.startsWith('http')),
  }) : '';
  const bc = crumbs.length > 1 ? jsonld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: base + u })) }) : '';
  const head = `<title>${e(title)}</title>
<meta name="description" content="${e(desc)}">
<link rel="canonical" href="${e(canonical)}">
${noindex ? '<meta name="robots" content="noindex,nofollow">' : ''}
<meta property="og:type" content="website"><meta property="og:site_name" content="${e(brand)}">
<meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(desc)}">
<meta property="og:url" content="${e(canonical)}"><meta property="og:image" content="${e(base + image)}">
<meta name="twitter:card" content="summary_large_image">
${lb}${bc}${extra}`;
  const body = `<main class="ssr"><h1>${e(h1)}</h1><p>${e(desc)}</p></main>`;
  return { head, body, status };
}
export { J };
