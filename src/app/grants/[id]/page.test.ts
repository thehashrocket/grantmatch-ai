import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getGrantById, ensureGrantDetail } = vi.hoisted(() => ({
	getGrantById: vi.fn(),
	ensureGrantDetail: vi.fn(),
}));

vi.mock('@/lib/db', () => ({ db: {} }));
vi.mock('@/lib/public-grants', () => ({ getGrantById }));
vi.mock('@/server/grants/ensureGrantDetail', () => ({ ensureGrantDetail }));
vi.mock('./GrantDetailsClient', () => ({ default: () => null }));
vi.mock('@/components/grants/GrantDetailsKick', () => ({
	default: () => null,
}));

import GrantDetailsPage from './page';

describe('GrantDetailsPage', () => {
	beforeEach(() => {
		getGrantById.mockReset();
		ensureGrantDetail.mockReset().mockResolvedValue({ fetched: false });
	});

	// The page is public and passes the whole record to the browser, so it must
	// come from the public query, which never reaches bookmarks or matches.
	it('loads only public grant data', async () => {
		getGrantById.mockResolvedValue({
			id: 'grant-1',
			title: 'Grant',
			details: null,
		});

		await GrantDetailsPage({ params: Promise.resolve({ id: 'grant-1' }) });

		expect(getGrantById).toHaveBeenCalledExactlyOnceWith('grant-1');
	});
});
