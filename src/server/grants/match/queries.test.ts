import { expect, it, vi } from 'vitest';

// Building a query never connects, so a pool with no database is enough.
vi.mock('@/lib/prisma', async () => {
	const { Pool } = await import('pg');
	return { prismaPool: new Pool() };
});

import { db8 } from '@/lib/prisma8';
import { grantMatchesQuery } from './queries';

it('grantMatchesQuery asks only for the match scores of one organization', () => {
	const { sql, params } = db8.toSql(
		grantMatchesQuery('org-1', ['g1']).prepared.all().plan,
	);
	expect(sql).toMatch(/"organizationId" = \$1/);
	expect(params).toEqual(['org-1', 'g1']);
});
