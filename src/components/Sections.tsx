import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lightbox, Arrow, Img, sized, Accordion, Btn, Paras, WaIcon } from './ui';
import { useStore } from '../lib/store';
import { useFetch } from '../lib/hooks';
import { mediaUrl } from '../lib/api';

export interface Section { id: string; type: string; enabled: boolean; theme: 'light' | 'dark' | 'ivory'; anim: string; data: any }

export function SectionList({ sections }: { sections: Section[] }) {
  return <>{sections.filter(s => s.enabled).map(s => { const C = MAP[s.type]; return C ? <C key={s.id} s={s} d={s.data || {}} /> : null; })}</>;
}

function Head({ d, right }: { d: any; right?: React.ReactNode }) {
  return <div className="sh rv">
    <div>{d.eyebrow && <p className="eyebrow">{d.eyebrow}</p>}<h2 className="t-2">{d.title}</h2>{d.text && <p className="lead">{d.text}</p>}</div>
    {right}
  </div>;
}

/* Hero: big liquid-glass wordmark, the client's own photo (set in the dashboard) behind it, and a glass "dock" of services. */
function Hero({ d }: { s: Section; d: any }) {
  const { boot } = useStore(); const svcs = (boot?.services || []).slice(0, 5); const [bad, setBad] = useState(false); const img = d.media && !bad; const name = boot?.settings.business?.name || 'JR Scan Process';
  return <section className="hero wrap">
    <div className={`hero-stage ${img ? 'has-img' : ''}`}>
      {img ? <img onError={() => setBad(true)} className="hero-img" src={sized(mediaUrl(d.media), 1600)} srcSet={`${sized(mediaUrl(d.media), 800)} 800w, ${sized(mediaUrl(d.media), 1600)} 1600w, ${sized(mediaUrl(d.media), 2400)} 2400w`} sizes="100vw" alt="" fetchPriority="high" decoding="async" /> : <div className="hero-art" aria-hidden="true"><i /><i /><i /><i /></div>}
      <div className="hero-in">
        {d.eyebrow && <p className="hero-pill glass rim">{d.eyebrow}</p>}
        <p className="wordmark" aria-hidden="true">{name}</p>
        <h1 className="hero-title">{String(d.title || '').replace(/\s(\S+)$/, '\u0000$1').split('\u0000').map((t, i) => i ? <span key={i} className="grad"> {t}</span> : t)}</h1>
        <p className="hero-text">{d.text}</p>
        <div className="row-btns center"><Btn to={d.cta1_href || '/order'}>{d.cta1 || 'Order now'} <Arrow /></Btn><Btn to={d.cta2_href || '/services'} variant="ghost">{d.cta2 || 'Our services'}</Btn></div>
      </div>
      {svcs.length > 0 && <nav className="dock glass rim" aria-label="Popular services">{svcs.map(s => <Link key={s.slug} to={`/services/${s.slug}`}>{s.title}</Link>)}</nav>}
    </div>
  </section>;
}

