import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
	process.env.NEXT_PUBLIC_APP_URL = 'https://www.aigrantmatch.com';
	return { getIndexableGrantIds: vi.fn(), getGrantSources: vi.fn() };
});

vi.mock('@/lib/public-grants', () => mocks);

import sitemap from './sitemap';

describe('sitemap', () => {
	beforeEach(() => {
		mocks.getIndexableGrantIds.mockResolvedValue([
			{ id: 'grant-1', updatedAt: new Date('2026-12-26T01:17:00Z') },
		]);
		mocks.getGrantSources.mockResolvedValue(['FEDERAL', 'CALIFORNIA']);
	});

	it('lists open grants on the canonical host', async () => {
		const urls = (await sitemap()).map(({ url }) => url);

		expect(urls).toContain('https://www.aigrantmatch.com/grants/grant-1');
	});

	it('lists only sources that have open grants', async () => {
		const urls = (await sitemap()).map(({ url }) => url);

		expect(urls).toContain('https://www.aigrantmatch.com/grants/source/federal');
		expect(urls).not.toContain('https://www.aigrantmatch.com/grants/source/ohio');
	});
});
