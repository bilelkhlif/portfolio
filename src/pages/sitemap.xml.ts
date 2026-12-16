import type { APIRoute } from 'astro';
import { cases } from '../data/cases';

const SITE = 'https://bilelkhlif.github.io/portfolio/';
const routes = ['', 'research/', 'cesbio/', 'onera/', ...cases.map((c) => `projects/${c.slug}/`)];

export const GET: APIRoute = () => {
  const urls = routes.map((r) => `  <url>
    <loc>${SITE}${r}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${SITE}${r}"/>
    <xhtml:link rel="alternate" hreflang="fr" href="${SITE}fr/${r}"/>
  </url>
  <url>
    <loc>${SITE}fr/${r}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${SITE}${r}"/>
    <xhtml:link rel="alternate" hreflang="fr" href="${SITE}fr/${r}"/>
  </url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`, { headers: { 'Content-Type': 'application/xml' } });
};
