import { beforeEach, describe, expect, it, vi } from 'vitest';

// Stands in for the database: records each statement, and finds one grant to score.
const database = vi.hoisted(() => ({
	statements: [] as { text: string; values: unknown[] }[],
}));
const ensureGrantMatches = vi.hoisted(() => vi.fn());

vi.mock('@/lib/prisma', async () => {
	const { Pool } = await import('pg');
	const pool = new Pool();
	const client = {
		on: () => client,
		off: () => client,
		once: () => client,
		removeListener: () => client,
		release: () => {},
		query: async (config: { text: string; values?: unknown[] }) => {
			const text = config.text.replace(/\s+/g, ' ');
			database.statements.push({ text, values: config.values ?? [] });
			if (/count\(/i.test(text)) return { rows: [{ total: 1 }], rowCount: 1 };
			if (/^SELECT "Grant"\."id" AS "id" FROM/.test(text)) {
				return { rows: [{ id: 'g1' }], rowCount: 1 };
			}
			return { rows: [], rowCount: 0 };
		},
	};
	pool.connect = (async () => client) as unknown as typeof pool.connect;
	return { prismaPool: pool };
});

vi.mock('@/lib/db', () => ({ db: {} }));
vi.mock('@/server/grants/match/upsertGrantMatch', () => ({
	ensureGrantMatches,
}));

import type { GrantSearchFilters } from '@/lib/types/grant';
import { PrismaGrantRepository } from './GrantRepository';

const filters: GrantSearchFilters = {
	textSearch: '',
	minFunding: '',
	maxFunding: '',
	minDeadline: '',
	maxDeadline: '',
	deadlineWithinDays: '',
	minFitScore: '',
	maxFitScore: '',
	source: 'ALL',
	sort: 'FIT_DESC',
};
const repository = new PrismaGrantRepository();

const grantStatements = () =>
	database.statements.filter(({ text }) => text.includes('"Grant"'));

async function search(overrides: Partial<GrantSearchFilters>) {
	await repository.findWithFilters({ ...filters, ...overrides });
	const [statement] = grantStatements();
	return statement;
}

beforeEach(() => {
	database.statements = [];
	ensureGrantMatches.mockReset();
});

describe('findWithFilters', () => {
	it('hides past deadlines and keeps grants without one', async () => {
		const { text } = await search({});
		expect(text).toMatch(/"deadline" >= \$1.* OR .*"deadline" IS NULL/);
	});

	it('leaves out grants without a deadline when a deadline is asked for', async () => {
		const { text, values } = await search({ minDeadline: '2026-05-01' });
		expect(text).not.toContain('IS NULL');
		expect(values).toHaveLength(1);
	});

	it('looks for the text in the title and the purpose', async () => {
		const { text, values } = await search({ textSearch: 'youth' });
		expect(text).toMatch(/"title" ILIKE \$2.* OR .*"purpose" ILIKE \$3/);
		expect(values.slice(1)).toEqual(['%youth%', '%youth%']);
	});

	it('filters by funding, source and fit score', async () => {
		const { values } = await search({
			minFunding: '1000',
			maxFunding: '5000',
			source: 'CALIFORNIA',
			minFitScore: '5',
			maxFitScore: '9.5',
		});
		expect(values.slice(1).map(String)).toEqual([
			'1000',
			'5000',
			'CALIFORNIA',
			'5',
			'9.5',
		]);
	});
});

describe('findWithFiltersPaginatedForOrg', () => {
	it("filters and counts by the organization's own fit scores", async () => {
		const { total } = await repository.findWithFiltersPaginatedForOrg(
			{ ...filters, minFitScore: '8' },
			1,
			10,
			'org-1',
		);

		expect(total).toBe(1);
		const [candidates, ...matches] = grantStatements();
		expect(candidates.values).not.toContain(8);
		expect(matches).toHaveLength(2);
		for (const { text, values } of matches) {
			expect(text).toMatch(/"GrantMatch"\."organizationId" = \$1/);
			expect(text).toMatch(/"GrantMatch"\."fitScore" >= \$\d/);
			expect(values[0]).toBe('org-1');
			expect(values).toContain(8);
		}
	});

	it('scores the grants of the page before reading them', async () => {
		await repository.findWithFiltersPaginatedForOrg(filters, 1, 10, 'org-1');
		expect(ensureGrantMatches).toHaveBeenCalledWith(
			expect.objectContaining({ organizationId: 'org-1', grantIds: ['g1'] }),
		);
	});
});
