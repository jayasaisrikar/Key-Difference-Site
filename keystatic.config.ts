import { config, collection, singleton, fields } from '@keystatic/core';

// ---- helpers for the component-built Wire pages ------------------------------------------
const FORMAT = 'Formatting: **bold**, *italic*, ==highlight==, [link text](https://url). Enter = line break.';
const rich = (label: string) => fields.text({ label, multiline: true, description: FORMAT });
const line = (label: string) => fields.text({ label });
const img = (label: string) => fields.object({
  src: fields.text({ label: 'Image URL' }),
  alt: fields.text({ label: 'Alt text (describes the image)' }),
  upload: fields.image({ label: 'Or upload a replacement (overrides URL)', directory: 'public/uploads', publicPath: '/uploads/' }),
}, { label });
const link = (label: string) => fields.object({ label: line('Label'), href: line('Link URL') }, { label });
const logoRow = fields.object({ logos: fields.array(img('Logo'), { label: 'Logos', itemLabel: p => p.fields.alt.value || p.fields.src.value.split('/').pop() || 'Logo' }) }, { label: 'Row' });
const logoRows = (label: string) => fields.array(logoRow, { label: `${label} (3 rows; each row scrolls)`, itemLabel: p => `${p.fields.logos.elements.length} logos` });
const VIDEO = fields.text({ label: 'Video URL (.mp4)' });


const snapshotCollection = (label: string, directory: string) => collection({
  label,
  path: `content/${directory}/*`,
  slugField: 'name',
  format: { data: 'json' },
  columns: ['route', 'title'],
  schema: {
    name: fields.slug({ name: { label: 'Internal entry name (do not rename)' } }),
    route: fields.text({ label: 'Existing URL path (read-only by convention)' }),
    title: fields.text({ label: 'Browser title' }),
    description: fields.text({ label: 'Meta description', multiline: true }),
    sections: fields.array(fields.object({
      id: fields.text({ label: 'Element ID (do not change)' }),
      text: fields.text({ label: 'Visible text', multiline: true }),
    }), { label: 'Text (every heading, paragraph, button and menu label)', itemLabel: p => p.fields.text.value.trim().slice(0, 80) || p.fields.id.value }),
    images: fields.array(fields.object({
      id: fields.text({ label: 'Image ID (do not change)' }),
      src: fields.text({ label: 'Image URL' }),
      alt: fields.text({ label: 'Alt text' }),
      upload: fields.image({ label: 'Replace with uploaded image (overrides URL)', directory: 'public/uploads', publicPath: '/uploads/' }),
    }), { label: 'Images', itemLabel: p => (p.fields.alt.value || p.fields.src.value.split('/').pop() || p.fields.id.value).slice(0, 80) }),
    links: fields.array(fields.object({
      id: fields.text({ label: 'Link ID (do not change)' }),
      label: fields.text({ label: 'Link text (reference only; edit the text in the Text list)' }),
      href: fields.text({ label: 'Link URL' }),
    }), { label: 'Links and buttons', itemLabel: p => `${p.fields.label.value} → ${p.fields.href.value}`.slice(0, 80) }),
  },
});

