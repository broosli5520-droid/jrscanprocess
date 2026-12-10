/* Shared content model. The admin UI builds its forms from this file and the
   Worker uses the same definitions to whitelist and validate columns, so the
   two can never drift apart. */

export type FieldType =
  | 'text' | 'longtext' | 'slug' | 'int' | 'bool' | 'select' | 'date'
  | 'list'        // JSON string[]
  | 'pairs'       // JSON [{label,value}]
  | 'qa'          // JSON [{q,a}]
  | 'formfields'  // JSON [{key,label,type,options,required}]
  | 'media'       // media id
  | 'medialist'   // JSON media id[]
  | 'slugs';      // JSON slug[] referencing another entity

export interface Field {
  key: string; label: string; type: FieldType;
  required?: boolean; options?: string[]; help?: string; ref?: string; max?: number;
}
export interface Entity {
  table: string; label: string; singular: string; title: string;
  order: string; fields: Field[]; slugFrom?: string; publicFlag?: string;
}

const seo: Field[] = [
  { key: 'seo_title', label: 'SEO title', type: 'text', max: 70, help: 'Shown in Google results and browser tabs. About 60 characters.' },
  { key: 'seo_description', label: 'SEO description', type: 'longtext', max: 170, help: 'About 150 characters.' },
];

