import { SqlQueryError } from '@prisma/orm-family-sql/errors';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { $Enums, type PrismaClient } from '@/prisma/generated/client';
import type { BookmarkListFilters } from '@/server/bookmarks/queries';
import { bookmarkRouter } from './bookmark';

vi.hoisted(() => {
	process.env.DATABASE_URL =
		process.env.DATABASE_URL ?? 'postgres://user:pass@localhost:5432/testdb';
	process.env.NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET ?? 'test-secret';
	process.env.GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? 'test-client';
	process.env.GOOGLE_CLIENT_SECRET =
		process.env.GOOGLE_CLIENT_SECRET ?? 'test-secret';
});

type TestBookmark = {
	id: string;
	userId: string;
	grantId: string;
	status: $Enums.BookmarkStatus;
	note: string | null;
	tags: string[];
	createdAt: Date;
	updatedAt: Date;
};

type TestGrant = {
	id: string;
	status: $Enums.GrantStatus;
	title: string;
	url: string;
	sourceRecordId?: string;
	deadline: Date | null;
	deadlineType: $Enums.GrantDeadlineType | null;
	source: $Enums.GrantSource;
	purpose: string | null;
	estimatedTotalFunding: bigint | null;
	awardFloor: bigint | null;
	awardCeiling: bigint | null;
	eligibleApplicants: string | null;
	eligibleGeographies: string | null;
	fitScore: number | null;
	fitScoreVersion: number | null;
	fitScoreComputedAt: Date | null;
	closedAt: Date | null;
	detailsStatus: $Enums.GrantDetailsStatus;
	detailsFetchedAt: Date | null;
};

const state = vi.hoisted(() => ({
	bookmarks: [] as TestBookmark[],
	grants: [] as TestGrant[],
	listFilters: null as BookmarkListFilters | null,
	createError: null as Error | null,
	removedMeanwhile: false,
}));

// The SQL has its own tests in src/server/bookmarks. Here the queries and
// changes work on a store in memory.
vi.mock('@/server/bookmarks/queries', () => {
	const ofUser = (userId: string) =>
		state.bookmarks.filter((bookmark) => bookmark.userId === userId);
	const grantOf = (bookmark: TestBookmark) =>
		state.grants.find((grant) => grant.id === bookmark.grantId) ?? null;
	const query = <T>(rows: T[]) => ({ all: async () => rows });

	return {
		bookmarkListQuery: (userId: string, filters: BookmarkListFilters) => {
			state.listFilters = filters;
			return query(
				ofUser(userId).map((bookmark) => ({
					...bookmark,
					grant: grantOf(bookmark),
				})),
			);
		},
		bookmarkStatusesQuery: (userId: string, grantIds: string[]) =>
			query(ofUser(userId).filter((b) => grantIds.includes(b.grantId))),
		bookmarkTagsQuery: (userId: string) => query(ofUser(userId)),
		bookmarksByIdQuery: (userId: string, ids: string[]) =>
			query(ofUser(userId).filter((b) => ids.includes(b.id))),
		toTagList: (tags: string[] | null) => tags ?? [],
		countClosedBookmarks: async (userId: string) =>
			ofUser(userId).filter(
				(b) => grantOf(b)?.status === $Enums.GrantStatus.CLOSED,
			).length,
	};
});

vi.mock('@/server/grants/match/queries', () => ({
	grantMatchesQuery: () => ({ all: async () => [] }),
}));

