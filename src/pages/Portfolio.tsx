import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHead, SectionList } from '../components/Sections';
import { usePage } from '../lib/page';
import { useFetch, useReveal, useSeo } from '../lib/hooks';
import { useStore } from '../lib/store';
import { Arrow, Img, Btn, Crumbs, Lines, DemoNote, Lightbox, Loading, Empty, WaIcon } from '../components/ui';
import { mediaUrl } from '../lib/api';
import NotFound from './NotFound';

export function PortfolioPage() {
  const { head, rest } = usePage('portfolio'); const { data } = useFetch<any[]>('/api/public/projects');
  const cats = useMemo(() => ['All', ...Array.from(new Set((data || []).map(p => p.category).filter(Boolean)))], [data]);
  const [cat, setCat] = useState('All'); const [layout, setLayout] = useState<'editorial' | 'masonry'>('editorial');
  const list = (data || []).filter(p => cat === 'All' || p.category === cat); useReveal([list.length, layout]);
  const anyDemo = list.some(p => p.demo);
  return <>
    <PageHead head={head} crumbs={[['Portfolio']]} />
    <section className="sec tight ivory"><div className="wrap">
      <div className="pf-bar"><div className="chips" role="group" aria-label="Filter by category">{cats.map(c => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}</div>
        <div className="chips" role="group" aria-label="Layout"><button className="chip" aria-pressed={layout === 'editorial'} onClick={() => setLayout('editorial')}>Editorial</button><button className="chip" aria-pressed={layout === 'masonry'} onClick={() => setLayout('masonry')}>Masonry</button></div></div>
      {anyDemo && <p className="label" style={{ marginBottom: '2rem' }}>Projects marked “Demonstration” are illustrative renders, not completed JR Scan Process jobs.</p>}
      {!data ? <Loading /> : !list.length ? <Empty title="Our latest work will appear here soon." text="Have a job in mind? Send it to us and it could be next." action={<Btn to="/order">Order now <Arrow /></Btn>} /> :
        <div className={layout === 'editorial' ? 'pf-ed' : 'pf-mas'}>{list.map((p, i) => (
          <Link key={p.slug} to={`/portfolio/${p.slug}`} className="pf-card">
            <div className="rv-mask"><Img id={p.cover_media_id} alt={p.title} ratio={layout === 'masonry' ? (i % 3 === 1 ? 'ratio-45' : 'ratio-43') : i % 4 === 0 ? 'ratio-32' : 'ratio-45'} /></div>
            <div className="pf-meta rv"><span className="label">{p.category}</span><h2 className="t-3">{p.title}</h2><p className="mut">{p.brief}</p>{p.demo ? <DemoNote>Demonstration</DemoNote> : null}</div>
          </Link>))}</div>}
    </div></section>
    <SectionList sections={rest} />
  </>;
}

const embed = (u: string) => {
  const y = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/); if (y) return `https://www.youtube-nocookie.com/embed/${y[1]}`;
  const v = u.match(/vimeo\.com\/(\d+)/); if (v) return `https://player.vimeo.com/video/${v[1]}`; return null;
};

