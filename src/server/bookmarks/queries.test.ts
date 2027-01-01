import { describe, expect, it, vi } from 'vitest';

// Building a query never connects, so a pool with no database is enough.
vi.mock('@/lib/prisma', async () => {
	const { Pool } = await import('pg');
	return { prismaPool: new Pool() };
});

import { db8 } from '@/lib/prisma8';
import {
	type BookmarkListFilters,
	type BookmarkSort,
	bookmarkListQuery,
	bookmarkStatusesQuery,
	bookmarkTagsQuery,
	grantMatchesQuery,
} from './queries';

function listSql(
	filters: Partial<BookmarkListFilters> = {},
	sort: BookmarkSort = 'BOOKMARKED_AT_DESC',
) {
	return db8.toSql(
		bookmarkListQuery(
			'user-1',
			{ tagsAny: [], tagsAll: [], ...filters },
			sort,
		).prepared.all().plan,
	);
}

describe('bookmarkListQuery', () => {
	it('asks only for the bookmarks of one user when no filter is set', () => {
		const { sql, params } = listSql();
		expect(sql).toMatch(/WHERE "GrantBookmark"\."userId" = \$1/);
		expect(sql).not.toContain('ANY(');
		expect(params).toEqual(['user-1']);
	});

	it('matches any of the tags', () => {
		const { sql, params } = listSql({ tagsAny: ['stem', 'health'] });
		expect(sql).toMatch(/= ANY\([^)]*"tags"\) OR /);
		expect(params).toEqual(['user-1', 'stem', 'health']);
	});

	it('matches all of the tags', () => {
		const { sql, params } = listSql({ tagsAll: ['stem', 'health'] });
		expect(sql).toMatch(/= ANY\([^)]*"tags"\) AND /);
		expect(sql).not.toContain(' OR ');
		expect(params).toEqual(['user-1', 'stem', 'health']);
	});

	it('ignores "any" tags when "all" tags are set', () => {
		const { params } = listSql({ tagsAny: ['stem'], tagsAll: ['health'] });
		expect(params).toEqual(['user-1', 'health']);
	});

	it('filters by bookmark status and grant status', () => {
		const { params } = listSql({
			bookmarkStatus: ['APPLIED'],
			grantStatus: ['OPEN', 'UNKNOWN'],
		});
		expect(params).toEqual(['user-1', 'APPLIED', 'OPEN', 'UNKNOWN']);
	});

	it.each<[BookmarkSort, RegExp | null]>([
		['BOOKMARKED_AT_DESC', null],
		['FIT_DESC', null],
		['DEADLINE_ASC', /"deadline".* ASC/],
		['DEADLINE_DESC', /"deadline".* DESC/],
		['TITLE_ASC', /"title".* ASC/],
		['AMOUNT_DESC', /"estimatedTotalFunding".* DESC/],
	])('sorts by %s, newest bookmark first on a tie', (sort, order) => {
		const { sql } = listSql({}, sort);
		const orderBy = sql.slice(sql.lastIndexOf('ORDER BY'));
		const tie = orderBy.search(/"createdAt" DESC, [^,]*"id" DESC/);
		expect(tie).toBeGreaterThan(0);
		if (order) expect(orderBy.slice(0, tie)).toMatch(order);
	});
});

describe('the other bookmark queries', () => {
	it('ask only for the rows of one user', () => {
		const statuses = db8.toSql(
			bookmarkStatusesQuery('user-1', ['g1', 'g2']).prepared.all().plan,
		);
		expect(statuses.sql).toMatch(/"userId" = \$1/);
		expect(statuses.params).toEqual(['user-1', 'g1', 'g2']);

		const tags = db8.toSql(bookmarkTagsQuery('user-1').prepared.all().plan);
		expect(tags.sql).toMatch(/"userId" = \$1/);
		expect(tags.params).toEqual(['user-1']);
	});

	it('ask only for the match scores of one organization', () => {
		const { sql, params } = db8.toSql(
			grantMatchesQuery('org-1', ['g1']).prepared.all().plan,
		);
		expect(sql).toMatch(/"organizationId" = \$1/);
		expect(params).toEqual(['org-1', 'g1']);
	});
});