vi.mock('@/server/bookmarks/mutations', () => {
	const ofUser = (userId: string) =>
		state.bookmarks.filter((bookmark) => bookmark.userId === userId);
	const remove = (bookmarks: TestBookmark[]) => {
		for (const bookmark of bookmarks) {
			state.bookmarks.splice(state.bookmarks.indexOf(bookmark), 1);
		}
		return bookmarks.length;
	};

	return {
		findBookmark: async (
			userId: string,
			by: { id?: string; grantId?: string },
		) =>
			ofUser(userId).find((b) =>
				by.id ? b.id === by.id : b.grantId === by.grantId,
			) ?? null,
		countBookmarks: async (userId: string) => ofUser(userId).length,
		createBookmark: async (
			userId: string,
			data: Pick<TestBookmark, 'grantId' | 'status'> & Partial<TestBookmark>,
		) => {
			if (state.createError) throw state.createError;
			const bookmark: TestBookmark = {
				id: `bm-${state.bookmarks.length + 1}`,
				userId,
				note: null,
				tags: [],
				createdAt: new Date(),
				updatedAt: new Date(),
				...data,
			};
			state.bookmarks.push(bookmark);
			return bookmark;
		},
		updateBookmark: async (
			userId: string,
			id: string,
			changes: Partial<TestBookmark>,
		) => {
			const bookmark = ofUser(userId).find((b) => b.id === id);
			if (!bookmark || state.removedMeanwhile) return null;
			return Object.assign(bookmark, changes, { updatedAt: new Date() });
		},
		setBookmarksStatus: async (
			userId: string,
			ids: string[],
			status: $Enums.BookmarkStatus,
		) => {
			for (const bookmark of ofUser(userId)) {
				if (ids.includes(bookmark.id)) bookmark.status = status;
			}
		},
		deleteBookmarks: async (userId: string, ids: string[]) =>
			remove(ofUser(userId).filter((b) => ids.includes(b.id))),
		deleteClosedBookmarks: async (userId: string) =>
			remove(
				ofUser(userId).filter((b) =>
					state.grants.some(
						(grant) =>
							grant.id === b.grantId &&
							grant.status === $Enums.GrantStatus.CLOSED,
					),
				),
			),
	};
});

const resetState = () => {
	state.bookmarks.length = 0;
	state.grants.length = 0;
	state.listFilters = null;
	state.createError = null;
	state.removedMeanwhile = false;
};

const addGrant = (
	id: string,
	status: $Enums.GrantStatus = $Enums.GrantStatus.OPEN,
) => {
	state.grants.push({
		id,
		status,
		title: `Grant ${id}`,
		url: 'https://example.com',
		deadline: null,
		deadlineType: null,
		source: $Enums.GrantSource.CALIFORNIA,
		purpose: null,
		estimatedTotalFunding: null,
		awardFloor: null,
		awardCeiling: null,
		eligibleApplicants: null,
		eligibleGeographies: null,
		fitScore: null,
		fitScoreVersion: 1,
		fitScoreComputedAt: null,
		closedAt: null,
		detailsStatus: $Enums.GrantDetailsStatus.UNKNOWN,
		detailsFetchedAt: null,
	});
};

const createCaller = (userId = 'user-1') =>
	bookmarkRouter.createCaller({
		session: { userId, role: 'USER', organizationId: null },
		headers: new Headers(),
		prisma: {} as PrismaClient,
	});

