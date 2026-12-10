/**
 * Public origin of the deployment, used for canonical / Open Graph URLs,
 * robots.txt and sitemap.xml. Set SITE_URL in production; on Vercel the
 * production domain is picked up automatically.
 */
export const SITE_URL = (
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
  'http://localhost:3000'
).replace(/\/+$/, '');
