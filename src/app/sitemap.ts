import type { MetadataRoute } from 'next';
import { getGrantSources, getIndexableGrantIds } from '@/lib/public-grants';
import { SITE_URL } from '@/lib/seo/site-url';

// Without this the sitemap is built once per deploy and never picks up the
// nightly grant syncs.
export const revalidate = 86400;

const STATIC_ROUTES = ['/', '/about', '/grants', '/privacy', '/terms', '/contact'];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
	const [grantIds, sources] = await Promise.all([
		getIndexableGrantIds(),
		getGrantSources(),
	]);

	const staticEntries: MetadataRoute.Sitemap = STATIC_ROUTES.map((route) => ({
		url: new URL(route, SITE_URL).toString(),
		lastModified: new Date(),
		changeFrequency: 'weekly',
		priority: route === '/' ? 1.0 : 0.7,
	}));

	const sourceEntries: MetadataRoute.Sitemap = sources.map((source) => ({
		url: new URL(
			`/grants/source/${source.toLowerCase()}`,
			SITE_URL,
		).toString(),
		lastModified: new Date(),
		changeFrequency: 'daily' as const,
		priority: 0.8,
	}));

	const grantEntries: MetadataRoute.Sitemap = grantIds.map(({ id, updatedAt }) => ({
		url: new URL(`/grants/${id}`, SITE_URL).toString(),
		lastModified: updatedAt,
		changeFrequency: 'weekly' as const,
		priority: 0.6,
	}));

	return [...staticEntries, ...sourceEntries, ...grantEntries];
}
