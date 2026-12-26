// aigrantmatch.com redirects to the www host, so canonical and sitemap URLs
// have to use www or they point search engines at a redirect.
export const SITE_URL =
	process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.aigrantmatch.com';