export const ENTITIES: Record<string, Entity> = {
  services: {
    table: 'services', label: 'Services', singular: 'Service', title: 'title', order: 'sort, id', slugFrom: 'title', publicFlag: 'published',
    fields: [
      { key: 'title', label: 'Service title', type: 'text', required: true, max: 120 },
      { key: 'slug', label: 'URL slug', type: 'slug', required: true, help: 'Used in /services/your-slug' },
      { key: 'category_id', label: 'Category', type: 'select', ref: 'service_categories' },
      { key: 'summary', label: 'Short summary', type: 'longtext', max: 260 },
      { key: 'body', label: 'Detailed description', type: 'longtext', max: 6000, help: 'Separate paragraphs with a blank line.' },
      { key: 'benefits', label: 'Benefits', type: 'list' },
      { key: 'specs', label: 'Technical specifications', type: 'pairs' },
      { key: 'options', label: 'Available options', type: 'list' },
      { key: 'materials', label: 'Material options (shown in order form)', type: 'list' },
      { key: 'finishes', label: 'Finishing options (shown in order form)', type: 'list' },
      { key: 'file_reqs', label: 'File requirements', type: 'list' },
      { key: 'faqs', label: 'Service FAQs', type: 'qa' },
      { key: 'fields', label: 'Extra order-form fields', type: 'formfields' },
      { key: 'related', label: 'Related services', type: 'slugs', ref: 'services' },
      { key: 'price_from', label: 'Starting price (PKR, optional)', type: 'int', help: 'Leave empty to show “Request a quote”.' },
      { key: 'hero_media_id', label: 'Hero image', type: 'media' },
      { key: 'gallery', label: 'Gallery images', type: 'medialist' },
      { key: 'verified', label: 'Confirmed by JR Scan Process', type: 'bool', help: 'Tick only after the business confirms it offers this service.' },
      { key: 'published', label: 'Published', type: 'bool' },
      { key: 'sort', label: 'Order', type: 'int' },
      ...seo,
    ],
  },
  service_categories: {
    table: 'service_categories', label: 'Service categories', singular: 'Category', title: 'name', order: 'sort, id',
    fields: [{ key: 'name', label: 'Name', type: 'text', required: true, max: 80 }, { key: 'sort', label: 'Order', type: 'int' }],
  },
  projects: {
    table: 'projects', label: 'Portfolio', singular: 'Project', title: 'title', order: 'sort, id', slugFrom: 'title',
    fields: [
      { key: 'title', label: 'Project name', type: 'text', required: true, max: 120 },
      { key: 'slug', label: 'URL slug', type: 'slug', required: true },
      { key: 'category', label: 'Category', type: 'select', options: ['Packaging', 'Labels', 'Cartons', 'Flexible packaging', 'Branding', 'Commercial print'] },
      { key: 'client', label: 'Client name', type: 'text', max: 120 },
      { key: 'client_public', label: 'Client approved publishing their name', type: 'bool' },
      { key: 'brief', label: 'Project brief', type: 'longtext', max: 3000 },
      { key: 'challenge', label: 'Design challenge', type: 'longtext', max: 3000 },
      { key: 'approach', label: 'Creative approach', type: 'longtext', max: 3000 },
      { key: 'production', label: 'Production process', type: 'longtext', max: 3000 },
      { key: 'outcome', label: 'Final outcome', type: 'longtext', max: 3000 },
      { key: 'cover_media_id', label: 'Cover image', type: 'media' },
      { key: 'gallery', label: 'Project photographs', type: 'medialist' },
      { key: 'videos', label: 'Video links (YouTube or Vimeo)', type: 'list' },
      { key: 'services', label: 'Related services', type: 'slugs', ref: 'services' },
      { key: 'featured', label: 'Featured on homepage', type: 'bool' },
      { key: 'demo', label: 'Demonstration content (not real JR work)', type: 'bool' },
      { key: 'status', label: 'Status', type: 'select', options: ['draft', 'published'] },
      { key: 'sort', label: 'Order', type: 'int' },
      ...seo,
    ],
  },
  faqs: {
    table: 'faqs', label: 'FAQs', singular: 'FAQ', title: 'question', order: 'sort, id', publicFlag: 'published',
    fields: [
      { key: 'question', label: 'Question', type: 'text', required: true, max: 240 },
      { key: 'answer', label: 'Answer', type: 'longtext', required: true, max: 3000 },
      { key: 'topic', label: 'Topic', type: 'select', options: ['General', 'Files', 'Orders', 'Plates', 'Design', 'Delivery'] },
      { key: 'published', label: 'Published', type: 'bool' },
      { key: 'sort', label: 'Order', type: 'int' },
    ],
  },
  testimonials: {
    table: 'testimonials', label: 'Testimonials', singular: 'Testimonial', title: 'author', order: 'sort, id',
    fields: [
      { key: 'quote', label: 'Quote', type: 'longtext', required: true, max: 800 },
      { key: 'author', label: 'Person', type: 'text', required: true, max: 120 },
      { key: 'company', label: 'Company', type: 'text', max: 120 },
      { key: 'verified', label: 'Verified real customer (required to show publicly)', type: 'bool' },
      { key: 'published', label: 'Published', type: 'bool' },
      { key: 'sort', label: 'Order', type: 'int' },
    ],
  },
  resources: {
    table: 'resources', label: 'Resources', singular: 'Resource', title: 'title', order: 'sort, id', slugFrom: 'title', publicFlag: 'published',
    fields: [
      { key: 'title', label: 'Title', type: 'text', required: true, max: 140 },
      { key: 'slug', label: 'URL slug', type: 'slug', required: true },
      { key: 'topic', label: 'Topic', type: 'select', options: ['Guide', 'Checklist', 'Glossary', 'News'] },
      { key: 'excerpt', label: 'Excerpt', type: 'longtext', max: 300 },
      { key: 'body', label: 'Article', type: 'longtext', max: 20000, help: 'Blank line = new paragraph. Start a line with “## ” for a heading and “- ” for a bullet.' },
      { key: 'cover_media_id', label: 'Cover image', type: 'media' },
      { key: 'published', label: 'Published', type: 'bool' },
      { key: 'sort', label: 'Order', type: 'int' },
      ...seo,
    ],
  },
};

export const ORDER_STATUSES = ['New Inquiry', 'Under Review', 'Quotation Sent', 'Awaiting Approval', 'Confirmed', 'In Production', 'Ready', 'Completed', 'Cancelled'] as const;
export const PAYMENT_STATUSES = ['Unpaid', 'Advance received', 'Paid in full', 'Refunded'] as const;
export const ROLES = ['owner', 'editor', 'viewer'] as const;
export const UPLOAD_TYPES: Record<string, string[]> = {
  pdf: ['application/pdf'], jpg: ['image/jpeg'], jpeg: ['image/jpeg'], png: ['image/png'], tif: ['image/tiff'], tiff: ['image/tiff'],
  svg: ['image/svg+xml'], ai: ['application/postscript', 'application/pdf', 'application/illustrator'], psd: ['image/vnd.adobe.photoshop', 'application/octet-stream'],
  cdr: ['application/cdr', 'application/coreldraw', 'application/octet-stream'], eps: ['application/postscript'], zip: ['application/zip'],
};
export const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/svg+xml', 'video/mp4', 'video/webm', 'application/pdf'];