describe('bookmarkRouter', () => {
	beforeEach(() => {
		resetState();
	});

	it('creates and deletes a bookmark when toggled', async () => {
		addGrant('grant-1');
		const caller = createCaller();

		const created = await caller.toggle({ grantId: 'grant-1' });
		expect(created.isBookmarked).toBe(true);
		expect(state.bookmarks).toHaveLength(1);
		expect(state.bookmarks[0]?.status).toBe($Enums.BookmarkStatus.INTERESTED);

		const deleted = await caller.toggle({ grantId: 'grant-1' });
		expect(deleted.isBookmarked).toBe(false);
		expect(state.bookmarks).toHaveLength(0);
	});

	it('enforces a 100-bookmark limit', async () => {
		addGrant('grant-limit');
		for (let i = 0; i < 100; i++) {
			const grantId = `grant-${i}`;
			addGrant(grantId);
			state.bookmarks.push({
				id: `bm-${i}`,
				userId: 'user-1',
				grantId,
				status: $Enums.BookmarkStatus.INTERESTED,
				note: null,
				tags: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			});
		}

		const caller = createCaller();
		await expect(caller.toggle({ grantId: 'grant-limit' })).rejects.toThrow(
			/BOOKMARK_LIMIT_REACHED/,
		);
	});

	it('removes only closed grant bookmarks', async () => {
		addGrant('open', $Enums.GrantStatus.OPEN);
		addGrant('closed-1', $Enums.GrantStatus.CLOSED);
		addGrant('closed-2', $Enums.GrantStatus.CLOSED);

		state.bookmarks.push(
			{
				id: 'bm-1',
				userId: 'user-1',
				grantId: 'open',
				status: $Enums.BookmarkStatus.INTERESTED,
				note: null,
				tags: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			},
			{
				id: 'bm-2',
				userId: 'user-1',
				grantId: 'closed-1',
				status: $Enums.BookmarkStatus.APPLIED,
				note: null,
				tags: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			},
			{
				id: 'bm-3',
				userId: 'user-1',
				grantId: 'closed-2',
				status: $Enums.BookmarkStatus.NOT_FOR_US,
				note: null,
				tags: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			},
		);

		const caller = createCaller();
		const result = await caller.removeClosed();
		expect(result.removedCount).toBe(2);
		expect(state.bookmarks).toHaveLength(1);
		expect(state.bookmarks[0]?.grantId).toBe('open');
	});

	it('creates bookmark with tags and note via updateMeta', async () => {
		addGrant('grant-meta', $Enums.GrantStatus.OPEN);
		const caller = createCaller();

		const result = await caller.updateMeta({
			grantId: 'grant-meta',
			note: 'Test note',
			tags: ['Education', '  STEM  '],
		});

		expect(result.isBookmarked).toBe(true);
		expect(result.status).toBe($Enums.BookmarkStatus.INTERESTED);
		expect(result.note).toBe('Test note');
		expect(result.tags).toEqual(['education', 'stem']);
	});

	it('normalizes and dedupes tags, enforcing limit', async () => {
		addGrant('grant-tags', $Enums.GrantStatus.OPEN);
		const caller = createCaller();

		await caller.updateMeta({
			grantId: 'grant-tags',
			tags: ['One', 'one', 'Two', 'Three'],
		});

		expect(state.bookmarks[0]?.tags).toEqual(['one', 'two', 'three']);

		const tooMany = Array.from({ length: 11 }, (_, i) => `tag-${i}`);
		await expect(
			caller.updateMeta({ grantId: 'grant-tags', tags: tooMany }),
		).rejects.toThrow();
	});

	it('enforces bookmark limit when creating via updateMeta', async () => {
		for (let i = 0; i < 100; i++) {
			const grantId = `limit-${i}`;
			addGrant(grantId);
			state.bookmarks.push({
				id: `bm-limit-${i}`,
				userId: 'user-1',
				grantId,
				status: $Enums.BookmarkStatus.INTERESTED,
				note: null,
				tags: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			});
		}

		addGrant('over-limit');
		const caller = createCaller();
		await expect(
			caller.updateMeta({ grantId: 'over-limit', tags: ['test'] }),
		).rejects.toThrow(/BOOKMARK_LIMIT_REACHED/);
	});

	it('rejects notes longer than 2000 characters', async () => {
		addGrant('grant-note', $Enums.GrantStatus.OPEN);
		const caller = createCaller();
		const longNote = 'x'.repeat(2001);
		await expect(
			caller.updateMeta({ grantId: 'grant-note', note: longNote }),
		).rejects.toThrow();
	});

	it('adds and removes tags via tag mutations', async () => {
		addGrant('grant-tags', $Enums.GrantStatus.OPEN);
		state.bookmarks.push({
			id: 'bm-tags',
			userId: 'user-1',
			grantId: 'grant-tags',
			status: $Enums.BookmarkStatus.INTERESTED,
			note: null,
			tags: ['initial'],
			createdAt: new Date(),
			updatedAt: new Date(),
		});

		const caller = createCaller();
		const added = await caller.addTag({
			bookmarkId: 'bm-tags',
			tag: '  New Tag ',
		});
		expect(added.tags).toEqual(['initial', 'new tag']);

		const removed = await caller.removeTag({
			bookmarkId: 'bm-tags',
			tag: 'Initial',
		});
		expect(removed.tags).toEqual(['new tag']);
	});

	it('passes normalized tag filters to the query', async () => {
		const caller = createCaller();

		await caller.list({
			filters: { tagsAny: [' STEM '], tagsAll: ['Education', 'education'] },
		});

		expect(state.listFilters).toMatchObject({
			tagsAny: ['stem'],
			tagsAll: ['education'],
		});
	});

	it('passes the deadline type on to the grant card', async () => {
		addGrant('ongoing');
		state.grants[0].deadlineType = $Enums.GrantDeadlineType.ONGOING;
		const caller = createCaller();
		await caller.toggle({ grantId: 'ongoing' });

		const { items } = await caller.list({});

		expect(items[0]?.grant.deadlineType).toBe('ONGOING');
	});

	it('links federal grants by Grants.gov ID, whatever address is saved', async () => {
		addGrant('federal');
		Object.assign(state.grants[0], {
			source: $Enums.GrantSource.FEDERAL,
			sourceRecordId: '361474',
			url: 'https://www.grants.gov/search-results-detail/RUS-26-01-DLT',
		});
		const caller = createCaller();
		await caller.toggle({ grantId: 'federal' });

		const { items } = await caller.list({});

		expect(items[0]?.grant.url).toBe(
			'https://www.grants.gov/search-results-detail/361474',
		);
	});

	it('filters bookmarks by note presence', async () => {
		addGrant('note-a', $Enums.GrantStatus.OPEN);
		addGrant('note-b', $Enums.GrantStatus.OPEN);
		addGrant('note-c', $Enums.GrantStatus.OPEN);
		state.bookmarks.push(
			{
				id: 'bm-note-a',
				userId: 'user-1',
				grantId: 'note-a',
				status: $Enums.BookmarkStatus.INTERESTED,
				note: 'Has note',
				tags: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			},
			{
				id: 'bm-note-b',
				userId: 'user-1',
				grantId: 'note-b',
				status: $Enums.BookmarkStatus.INTERESTED,
				note: '',
				tags: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			},
			{
				id: 'bm-note-c',
				userId: 'user-1',
				grantId: 'note-c',
				status: $Enums.BookmarkStatus.INTERESTED,
				note: null,
				tags: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			},
		);

		const caller = createCaller();
		const hasNotes = await caller.list({ filters: { hasNote: true } });
		expect(hasNotes.items).toHaveLength(1);
		expect(hasNotes.items[0]?.id).toBe('bm-note-a');

		const noNotes = await caller.list({ filters: { hasNote: false } });
		expect(noNotes.items).toHaveLength(2);
	});

	it('bulk updates status and tags', async () => {
		addGrant('bulk-a', $Enums.GrantStatus.OPEN);
		addGrant('bulk-b', $Enums.GrantStatus.OPEN);
		state.bookmarks.push(
			{
				id: 'bm-bulk-a',
				userId: 'user-1',
				grantId: 'bulk-a',
				status: $Enums.BookmarkStatus.INTERESTED,
				note: null,
				tags: ['alpha'],
				createdAt: new Date(),
				updatedAt: new Date(),
			},
			{
				id: 'bm-bulk-b',
				userId: 'user-1',
				grantId: 'bulk-b',
				status: $Enums.BookmarkStatus.INTERESTED,
				note: null,
				tags: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			},
		);

		const caller = createCaller();
		const result = await caller.bulkUpdate({
			ids: ['bm-bulk-a', 'bm-bulk-b'],
			setStatus: $Enums.BookmarkStatus.APPLIED,
			addTags: ['Review'],
		});

		expect(result.updatedCount).toBe(2);
		expect(state.bookmarks[0]?.status).toBe($Enums.BookmarkStatus.APPLIED);
		expect(state.bookmarks[1]?.status).toBe($Enums.BookmarkStatus.APPLIED);
		expect(state.bookmarks[0]?.tags).toEqual(['alpha', 'review']);
		expect(state.bookmarks[1]?.tags).toEqual(['review']);
	});

	it('bulk removes bookmarks', async () => {
		addGrant('bulk-remove', $Enums.GrantStatus.OPEN);
		state.bookmarks.push({
			id: 'bm-bulk-remove',
			userId: 'user-1',
			grantId: 'bulk-remove',
			status: $Enums.BookmarkStatus.INTERESTED,
			note: null,
			tags: [],
			createdAt: new Date(),
			updatedAt: new Date(),
		});

		const caller = createCaller();
		const result = await caller.bulkUpdate({
			ids: ['bm-bulk-remove'],
			remove: true,
		});

		expect(result.removedCount).toBe(1);
		expect(state.bookmarks).toHaveLength(0);
	});

	it('keeps one user out of the bookmarks of another', async () => {
		addGrant('shared', $Enums.GrantStatus.CLOSED);
		await createCaller('user-1').updateMeta({
			grantId: 'shared',
			tags: ['private'],
		});
		const other = createCaller('user-2');

		expect((await other.list({})).items).toEqual([]);
		expect(await other.statusMap({ grantIds: ['shared'] })).toEqual({});
		expect(await other.getMyTags()).toEqual([]);
		expect(await other.closedSummary()).toEqual({ closedCount: 0 });
	});

	it('reads a bookmark with NULL tags as having none', async () => {
		addGrant('untagged');
		const caller = createCaller();
		await caller.toggle({ grantId: 'untagged' });
		Object.assign(state.bookmarks[0], { tags: null });

		expect((await caller.list({})).items[0]?.tags).toEqual([]);
		expect(
			(await caller.statusMap({ grantIds: ['untagged'] })).untagged?.tags,
		).toEqual([]);
		expect(await caller.getMyTags()).toEqual([]);
	});

	it('counts tags and lists the most recently used first', async () => {
		addGrant('a');
		addGrant('b');
		const caller = createCaller();
		await caller.updateMeta({ grantId: 'a', tags: ['old', 'both'] });
		await caller.updateMeta({ grantId: 'b', tags: ['both'] });
		state.bookmarks[0].updatedAt = new Date('2026-01-01T00:00:00Z');
		state.bookmarks[1].updatedAt = new Date('2026-02-01T00:00:00Z');

		expect(
			(await caller.getMyTags()).map(({ tag, count }) => [tag, count]),
		).toEqual([
			['both', 2],
			['old', 1],
		]);
	});

	it('treats a bookmark saved twice at once as saved', async () => {
		addGrant('double');
		state.createError = new SqlQueryError('duplicate key', {
			sqlState: '23505',
		});

		expect(await createCaller().toggle({ grantId: 'double' })).toEqual({
			isBookmarked: true,
			status: 'INTERESTED',
		});
	});

	it('reports other failures to save', async () => {
		state.createError = new SqlQueryError('no such grant', {
			sqlState: '23503',
		});

		await expect(createCaller().toggle({ grantId: 'missing' })).rejects.toThrow(
			'no such grant',
		);
	});

	it('says so when the bookmark was removed before the change', async () => {
		addGrant('gone');
		const caller = createCaller();
		await caller.toggle({ grantId: 'gone' });
		state.removedMeanwhile = true;

		await expect(
			caller.setStatus({ grantId: 'gone', status: 'APPLIED' }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' });
	});

	it('leaves the bookmarks of another user alone', async () => {
		addGrant('theirs', $Enums.GrantStatus.CLOSED);
		await createCaller('user-1').updateMeta({
			grantId: 'theirs',
			tags: ['keep'],
		});
		const before = structuredClone(state.bookmarks);
		const [{ id }] = before;
		const other = createCaller('user-2');

		await expect(
			other.addTag({ bookmarkId: id, tag: 'x' }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' });
		await expect(
			other.removeTag({ bookmarkId: id, tag: 'keep' }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' });
		expect(
			await other.bulkUpdate({
				ids: [id],
				setStatus: 'APPLIED',
				addTags: ['x'],
			}),
		).toEqual({ removedCount: 0, updatedCount: 0 });
		expect(await other.bulkUpdate({ ids: [id], remove: true })).toEqual({
			removedCount: 0,
			updatedCount: 0,
		});
		expect(await other.removeClosed()).toEqual({ removedCount: 0 });
		expect(state.bookmarks).toEqual(before);
	});
});