export default config({
  storage: { kind: 'local' },
  ui: {
    brand: { name: 'KEY Difference' },
    navigation: { 'Newsroom': ['articles'], 'Wire (components)': ['wireHome', 'wireChrome'], 'Imported pages': ['pages', 'releases', 'events'] },
  },
  singletons: {
    wireHome: singleton({
      label: 'Wire home page (/wire/)',
      path: 'content/wire/home',
      format: { data: 'json' },
      schema: {
        seo: fields.object({ title: line('Browser title'), description: fields.text({ label: 'Meta description', multiline: true }) }, { label: 'SEO' }),
        hero: fields.object({ title: rich('Headline'), subtitle: rich('Sub-headline'), body: rich('Intro text'), button: link('Button') }, { label: '1. Hero' }),
        topSites: fields.object({ title: rich('Heading'), body: rich('Text') }, { label: '2. Top sites intro' }),
        publishers: fields.object({ rows: logoRows('Publisher logos'), viewAllLabel: line('"View All" link label (opens the publishers popup)') }, { label: '3. Publisher logo carousels' }),
        trustedBy: fields.object({ title: rich('Heading'), rows: logoRows('Client logos') }, { label: '4. Trusted by' }),
        about: fields.object({ image: img('Illustration'), titleBefore: rich('Heading before logo'), logo: img('Inline logo'), titleAfter: rich('Heading after logo'), body: rich('Text') }, { label: '5. What makes KEY Difference Wire…' }),
        features: fields.object({
          title: rich('Heading'),
          items: fields.array(fields.object({ title: rich('Title'), body: rich('Text'), video: VIDEO }), { label: 'Feature cards', itemLabel: p => p.fields.title.value }),
        }, { label: '6. Platform features' }),
        comparison: fields.object({
          title: rich('Heading'), body: rich('Text'),
          highlight: fields.object({ logo: img('Our logo'), price: line('Our price') }, { label: 'KEY Difference Wire column' }),
          competitors: fields.array(fields.object({ name: line('Name'), price: line('Price') }), { label: 'Competitor columns', itemLabel: p => p.fields.name.value }),
          rows: fields.array(fields.object({
            label: line('Row label'),
            heading: fields.checkbox({ label: 'Section heading row (spans the whole table)' }),
            highlight: line('KEY Difference Wire value'),
            values: fields.array(line('Value'), { label: 'Competitor values (same order as columns)', itemLabel: p => p.value }),
          }), { label: 'Rows — values: "yes" = ✓, "no" = ✗, "!text" = red text', itemLabel: p => p.fields.label.value }),
          viewMoreLabel: line('"View more" button label'),
        }, { label: '7. Comparison table' }),
        steps: fields.object({
          title: rich('Heading'), image: img('Illustration'), button: link('Button'),
          items: fields.array(fields.object({ title: rich('Title'), body: rich('Text') }), { label: 'Steps (numbered automatically)', itemLabel: p => p.fields.title.value }),
        }, { label: '8. Three easy steps' }),
        successStories: fields.object({
          title: rich('Heading'),
          items: fields.array(fields.object({ title: line('Title'), body: fields.text({ label: 'Summary', multiline: true }), buttonLabel: line('Button label'), href: line('Case study URL'), image: img('Image') }), { label: 'Stories', itemLabel: p => p.fields.title.value }),
          showMore: link('"Show more" button'),
        }, { label: '9. Success stories' }),
        testimonials: fields.object({
          title: rich('Heading'),
          items: fields.array(fields.object({ text: fields.text({ label: 'Quote', multiline: true }), name: line('Name'), role: line('Role / company'), image: img('Photo or logo') }), { label: 'Testimonials', itemLabel: p => p.fields.name.value }),
        }, { label: '10. Testimonials' }),
        faq: fields.object({
          title: rich('Heading'),
          items: fields.array(fields.object({ question: line('Question'), answer: rich('Answer') }), { label: 'Questions', itemLabel: p => p.fields.question.value }),
          viewMoreLabel: line('"View more" button label'),
        }, { label: '11. FAQs' }),
      },
    }),
    wireChrome: singleton({
      label: 'Wire header, footer & popups',
      path: 'content/wire/chrome',
      format: { data: 'json' },
      schema: {
        logo: img('Wire logo'), mainSiteLogo: img('"Back to main site" logo (desktop)'), mobileMainSiteLogo: img('"Back to main site" logo (mobile menu)'), menuIcon: img('Mobile menu icon'),
        nav: fields.array(link('Menu item'), { label: 'Menu (header + footer)', itemLabel: p => `${p.fields.label.value} → ${p.fields.href.value}` }),
        cta: link('Header button'),
        backToMainLabel: line('"Back to Main" label (mobile menu)'),
        socials: fields.array(fields.object({
          icon: fields.select({ label: 'Icon', options: [{ label: 'X / Twitter', value: 'x' }, { label: 'Telegram', value: 'telegram' }, { label: 'LinkedIn', value: 'linkedin' }, { label: 'Instagram', value: 'instagram' }, { label: 'Email', value: 'email' }, { label: 'Generic link', value: 'link' }], defaultValue: 'link' }),
          href: line('URL (use mailto:you@example.com for email)'),
        }), { label: 'Social links (footer)', itemLabel: p => `${p.fields.icon.value}: ${p.fields.href.value}` }),
        address: fields.object({ text: rich('Address'), href: line('Map link') }, { label: 'Address (footer)' }),
        copyright: line('Copyright line (the year updates automatically)'),
        legal: fields.array(link('Link'), { label: 'Legal links (footer, max 2)', itemLabel: p => p.fields.label.value }),
        sitesPopup: fields.object({
          title: line('Heading'),
          sites: fields.array(fields.object({ name: line('Name'), url: line('URL') }), { label: 'Publications', itemLabel: p => p.fields.name.value }),
        }, { label: '"View All" publishers popup' }),
        aboutPopup: fields.object({ title: line('Heading'), body: fields.text({ label: 'Text', multiline: true, description: FORMAT + ' Blank line = new paragraph.' }) }, { label: '"About" popup' }),
      },
    }),
  },
  collections: {
    articles: collection({
      label: 'Newsroom articles (write new)',
      path: 'content/articles/*',
      slugField: 'title',
      format: { contentField: 'body' },
      entryLayout: 'content',
      columns: ['title', 'date'],
      schema: {
        title: fields.slug({ name: { label: 'Headline' }, slug: { label: 'URL slug', description: 'Article URL: /newsroom/<slug>/' } }),
        date: fields.date({ label: 'Publish date', defaultValue: { kind: 'today' }, validation: { isRequired: true } }),
        location: fields.text({ label: 'Location (dateline)', defaultValue: 'Dubai, UAE' }),
        source: fields.text({ label: 'Byline', defaultValue: 'KEY Difference Wire' }),
        image: fields.image({ label: 'Featured image', directory: 'public/uploads/articles', publicPath: '/uploads/articles/', validation: { isRequired: true } }),
        description: fields.text({ label: 'SEO description', multiline: true }),
        draft: fields.checkbox({ label: 'Draft (hidden from the site)', defaultValue: false }),
        body: fields.markdoc({ label: 'Article', options: { image: { directory: 'public/uploads/articles', publicPath: '/uploads/articles/' } } }),
      },
    }),
    pages: snapshotCollection('Corporate and Wire pages', 'pages'),
    releases: snapshotCollection('Imported press releases', 'press-releases'),
    events: snapshotCollection('Imported event pages', 'events'),
  },
});
