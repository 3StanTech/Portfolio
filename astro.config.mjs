import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
// Live Netlify production host (custom subdomain). Override with SITE_URL if needed.
const site = process.env.SITE_URL
  || (vercelUrl ? `https://${vercelUrl}` : 'https://tristandolfo.netlify.app');

export default defineConfig({
  site,
  output: 'static',
  // The styles travel inside each page, so nothing but the HTML stands between a visitor and
  // the first paint (one round trip less on every page; the load-time budget depends on it).
  build: { inlineStylesheets: 'always' },
  integrations: [sitemap()]
});
