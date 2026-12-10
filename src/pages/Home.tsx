import { SectionList } from '../components/Sections';
import { usePage } from '../lib/page';

export default function Home() {
  const { sections } = usePage('home');
  if (!sections.length) return <section className="hero dark" style={{ minHeight: '100svh' }} aria-busy="true" />;
  return <SectionList sections={sections} />;
}
