import { beforeEach, describe, expect, it, vi } from 'vitest';

const { findUnique, ensureGrantDetail } = vi.hoisted(() => ({
	findUnique: vi.fn(),
	ensureGrantDetail: vi.fn(),
}));

vi.mock('@/lib/db', () => ({ db: { grant: { findUnique } } }));
vi.mock('@/server/grants/ensureGrantDetail', () => ({ ensureGrantDetail }));
vi.mock('./GrantDetailsClient', () => ({ default: () => null }));
vi.mock('@/components/grants/GrantDetailsKick', () => ({
	default: () => null,
}));

import GrantDetailsPage from './page';

describe('GrantDetailsPage', () => {
	beforeEach(() => {
		findUnique.mockReset();
		ensureGrantDetail.mockReset().mockResolvedValue({ fetched: false });
	});

	// The page is public and passes the whole record to the browser, so the
	// query must never reach bookmarks or organization matches.
	it('loads only public grant data', async () => {
		findUnique.mockResolvedValue({ id: 'grant-1', title: 'Grant', details: null });

		await GrantDetailsPage({ params: Promise.resolve({ id: 'grant-1' }) });

		expect(findUnique).toHaveBeenCalledWith({
			where: { id: 'grant-1' },
			include: { details: true, attachments: true },
		});
	});
});
