import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHead, SectionList } from '../components/Sections';
import { usePage } from '../lib/page';
import { useFetch, useReveal, useSeo } from '../lib/hooks';
import { Arrow, Img, Accordion, Btn, Crumbs, Lines, Paras, Loading } from '../components/ui';
import NotFound from './NotFound';

export function AboutPage() {
  const { head, rest } = usePage('about');
  return <><PageHead head={head} crumbs={[['About']]} />
    <section className="ab-band dark"><div className="wrap ab-grid">
      {[['01', 'Check', 'Every file is checked before work begins.'], ['02', 'Separate', 'Colours split for the press and material.'], ['03', 'Proof', 'A proof you approve, every time.'], ['04', 'Plate', 'Plates made only after approval.']].map(([n, t, s]) => (
        <div key={n} className="rv"><span className="label label-dark num">{n}</span><h2 className="t-2">{t}</h2><p className="mut">{s}</p></div>))}
    </div></section>
    <SectionList sections={rest} />
    <section className="sec tight ivory"><div className="wrap"><p className="label rv">Studio photographs, team and equipment will appear here once confirmed by JR Scan Process.</p></div></section>
  </>;
}

export function ProcessPage() {
  const { head, rest } = usePage('process'); const home = useFetch<any>('/api/public/page/home');
  const steps: { label: string; value: string }[] = home.data?.content.sections.find((s: any) => s.type === 'process')?.data.steps || [];
  useReveal(steps.length);
  return <><PageHead head={head} crumbs={[['Process']]} />
    <section className="sec ivory"><div className="wrap"><ol className="pr-list">{steps.map((s, i) => (
      <li key={i} className="pr-i rv"><div className="pr-n"><span className="num t-1">{String(i + 1).padStart(2, '0')}</span></div><div><h2 className="t-2">{s.label}</h2><p className="lead">{s.value}</p></div><span className="pr-reg" aria-hidden="true"><span className="reg" /></span></li>))}</ol></div></section>
    <section className="sec tight paper"><div className="wrap grid"><div className="c1-6"><Lines text="Nothing is plated without your approval." className="t-2" /></div><div className="c8-12 rv"><p className="lead">A signed proof is the colour target for the press. It protects you, the studio and the printer from costly reprints.</p><Link className="link" to="/request-quote" style={{ marginTop: '1.5rem' }}>Start with step one <Arrow /></Link></div></div></section>
    <SectionList sections={rest} />
  </>;
}

export function IndustriesPage() {
  const { head, rest } = usePage('industries');
  return <><PageHead head={head} crumbs={[['Industries']]} /><SectionList sections={rest} />
    <section className="sec dark"><div className="wrap grid"><div className="c1-7"><Lines text="Your product, prepared for its shelf." className="t-1" /></div><div className="c8-12 rv"><p className="lead">Tell us the product, the material and the printing method. We prepare the artwork for exactly that combination.</p><div className="sd-act" style={{ marginTop: '1.5rem' }}><Btn to="/request-quote" variant="light">Request a quote <Arrow /></Btn></div></div></div></section></>;
}

export function FaqPage() {
  const { head } = usePage('faq'); const { data } = useFetch<any[]>('/api/public/faqs');
  const topics = useMemo(() => Array.from(new Set((data || []).map(f => f.topic))), [data]); const [q, setQ] = useState('');
  useReveal(data);
  const f = (data || []).filter(x => !q || (x.question + x.answer).toLowerCase().includes(q.toLowerCase()));
  return <><PageHead head={head} crumbs={[['FAQ']]}><label className="field rv" style={{ marginTop: '1.5rem' }}><span className="sr">Search questions</span><input className="input" type="search" placeholder="Search questions" value={q} onChange={e => setQ(e.target.value)} /></label></PageHead>
    <section className="sec ivory"><div className="wrap">{!data ? <Loading /> : topics.map(t => { const items = f.filter(x => x.topic === t); return items.length ? (
      <div key={t} className="grid faq-g"><h2 className="c1-4 label">{t}</h2><div className="c5-12"><Accordion items={items.map(x => ({ q: x.question, a: x.answer }))} /></div></div>) : null; })}
      {data && !f.length && <p className="lead">No questions match “{q}”. <Link to="/contact">Ask us directly</Link>.</p>}</div></section></>;
}

export function ResourcesPage() {
  const { head } = usePage('resources'); const { data } = useFetch<any[]>('/api/public/resources'); useReveal(data);
  return <><PageHead head={head} crumbs={[['Resources']]} />
    <section className="sec ivory"><div className="wrap res">{!data ? <Loading /> : data.map((r, i) => (
      <Link key={r.slug} to={`/resources/${r.slug}`} className={`res-i ${i === 0 ? 'big' : ''}`}><div className="rv-mask"><Img id={r.cover_media_id} alt={r.title} ratio={i === 0 ? 'ratio-169' : 'ratio-43'} /></div>
        <div className="rv"><span className="label">{r.topic}</span><h2 className={i === 0 ? 't-2' : 't-3'}>{r.title}</h2><p className="mut">{r.excerpt}</p><span className="link">Read <Arrow /></span></div></Link>))}</div></section></>;
}

export function ResourceDetail() {
  const { slug } = useParams(); const { data: r, error } = useFetch<any>(`/api/public/resources/${slug}`);
  useSeo(r ? (r.seo_title || r.title) : undefined, r?.seo_description || r?.excerpt); useReveal(r);
  if (error?.status === 404) return <NotFound />;
  if (!r) return <div className="phd"><div className="wrap"><Loading /></div></div>;
  return <article><header className="phd"><div className="wrap"><Crumbs items={[['Resources', '/resources'], [r.title]]} /><div className="grid"><div className="c1-8"><p className="eyebrow">{r.topic}</p><Lines as="h1" text={r.title} className="t-1" /></div><div className="c9-12 phd-r"><p className="lead">{r.excerpt}</p></div></div></div></header>
    {r.cover_media_id && <div className="wrap"><div className="rv-mask"><Img id={r.cover_media_id} alt={r.title} ratio="ratio-169" eager /></div></div>}
    <section className="sec ivory"><div className="wrap grid"><aside className="c1-4"><p className="label">Updated {String(r.updated_at).slice(0, 10)}</p><Link to="/request-quote" className="link" style={{ marginTop: '1rem' }}>Send a file for checking <Arrow /></Link></aside><div className="c5-12"><Paras text={r.body} className="prose article" /></div></div></section></article>;
}

export function LegalPage({ k }: { k: 'privacy-policy' | 'terms' }) {
  const { head, rest } = usePage(k); const body = rest.find(s => s.id === 'body');
  return <><PageHead head={head} crumbs={[[head?.data.title || '']]} />
    <section className="sec ivory"><div className="wrap grid"><div className="c1-4"><p className="label">Last updated with the website launch. Review with a legal adviser before publishing.</p></div><div className="c5-12">{body && <Paras text={body.data.text} className="prose article" />}</div></div></section></>;
}
