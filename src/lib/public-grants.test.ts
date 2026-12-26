import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
	process.env.DATABASE_URL =
		process.env.DATABASE_URL ?? 'postgres://user:pass@localhost:5432/testdb';

	const grantFindMany = vi.fn();
	const grantCount = vi.fn();
	const grantGroupBy = vi.fn();
	const grantFindUnique = vi.fn();

	return { grantFindMany, grantCount, grantGroupBy, grantFindUnique };
});

vi.mock('@/lib/db', () => ({
	db: {
		grant: {
			findMany: mocks.grantFindMany,
			count: mocks.grantCount,
			groupBy: mocks.grantGroupBy,
			findUnique: mocks.grantFindUnique,
		},
	},
}));

import {
	getGrantById,
	getGrantSources,
	getIndexableGrantIds,
	getPublicGrants,
} from './public-grants';

afterEach(() => {
	vi.clearAllMocks();
});

describe('getPublicGrants', () => {
	it('returns grants, total, page, limit, totalPages', async () => {
		const fakeGrants = [{ id: 'g1', title: 'Grant 1' }];
		mocks.grantFindMany.mockResolvedValue(fakeGrants);
		mocks.grantCount.mockResolvedValue(1);

		const result = await getPublicGrants({});

		expect(result.grants).toEqual(fakeGrants);
		expect(result.total).toBe(1);
		expect(result.page).toBe(1);
		expect(result.totalPages).toBe(1);
	});

	it('filters by source when provided', async () => {
		mocks.grantFindMany.mockResolvedValue([]);
		mocks.grantCount.mockResolvedValue(0);

		await getPublicGrants({ source: 'FEDERAL' });

		const whereArg = mocks.grantFindMany.mock.calls.at(-1)?.[0]?.where;
		expect(whereArg?.source).toBe('FEDERAL');
	});

	it('does not add source filter when omitted', async () => {
		mocks.grantFindMany.mockResolvedValue([]);
		mocks.grantCount.mockResolvedValue(0);

		await getPublicGrants({});

		const whereArg = mocks.grantFindMany.mock.calls.at(-1)?.[0]?.where;
		expect(whereArg?.source).toBeUndefined();
	});

	it('calculates skip correctly for page 2', async () => {
		mocks.grantFindMany.mockResolvedValue([]);
		mocks.grantCount.mockResolvedValue(50);

		await getPublicGrants({ page: 2, limit: 10 });

		const args = mocks.grantFindMany.mock.calls.at(-1)?.[0];
		expect(args?.skip).toBe(10);
		expect(args?.take).toBe(10);
	});

	it('lists the soonest deadline first and grants without one last', async () => {
		mocks.grantFindMany.mockResolvedValue([]);
		mocks.grantCount.mockResolvedValue(0);

		await getPublicGrants({});

		const { orderBy } = mocks.grantFindMany.mock.calls.at(-1)?.[0] ?? {};
		expect(orderBy?.[0]).toEqual({ deadline: { sort: 'asc', nulls: 'last' } });
	});

	it('breaks ties on newest, then on the unique id, so pages stay stable', async () => {
		mocks.grantFindMany.mockResolvedValue([]);
		mocks.grantCount.mockResolvedValue(0);

		await getPublicGrants({ page: 2 });

		const { orderBy } = mocks.grantFindMany.mock.calls.at(-1)?.[0] ?? {};
		expect(orderBy?.slice(1)).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
	});

	it('uses the same order on a single-source list', async () => {
		mocks.grantFindMany.mockResolvedValue([]);
		mocks.grantCount.mockResolvedValue(0);

		await getPublicGrants({});
		await getPublicGrants({ source: 'CALIFORNIA' });

		const [all, bySource] = mocks.grantFindMany.mock.calls.map(
			([args]) => args.orderBy,
		);
		expect(bySource).toEqual(all);
	});

	it('computes totalPages correctly', async () => {
		mocks.grantFindMany.mockResolvedValue([]);
		mocks.grantCount.mockResolvedValue(25);

		const result = await getPublicGrants({ limit: 10 });

		expect(result.totalPages).toBe(3);
	});

	it('excludes CLOSED grants via where clause', async () => {
		mocks.grantFindMany.mockResolvedValue([]);
		mocks.grantCount.mockResolvedValue(0);

		await getPublicGrants({});

		const whereArg = mocks.grantFindMany.mock.calls.at(-1)?.[0]?.where;
		expect(whereArg?.status?.not).toBe('CLOSED');
		expect(whereArg?.AND).toContainEqual({
			OR: [{ deadlineType: null }, { deadlineType: { not: 'CLOSED' } }],
		});
	});

	it('selects no bookmark, organization or score data', async () => {
		mocks.grantFindMany.mockResolvedValue([]);
		mocks.grantCount.mockResolvedValue(0);

		await getPublicGrants({});

		const selected = Object.keys(
			mocks.grantFindMany.mock.calls.at(-1)?.[0]?.select ?? {},
		);
		expect(selected).toContain('title');
		for (const field of ['bookmarks', 'grantMatches', 'fitScore']) {
			expect(selected).not.toContain(field);
		}
	});
});

describe('getGrantById', () => {
	it('returns grant with details when found', async () => {
		const fakeGrant = { id: 'g1', details: { description: 'desc' } };
		mocks.grantFindUnique.mockResolvedValue(fakeGrant);

		const result = await getGrantById('g1');

		expect(result).toEqual(fakeGrant);
		expect(mocks.grantFindUnique.mock.calls.at(-1)?.[0]?.where?.id).toBe('g1');
	});

	it('returns null when grant not found', async () => {
		mocks.grantFindUnique.mockResolvedValue(null);

		const result = await getGrantById('nonexistent');

		expect(result).toBeNull();
	});
});

describe('getIndexableGrantIds', () => {
	it('returns id and updatedAt fields', async () => {
		const fakeIds = [
			{ id: 'g1', updatedAt: new Date() },
			{ id: 'g2', updatedAt: new Date() },
		];
		mocks.grantFindMany.mockResolvedValue(fakeIds);

		const result = await getIndexableGrantIds();

		expect(result).toEqual(fakeIds);
	});

	it('excludes CLOSED grants', async () => {
		mocks.grantFindMany.mockResolvedValue([]);

		await getIndexableGrantIds();

		const whereArg = mocks.grantFindMany.mock.calls.at(-1)?.[0]?.where;
		expect(whereArg?.status?.not).toBe('CLOSED');
	});
});

describe('getGrantSources', () => {
	it('maps groupBy results to source strings', async () => {
		mocks.grantGroupBy.mockResolvedValue([
			{ source: 'FEDERAL' },
			{ source: 'CALIFORNIA' },
		]);

		const result = await getGrantSources();

		expect(result).toEqual(['FEDERAL', 'CALIFORNIA']);
	});

	it('returns empty array when no sources', async () => {
		mocks.grantGroupBy.mockResolvedValue([]);

		const result = await getGrantSources();

		expect(result).toEqual([]);
	});
});
