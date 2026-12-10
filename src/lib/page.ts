import { useFetch, useReveal, useSeo } from './hooks';
import type { Section } from '../components/Sections';

export function usePage(key: string) {
  const preview = typeof location !== 'undefined' && new URLSearchParams(location.search).get('preview') === '1';
  const { data, error } = useFetch<{ title: string; seo_title: string; seo_description: string; content: { sections: Section[] } }>(`/api/public/page/${key}${preview ? '?preview=1' : ''}`);
  const sections = data?.content?.sections || [];
  const head = sections.find(s => s.id === 'head');
  useSeo(data ? (data.seo_title || `${data.title} — JR Scan Process`) : undefined, data?.seo_description);
  useReveal(data);
  return { page: data, sections, head, rest: sections.filter(s => s.id !== 'head'), error };
}
