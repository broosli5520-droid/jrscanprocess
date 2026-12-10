import { Loading } from '../components/ui';
import { SectionList } from '../components/Sections';
import { usePage } from '../lib/page';

export default function Home() {
  const { sections, error } = usePage('home');
  if (error) return <section className="phd"><div className="wrap" role="alert"><h1>JR Scan Process</h1><p>Website content is temporarily unavailable. Please try again shortly.</p><button className="btn" onClick={() => location.reload()}>Retry</button></div></section>;
  if (!sections.length) return <section className="hero dark" style={{ minHeight: '100svh' }} aria-busy="true"><Loading /></section>;
  return <SectionList sections={sections} />;
}