/* Page sections the visual page builder can arrange. Each section's data is validated against these keys. */
export interface SectionDef { type: string; label: string; fields: Field[] }
export const SECTION_TYPES: SectionDef[] = [
  { type: 'reviews', label: 'Google reviews', fields: [
    { key: 'eyebrow', label: 'Small label', type: 'text' }, { key: 'title', label: 'Heading', type: 'text' }, { key: 'text', label: 'Short text', type: 'longtext' },
    { key: 'note', label: 'Screenshots and the Google review link are set in Site settings → Google reviews.', type: 'text' }] },
  { type: 'hero3d', label: 'Hero (top of page)', fields: [
    { key: 'media', label: 'Hero background photo', type: 'media', help: 'A wide, high-quality photo of your work or studio (2400 px wide or more).' },
    { key: 'eyebrow', label: 'Small label', type: 'text' }, { key: 'title', label: 'Headline', type: 'text' }, { key: 'text', label: 'Supporting copy', type: 'longtext' },
    { key: 'cta1', label: 'Primary button text', type: 'text' }, { key: 'cta1_href', label: 'Primary button link', type: 'text' },
    { key: 'cta2', label: 'Secondary button text', type: 'text' }, { key: 'cta2_href', label: 'Secondary button link', type: 'text' }] },
  { type: 'intro', label: 'Brand introduction', fields: [{ key: 'media', label: 'Photo', type: 'media' }, { key: 'eyebrow', label: 'Small label', type: 'text' }, { key: 'title', label: 'Statement', type: 'longtext' }, { key: 'text', label: 'Paragraph', type: 'longtext' }] },
  { type: 'services', label: 'Featured services', fields: [{ key: 'eyebrow', label: 'Small label', type: 'text' }, { key: 'title', label: 'Heading', type: 'text' }, { key: 'text', label: 'Intro', type: 'longtext' }] },
  { type: 'portfolio', label: 'Selected projects', fields: [{ key: 'eyebrow', label: 'Small label', type: 'text' }, { key: 'title', label: 'Heading', type: 'text' }] },
  { type: 'separation', label: 'From Artwork to Print (interactive)', fields: [{ key: 'eyebrow', label: 'Small label', type: 'text' }, { key: 'title', label: 'Heading', type: 'text' }, { key: 'text', label: 'Intro', type: 'longtext' }] },
  { type: 'process', label: 'Workflow', fields: [{ key: 'eyebrow', label: 'Small label', type: 'text' }, { key: 'title', label: 'Heading', type: 'text' }, { key: 'steps', label: 'Steps', type: 'pairs' }] },
  { type: 'materials', label: 'Material and print-quality showcase', fields: [{ key: 'eyebrow', label: 'Small label', type: 'text' }, { key: 'title', label: 'Heading', type: 'text' }, { key: 'items', label: 'Materials', type: 'pairs' }] },
  { type: 'industries', label: 'Industries served', fields: [{ key: 'eyebrow', label: 'Small label', type: 'text' }, { key: 'title', label: 'Heading', type: 'text' }, { key: 'items', label: 'Industries', type: 'list' }] },
  { type: 'testimonials', label: 'Testimonials (verified only)', fields: [{ key: 'eyebrow', label: 'Small label', type: 'text' }, { key: 'title', label: 'Heading', type: 'text' }] },
  { type: 'faq', label: 'Frequently asked questions', fields: [{ key: 'eyebrow', label: 'Small label', type: 'text' }, { key: 'title', label: 'Heading', type: 'text' }] },
  { type: 'inquiry', label: 'Project inquiry', fields: [{ key: 'title', label: 'Heading', type: 'text' }, { key: 'text', label: 'Text', type: 'longtext' }, { key: 'cta', label: 'Button text', type: 'text' }] },
  { type: 'richtext', label: 'Text block', fields: [{ key: 'eyebrow', label: 'Small label', type: 'text' }, { key: 'title', label: 'Heading', type: 'text' }, { key: 'text', label: 'Text', type: 'longtext' }] },
  { type: 'image', label: 'Full-width image', fields: [{ key: 'media', label: 'Image', type: 'media' }, { key: 'caption', label: 'Caption', type: 'text' }] },
];
export const PAGE_KEYS = ['home', 'about', 'services', 'portfolio', 'process', 'industries', 'gallery', 'resources', 'faq', 'request-quote', 'order', 'track-order', 'contact', 'privacy-policy', 'terms'] as const;

export const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 80);