/* Google reviews: screenshots added in the dashboard + a one-tap "write a review" link */
function Reviews({ d }: { s: Section; d: any }) {
  const { boot } = useStore(); const r = boot?.settings.reviews || {}; const shots: number[] = (r.screenshots || []).filter(Boolean);
  const [lb, setLb] = useState<number | null>(null);
  const url = r.place_id || /^https:\/\//.test(r.write_url || '') || /^https:\/\//.test(r.read_url || boot?.settings.contact?.map_url || '') ? '/go/review' : ''; // one tap → Google review box
  const all = r.place_id ? `https://search.google.com/local/reviews?placeid=${encodeURIComponent(r.place_id)}` : (/^https:\/\//.test(r.read_url || '') ? r.read_url : '');
  if (!shots.length && !url) return null;
  return <section className="sec wrap rvw">
    <div className="sh"><p className="eyebrow">{d.eyebrow || 'Reviews'}</p><h2 className="t-2">{d.title || 'What customers say on Google'}</h2>{d.text && <p className="lead">{d.text}</p>}</div>
    {shots.length > 0 && <div className="rvw-g">{shots.map((id, i) => <button key={id} type="button" className="rvw-i glass" onClick={() => setLb(i)} aria-label="Open review screenshot"><img src={mediaUrl(id)} alt="Google review screenshot" loading="lazy" decoding="async" /></button>)}</div>}
    <div className="row-btns center rvw-b">
      {url && <a className="btn" href={url} target="_blank" rel="noopener noreferrer"><span className="g-star" aria-hidden="true">★</span> Write a Google review</a>}
      {all && <a className="btn ghost" href={all} target="_blank" rel="noopener noreferrer">Read all reviews ↗</a>}
    </div>
    {lb != null && <Lightbox items={shots.map(id => ({ id, alt: 'Google review screenshot' }))} index={lb} onClose={() => setLb(null)} />}
  </section>;
}

function Intro({ d }: { s: Section; d: any }) {
  return <section className="sec wrap"><div className="split">
    <div className="rv"><p className="eyebrow">{d.eyebrow}</p><p className="statement">{d.title}</p><p className="lead">{d.text}</p><Link className="link" to="/about">More about us <Arrow /></Link></div>
    <div className="rv"><Img id={d.media} alt="JR Scan Process studio" ratio="ratio-43" className="frame" /></div>
  </div></section>;
}

function Services({ d }: { s: Section; d: any }) {
  const { boot } = useStore(); const list = (boot?.services || []).slice(0, 6);
  return <section className="sec wrap">
    <Head d={d} right={<Link className="link" to="/services">All services <Arrow /></Link>} />
    <div className="cards">{list.map(x => (
      <Link key={x.slug} to={`/services/${x.slug}`} className="card glass rv">
        <Img id={x.hero_media_id} alt={x.title} ratio="ratio-43" className="frame" />
        <div className="card-b"><h3 className="t-3">{x.title}</h3><p className="mut">{x.summary}</p><span className="link">Details <Arrow /></span></div>
      </Link>))}</div>
  </section>;
}

function Portfolio({ d }: { s: Section; d: any }) {
  const { data } = useFetch<any[]>('/api/public/projects'); const items = (data || []).filter(p => p.featured).slice(0, 3);
  if (!items.length) return null; // appears automatically once the studio adds projects
  return <section className="sec wrap">
    <Head d={d} right={<Link className="link" to="/portfolio">All work <Arrow /></Link>} />
    <div className="cards">{items.map(p => (
      <Link key={p.slug} to={`/portfolio/${p.slug}`} className="card glass rv"><Img id={p.cover_media_id} alt={p.title} ratio="ratio-45" className="frame" />
        <div className="card-b"><span className="mut sm">{p.category}</span><h3 className="t-3">{p.title}</h3></div></Link>))}</div>
  </section>;
}

function Process({ d }: { s: Section; d: any }) {
  const steps: { label: string; value: string }[] = d.steps || [];
  return <section className="sec wrap">
    <Head d={d} right={<Link className="link" to="/process">How we work <Arrow /></Link>} />
    <ol className="steps">{steps.map((st, i) => <li key={i} className="glass rv"><span className="num">{i + 1}</span><h3 className="t-4">{st.label}</h3><p className="mut">{st.value}</p></li>)}</ol>
  </section>;
}

function Materials({ d }: { s: Section; d: any }) {
  return <section className="sec wrap"><Head d={d} />
    <div className="cards c4">{(d.items || []).map((m: any, i: number) => <div key={i} className="card glass rv"><div className="card-b"><h3 className="t-4">{m.label}</h3><p className="mut">{m.value}</p></div></div>)}</div></section>;
}

function Industries({ d }: { s: Section; d: any }) {
  return <section className="sec wrap"><Head d={d} /><ul className="tags rv">{(d.items || []).map((x: string, i: number) => <li key={i} className="glass">{x}</li>)}</ul></section>;
}

function Testimonials({ d }: { s: Section; d: any }) {
  const { data } = useFetch<any[]>('/api/public/testimonials'); if (!data?.length) return null; // verified only
  return <section className="sec wrap"><Head d={d} /><div className="cards">{data.slice(0, 3).map(t => <figure key={t.id} className="card glass rv"><div className="card-b"><blockquote className="t-4">“{t.quote}”</blockquote><figcaption className="mut">{t.author}{t.company ? ` · ${t.company}` : ''}</figcaption></div></figure>)}</div></section>;
}

function Faq({ d }: { s: Section; d: any }) {
  const { data } = useFetch<any[]>('/api/public/faqs');
  return <section className="sec wrap"><div className="split">
    <div className="rv"><p className="eyebrow">{d.eyebrow}</p><h2 className="t-2">{d.title}</h2><Link className="link" to="/faq">All questions <Arrow /></Link></div>
    <div className="glass pad rv">{data && <Accordion items={data.slice(0, 5).map(f => ({ q: f.question, a: f.answer }))} />}</div>
  </div></section>;
}

function Inquiry({ d }: { s: Section; d: any }) {
  const { wa, boot } = useStore(); const w = wa(boot?.settings.whatsapp?.greeting);
  return <section className="sec wrap"><div className="cta glass rim rv">
    <div><h2 className="t-2">{d.title}</h2><p className="lead">{d.text}</p></div>
    <div className="row-btns"><Btn to="/order">{d.cta || 'Order now'} <Arrow /></Btn>{w && <Btn href={w} variant="wa"><WaIcon /> WhatsApp</Btn>}</div>
  </div></section>;
}

function RichText({ s, d }: { s: Section; d: any }) {
  if (s.id === 'head') return null;
  return <section className="sec wrap"><div className="split">
    <div className="rv">{d.eyebrow && <p className="eyebrow">{d.eyebrow}</p>}{d.title && <h2 className="t-2">{d.title}</h2>}</div>
    <div className="rv"><Paras text={d.text} className="prose lead-prose" /></div>
  </div></section>;
}

function ImageSec({ d }: { s: Section; d: any }) {
  if (!d.media) return null;
  return <section className="sec wrap"><figure className="rv"><Img id={d.media} alt={d.caption || ''} ratio="ratio-169" className="frame" />{d.caption && <figcaption className="mut sm">{d.caption}</figcaption>}</figure></section>;
}

const MAP: Record<string, (p: { s: Section; d: any }) => JSX.Element | null> = {
  hero3d: Hero, intro: Intro, services: Services, portfolio: Portfolio, separation: () => null, process: Process, materials: Materials,
  reviews: Reviews, industries: Industries, testimonials: Testimonials, faq: Faq, inquiry: Inquiry, richtext: RichText, image: ImageSec,
};

export function PageHead({ head, crumbs, children }: { head?: Section; crumbs?: [string, string?][]; children?: React.ReactNode; dark?: boolean }) {
  const d = head?.data || {};
  return <header className="phd wrap">
    {crumbs && <nav aria-label="Breadcrumb"><ol className="crumbs"><li><Link to="/">Home</Link></li>{crumbs.map(([l, h], i) => <li key={i}>{h ? <Link to={h}>{l}</Link> : <span aria-current="page">{l}</span>}</li>)}</ol></nav>}
    <div className="phd-in">
      <div>{d.eyebrow && <p className="eyebrow">{d.eyebrow}</p>}<h1 className="t-1">{d.title}</h1></div>
      <div className="phd-r">{d.text && <p className="lead">{d.text}</p>}{children}</div>
    </div>
  </header>;
}
