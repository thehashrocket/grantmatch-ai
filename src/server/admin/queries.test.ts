import { describe, expect, it, vi } from 'vitest';

// Building a query never connects, so a pool with no database is enough.
vi.mock('@/lib/prisma', async () => {
	const { Pool } = await import('pg');
	return { prismaPool: new Pool() };
});

import { db8 } from '@/lib/prisma8';
import {
	type AdminUserFilters,
	adminUsersQuery,
	latestSyncRunQuery,
} from './queries';

const noFilters: AdminUserFilters = {
	query: '',
	role: null,
	state: '',
	organizationName: '',
	organizationFilter: '',
};

function toSql(filters: Partial<AdminUserFilters>) {
	return db8.toSql(
		adminUsersQuery({ ...noFilters, ...filters }).prepared.all().plan,
	);
}

describe('adminUsersQuery', () => {
	it('returns every user when no filter is set', () => {
		const { sql } = toSql({});
		expect(sql).not.toContain('ILIKE');
		expect(sql).not.toContain('IS NULL');
	});

	it('searches names, email and organization name, ignoring case', () => {
		const { sql, params } = toSql({ query: 'hand' });
		expect(sql.match(/ILIKE/g)).toHaveLength(4);
		expect(params.filter((param) => param === '%hand%')).toHaveLength(4);
	});

	it('matches the state exactly and the organization name partly', () => {
		const { params } = toSql({ state: 'ca', organizationName: 'kids' });
		expect(params).toEqual(expect.arrayContaining(['ca', '%kids%']));
	});

	it('ignores organization filters when asked for users without one', () => {
		const { sql, params } = toSql({
			organizationFilter: 'without',
			state: 'CA',
			organizationName: 'kids',
		});
		expect(sql).toContain('IS NULL');
		expect(params).not.toContain('CA');
		expect(params).not.toContain('%kids%');
	});

	it('filters by role', () => {
		expect(toSql({ role: 'ADMIN' }).params).toContain('ADMIN');
	});
});

describe('latestSyncRunQuery', () => {
	it('asks for the newest run of one source', () => {
		const { sql, params } = db8.toSql(
			latestSyncRunQuery('FEDERAL').prepared.all().plan,
		);
		expect(sql).toMatch(/"startedAt" DESC/);
		expect(params).toContain('FEDERAL');
	});
});