export function ProjectDetail() {
  const { slug } = useParams(); const { data: p, error } = useFetch<any>(`/api/public/projects/${slug}`);
  const { data: meta } = useFetch<any[]>(p?.gallery?.length ? `/api/public/media-meta?ids=${p.gallery.join(',')}` : null);
  const [lb, setLb] = useState<number | null>(null); const { wa } = useStore();
  useSeo(p ? (p.seo_title || `${p.title} — JR Scan Process`) : undefined, p?.seo_description || p?.brief); useReveal(p);
  if (error?.status === 404) return <NotFound />;
  if (!p) return <div className="phd"><div className="wrap"><Loading /></div></div>;
  const gal = (meta || []).map(m => ({ id: m.id, alt: m.alt || p.title }));
  const blocks = [['Brief', p.brief], ['Challenge', p.challenge], ['Approach', p.approach], ['Production', p.production], ['Outcome', p.outcome]].filter(b => b[1]);
  const waUrl = wa(`Assalam o Alaikum JR Scan Process, I saw the "${p.title}" project and would like something similar.`);
  return <>
    <header className="phd"><div className="wrap"><Crumbs items={[['Portfolio', '/portfolio'], [p.title]]} />
      <div className="grid"><div className="c1-8"><p className="eyebrow rv">{p.category}</p><Lines as="h1" text={p.title} className="t-1" /></div>
        <div className="c9-12 phd-r"><dl className="pj-meta rv">{p.client && <div><dt className="label">Client</dt><dd>{p.client}</dd></div>}<div><dt className="label">Services</dt><dd>{p.serviceLinks.map((s: any, i: number) => <span key={s.slug}>{i ? ', ' : ''}<Link to={`/services/${s.slug}`}>{s.title}</Link></span>)}</dd></div></dl>{p.demo ? <DemoNote /> : null}</div></div></div></header>
    <div className="pj-cover rv-mask"><Img id={p.cover_media_id} alt={p.title} eager ratio="ratio-169" /></div>
    <section className="sec ivory"><div className="wrap">{blocks.map(([t, v]) => <div key={t} className="grid pj-b rv"><h2 className="c1-5 label">{t}</h2><p className="c6-12 lead" style={{ color: 'var(--ink)' }}>{v}</p></div>)}</div></section>
    {gal.length > 0 && <section className="sec tight paper"><div className="wrap"><p className="eyebrow rv">Gallery</p><div className="pj-gal">{gal.map((g, i) => <button key={g.id} className="rv-mask" onClick={() => setLb(i)} aria-label={`Open image ${i + 1} full screen`}><Img id={g.id} alt={g.alt} ratio={i % 3 === 0 ? 'ratio-32' : 'ratio-45'} /></button>)}</div></div></section>}
    {p.videos.length > 0 && <section className="sec tight ivory"><div className="wrap"><p className="eyebrow">Video</p>{p.videos.map((v: string) => { const e = embed(v); return e ? <div key={v} className="ratio-169 vid"><iframe src={e} title={`${p.title} video`} loading="lazy" allow="fullscreen; picture-in-picture" /></div> : <a key={v} className="link" href={v} target="_blank" rel="noopener noreferrer">Watch video <Arrow /></a>; })}</div></section>}
    <section className="sec dark"><div className="wrap grid">
      <div className="c1-7"><Lines text="Want something similar?" className="t-1" /><div className="sd-act" style={{ marginTop: '2rem' }}><Btn to="/request-quote" variant="light">Request a quote <Arrow /></Btn>{waUrl && <Btn href={waUrl} variant="ghost"><WaIcon /> Ask about this project</Btn>}</div></div>
      {p.next && <Link to={`/portfolio/${p.next.slug}`} className="c8-12 pj-next"><span className="label label-dark">Next project</span><Img id={p.next.cover_media_id} alt={p.next.title} ratio="ratio-43" /><span className="t-3">{p.next.title} <Arrow /></span></Link>}
    </div></section>
    {lb !== null && <Lightbox items={gal} index={lb} onClose={() => setLb(null)} />}
  </>;
}

export function GalleryPage() {
  const { head, rest } = usePage('gallery'); const { data } = useFetch<any[]>('/api/public/gallery'); const [lb, setLb] = useState<number | null>(null);
  useReveal(data); const items = (data || []).map(m => ({ id: m.id, alt: m.alt || m.filename, demo: m.demo }));
  return <>
    <PageHead head={head} crumbs={[['Gallery']]} />
    <section className="sec tight ivory"><div className="wrap">
      {items.some(i => i.demo) && <p className="label" style={{ marginBottom: '2rem' }}>Images marked as demonstration renders are illustrative, not photographs of JR Scan Process work.</p>}
      {!data ? <Loading /> : !items.length ? <Empty title="Photographs coming soon." /> :
        <div className="gal">{items.map((m, i) => <button key={m.id} className="gal-i rv-mask" onClick={() => setLb(i)} aria-label={`View ${m.alt}`}><img src={mediaUrl(m.id)} alt={m.alt} loading="lazy" decoding="async" />{m.demo ? <span className="badge demo">Demo</span> : null}</button>)}</div>}
    </div></section>
    <SectionList sections={rest} />
    {lb !== null && <Lightbox items={items} index={lb} onClose={() => setLb(null)} />}
  </>;
}
