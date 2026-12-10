import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHead, SectionList } from '../components/Sections';
import { usePage } from '../lib/page';
import { useFetch, useReveal, useSeo } from '../lib/hooks';
import { useStore } from '../lib/store';
import { Arrow, Img, Accordion, Btn, Crumbs, Lines, Paras, WaIcon, DemoNote, Loading } from '../components/ui';
import NotFound from './NotFound';

export function ServicesPage() {
  const { head, rest } = usePage('services'); const { boot } = useStore();
  const { data } = useFetch<any[]>('/api/public/services');
  const cats = boot?.categories || []; const [cat, setCat] = useState<number | null>(null);
  useReveal(data);
  const list = (data || []).filter(s => cat === null || s.category_id === cat);
  return <>
    <PageHead head={head} crumbs={[['Services']]} />
    <section className="sec tight ivory"><div className="wrap">
      <div className="chips filt" role="group" aria-label="Filter services"><button className="chip" aria-pressed={cat === null} onClick={() => setCat(null)}>All</button>{cats.map(c => <button key={c.id} className="chip" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</button>)}</div>
      <div className="svc-list">{list.map((s, i) => (
        <Link key={s.slug} to={`/services/${s.slug}`} className={`svc-row rv ${i % 2 ? 'alt' : ''}`}>
          <div className="svc-img rv-mask"><Img id={s.hero_media_id} alt={s.title} ratio="ratio-43" /></div>
          <div className="svc-txt">
            <span className="label">{cats.find(c => c.id === s.category_id)?.name} · {String(i + 1).padStart(2, '0')}</span>
            <h2 className="t-2">{s.title}</h2><p className="lead">{s.summary}</p>
            <ul className="svc-ben">{s.benefits.slice(0, 3).map((b: string) => <li key={b}>{b}</li>)}</ul>
            <span className="link">{s.price_from ? `From PKR ${s.price_from.toLocaleString()}` : 'Request a quote'} <Arrow /></span>
          </div>
        </Link>))}</div>
    </div></section>
    <SectionList sections={rest} />
  </>;
}

export function ServiceDetail() {
  const { slug } = useParams(); const { data: s, error } = useFetch<any>(`/api/public/services/${slug}`);
  const { addItem, wa } = useStore(); const [added, setAdded] = useState(false);
  useSeo(s ? (s.seo_title || `${s.title} — JR Scan Process`) : undefined, s?.seo_description || s?.summary); useReveal(s);
  if (error?.status === 404) return <NotFound />;
  if (!s) return <div className="phd"><div className="wrap"><Loading /></div></div>;
  const waUrl = wa(`Assalam o Alaikum JR Scan Process, I would like to ask about ${s.title}.`);
  const add = () => { addItem({ service: s.slug, title: s.title, quantity: 1, specs: {} }); setAdded(true); };
  return <>
    <header className="sd-hero dark">
      <div className="wrap"><Crumbs dark items={[['Services', '/services'], [s.title]]} />
        <div className="grid"><div className="c1-7"><Lines as="h1" text={s.title} className="t-hero" /></div>
          <div className="c8-12 sd-r"><p className="lead rv">{s.summary}</p>
            <div className="sd-act rv"><Btn to={`/request-quote?service=${s.slug}`} variant="light" magnetic>Request quotation <Arrow /></Btn>{waUrl && <Btn href={waUrl} variant="ghost"><WaIcon /> Ask on WhatsApp</Btn>}</div>
            <button className="link sd-add" onClick={add} disabled={added}>{added ? 'Added to your project ✓' : '+ Add to project basket'}</button>
            {added && <Link to="/request-quote" className="link">Review project <Arrow /></Link>}
          </div></div>
      </div>
      <div className="sd-img rv-mask"><Img id={s.hero_media_id} alt={`${s.title} — illustrative image`} eager ratio="ratio-169" /></div>
    </header>
    <section className="sec ivory"><div className="wrap grid">
      <div className="c1-5"><p className="eyebrow rv">Overview</p>{s.price_from ? <p className="t-3 rv">From PKR {s.price_from.toLocaleString()}</p> : <p className="t-3 rv">Priced per job — request a quotation.</p>}{!s.verified && <p className="label rv" style={{ marginTop: '1rem' }}>Service details pending confirmation.</p>}</div>
      <div className="c6-12 rv"><Paras text={s.body} className="prose lead-prose" /></div>
    </div></section>
    {s.benefits.length > 0 && <section className="sec tight paper"><div className="wrap"><p className="eyebrow rv">Benefits</p><ol className="ben">{s.benefits.map((b: string, i: number) => <li key={i} className="rv"><span className="label num">{String(i + 1).padStart(2, '0')}</span><p className="t-3">{b}</p></li>)}</ol></div></section>}
    <section className="sec ivory"><div className="wrap grid">
      {s.specs.length > 0 && <div className="c1-6"><p className="eyebrow rv">Technical specifications</p><dl className="specs rv">{s.specs.map((x: any, i: number) => <div key={i}><dt className="label">{x.label}</dt><dd>{x.value}</dd></div>)}</dl></div>}
      <div className="c7-12 sd-lists">
        {s.options.length > 0 && <div className="rv"><p className="eyebrow">Available options</p><ul className="ticks">{s.options.map((o: string) => <li key={o}>{o}</li>)}</ul></div>}
        {s.file_reqs.length > 0 && <div className="rv"><p className="eyebrow">File requirements</p><ul className="ticks">{s.file_reqs.map((o: string) => <li key={o}>{o}</li>)}</ul><Link className="link" to="/resources/preparing-print-ready-files">Print-ready file guide <Arrow /></Link></div>}
      </div>
    </div></section>
    {s.projects.length > 0 && <section className="sec tight paper"><div className="wrap"><p className="eyebrow rv">Related projects</p><div className="rel-p">{s.projects.map((p: any) => <Link key={p.slug} to={`/portfolio/${p.slug}`} className="rv"><Img id={p.cover_media_id} alt={p.title} ratio="ratio-43" /><span className="t-3">{p.title}</span>{p.demo ? <DemoNote>Demonstration</DemoNote> : null}</Link>)}</div></div></section>}
    {s.faqs.length > 0 && <section className="sec ivory"><div className="wrap grid"><div className="c1-5"><p className="eyebrow rv">Questions</p><Lines text={`About ${s.title.toLowerCase()}`} className="t-2" /></div><div className="c6-12"><Accordion items={s.faqs} /></div></div></section>}
    <section className="sec dark"><div className="wrap grid">
      <div className="c1-6"><Lines text="Ready to start?" className="t-1" /><div className="sd-act rv" style={{ marginTop: '2rem' }}><Btn to={`/request-quote?service=${s.slug}`} variant="light">Request quotation <Arrow /></Btn><Btn to={`/order?service=${s.slug}`} variant="ghost">Place an order</Btn></div></div>
      {s.relatedServices.length > 0 && <div className="c8-12"><p className="eyebrow">Related services</p><ul className="rel-s">{s.relatedServices.map((r: any) => <li key={r.slug}><Link to={`/services/${r.slug}`}><span>{r.title}</span><Arrow /></Link></li>)}</ul></div>}
    </div></section>
  </>;
}
