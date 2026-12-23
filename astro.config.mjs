// @ts-check
import { rename, rmdir } from 'node:fs/promises';
import { defineConfig, fontProviders } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import keystatic from '@keystatic/astro';
import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';

// The Keystatic admin UI is server-rendered, which a static build rejects
// without an adapter. With `storage: { kind: 'local' }` it edits the working
// tree directly, so it is a local authoring tool with nothing to do in a
// deployed build — loading it only under `astro dev` keeps `npm run build`
// producing the same fully static site as before.
// Switching keystatic.config.ts to GitHub storage to run the admin on the
// deployed site would mean dropping this gate and adding a server adapter.
const isDevServer = process.argv.includes('dev');

// Astro only writes the root 404 as a bare 404.html; src/pages/de/404.astro
// builds to de/404/index.html. Cloudflare serves the nearest 404.html up the
// tree, so moving the file is all it takes for /de/* misses to get the German page.
/** @type {import('astro').AstroIntegration} */
const germanNotFound = {
  name: 'german-not-found',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      await rename(new URL('de/404/index.html', dir), new URL('de/404.html', dir));
      await rmdir(new URL('de/404/', dir));
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site: 'https://digital-divide.com',
  // English is the default locale and stays unprefixed, so every URL the site
  // has ever had keeps working untouched; German is served from /de/*, built
  // out of src/pages/de/. The locale list is mirrored in src/i18n/config.ts,
  // which is what the templates import — this block only teaches Astro the
  // routing shape (Astro.currentLocale, the sitemap integration below).
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'de'],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  prefetch: {
    prefetchAll: false,
    defaultStrategy: 'hover',
  },
  // The essays archive moved from /blog to /essays so the URL matches the
  // "Essays" label the nav, the footer and the page heading all already used.
  // These keep the old paths alive: any link, feed item or bookmark pointing
  // at /blog still lands on the right page.
  redirects: {
    '/blog': '/essays',
    '/blog/[slug]': '/essays/[slug]',
    '/blog/test-post': '/essays/welcome-to-digital-divide',
    '/essays/test-post': '/essays/welcome-to-digital-divide',
  },
  vite: {
    plugins: [tailwindcss()]
  },
  markdown: {
    processor: unified({
      rehypePlugins: [
        rehypeSlug,
        [
          rehypeAutolinkHeadings,
          {
            behavior: 'wrap',
            properties: {
              className: ['heading-link'],
            },
          },
        ],
      ],
    }),
    shikiConfig: {
      theme: 'github-dark',
      wrap: true,
    },
  },
  // Self-hosted rather than linked from fonts.googleapis.com. Two reasons: the
  // external stylesheet was render-blocking in <head>, and hotlinking Google
  // Fonts leaks reader IPs to Google, which German courts have held to breach
  // GDPR — awkward for a site that ships a privacy policy.
  // The files are committed under src/assets/fonts/ rather than fetched by
  // fontProviders.google() at build time, so a build needs no network access
  // and cannot change when Google re-cuts a family. Each is a variable font
  // (Google's Latin subset, all OFL-licensed), so one file covers a weight range.
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Fraunces',
      cssVariable: '--font-fraunces',
      fallbacks: ['Georgia', 'Times New Roman', 'serif'],
      options: {
        variants: [
          { src: ['./src/assets/fonts/fraunces.woff2'], weight: '400 700', style: 'normal' },
          { src: ['./src/assets/fonts/fraunces-italic.woff2'], weight: '400 700', style: 'italic' },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: 'Lora',
      cssVariable: '--font-lora',
      fallbacks: ['Georgia', 'Times New Roman', 'serif'],
      options: {
        variants: [
          { src: ['./src/assets/fonts/lora.woff2'], weight: '400 600', style: 'normal' },
          { src: ['./src/assets/fonts/lora-italic.woff2'], weight: '400 600', style: 'italic' },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: 'Inter',
      cssVariable: '--font-inter',
      fallbacks: ['system-ui', 'sans-serif'],
      options: {
        variants: [
          { src: ['./src/assets/fonts/inter.woff2'], weight: '400 600', style: 'normal' },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: 'Caveat',
      cssVariable: '--font-caveat',
      fallbacks: ['Segoe Print', 'Bradley Hand', 'cursive'],
      options: {
        variants: [
          { src: ['./src/assets/fonts/caveat.woff2'], weight: '400 700', style: 'normal' },
        ],
      },
    },
  ],
  integrations: [sitemap({
    filter: (page) => {
      // The Keystatic admin UI and its API are private tooling, not content.
      return !page.includes('/moodboard') && !page.includes('/keystatic');
    },
    // Emits <xhtml:link rel="alternate" hreflang> between /foo and /de/foo for
    // every page that exists in both. This pairs purely on the URL shape, so a
    // German essay with no English counterpart gets no bogus alternate — but it
    // also can't see the translationOf links, which is why the per-page
    // hreflang tags in BaseLayout are computed separately rather than derived
    // from here.
    i18n: {
      defaultLocale: 'en',
      locales: { en: 'en-US', de: 'de-DE' },
    },
  }), mdx(), germanNotFound, ...(isDevServer ? [react(), keystatic()] : [])]
});
