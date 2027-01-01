import { beforeEach, describe, expect, it, vi } from 'vitest';

// Stands in for the database: records each statement and returns the rows that
// the test queued for it.
const database = vi.hoisted(() => ({
	statements: [] as { text: string; values: unknown[] }[],
	respond: (_text: string): Record<string, unknown>[] => [],
}));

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
			const rows = database.respond(config.text);
			database.statements.push({
				text: config.text.replace(/\s+/g, ' '),
				values: config.values ?? [],
			});
			return { rows, rowCount: rows.length };
		},
	};
	pool.connect = (async () => client) as unknown as typeof pool.connect;
	return { prismaPool: pool };
});

import {
	getGrantById,
	getGrantSources,
	getIndexableGrantIds,
	getPublicGrants,
	openGrants,
} from './public-grants';

const isCount = (text: string) => /count\(/i.test(text);
const grantStatements = () =>
	database.statements.filter(({ text }) => text.includes('"Grant"'));
const listStatement = () => {
	const found = grantStatements().find(({ text }) => !isCount(text));
	if (!found) throw new Error('No list query ran');
	return found;
};

beforeEach(() => {
	database.statements = [];
	database.respond = (text) => (isCount(text) ? [{ total: '0' }] : []);
});

describe('openGrants', () => {
	const run = async (now: Date) => {
		await openGrants(now).select('id').all();
		return listStatement();
	};

	it('keeps grants with no deadline type, as most synced grants have none', async () => {
		const { text } = await run(new Date('2026-12-26T17:30:00Z'));
		expect(text).toMatch(
			/"deadlineType" IS NULL OR "Grant"\."deadlineType" != \$\d/,
		);
	});

	it('keeps undated grants and drops past deadlines', async () => {
		const { text, values } = await run(new Date('2026-12-26T17:30:00Z'));
		expect(text).toMatch(/"deadline" IS NULL OR "Grant"\."deadline" >= \$\d/);
		expect(JSON.stringify(values)).toContain('2026-12-26');
	});

	it('keeps a grant open on the evening of its due date in California', async () => {
		const { values } = await run(new Date('2026-12-27T02:17:00Z'));
		expect(JSON.stringify(values)).toContain('2026-12-26');
		expect(JSON.stringify(values)).not.toContain('2026-12-27');
	});

	it('drops grants marked closed', async () => {
		const { text, values } = await run(new Date());
		expect(text).toMatch(/"status" != \$\d/);
		expect(values.filter((value) => value === 'CLOSED')).toHaveLength(2);
	});
});

describe('getPublicGrants', () => {
	// A row as Postgres sends it, with every selected column.
	const grantRow = {
		id: 'g1',
		title: 'Grant 1',
		grantor: 'Agency',
		source: 'FEDERAL',
		deadline: null,
		deadlineType: null,
		estimatedTotalFunding: '5000',
		awardFloor: null,
		awardCeiling: null,
		purpose: null,
		eligibleApplicants: null,
		updatedAt: '2026-12-26 01:17:00',
	};

	it('returns grants, total, page, limit, totalPages', async () => {
		database.respond = (text) =>
			isCount(text) ? [{ total: '25' }] : [grantRow];

		const result = await getPublicGrants({ limit: 10 });

		expect(result.grants).toMatchObject([
			{ id: 'g1', title: 'Grant 1', estimatedTotalFunding: BigInt(5000) },
		]);
		expect(result).toMatchObject({
			total: 25,
			page: 1,
			limit: 10,
			totalPages: 3,
		});
	});

	it('filters the list and the count by source when provided', async () => {
		await getPublicGrants({ source: 'FEDERAL' });

		expect(grantStatements()).toHaveLength(2);
		for (const { text, values } of grantStatements()) {
			expect(text).toMatch(/"source" = \$\d/);
			expect(values).toContain('FEDERAL');
		}
	});

	it('does not add a source filter when omitted', async () => {
		await getPublicGrants({});

		for (const { text } of grantStatements()) {
			expect(text).not.toMatch(/"source" = /);
		}
	});

	it('skips the earlier pages', async () => {
		await getPublicGrants({ page: 2, limit: 10 });

		expect(listStatement().text).toMatch(/LIMIT 10 OFFSET 10$/);
	});

	it('lists the soonest deadline first, undated grants last, and keeps pages stable', async () => {
		const order =
			'ORDER BY "Grant"."deadline" ASC NULLS LAST, "Grant"."createdAt" DESC, "Grant"."id" DESC';

		await getPublicGrants({});
		expect(listStatement().text).toContain(order);

		database.statements = [];
		await getPublicGrants({ source: 'CALIFORNIA' });
		expect(listStatement().text).toContain(order);
	});

	it('selects no bookmark, organization or score data', async () => {
		await getPublicGrants({});

		const { text } = listStatement();
		expect(text).toContain('"title"');
		for (const name of ['Bookmark', 'GrantMatch', 'Organization', 'fitScore']) {
			expect(text).not.toContain(name);
		}
	});
});

describe('getGrantById', () => {
	it('loads the grant with its details and attachments, and nothing private', async () => {
		await getGrantById('g1');

		const { text, values } = listStatement();
		expect(values).toContain('g1');
		expect(text).toContain('"GrantDetail"');
		expect(text).toContain('"GrantAttachment"');
		for (const name of ['"GrantBookmark"', '"GrantMatch"', '"Organization"']) {
			expect(text).not.toContain(name);
		}
	});

	it('returns null when the grant is not found', async () => {
		expect(await getGrantById('nonexistent')).toBeNull();
	});
});

describe('getIndexableGrantIds', () => {
	it('lists open grants, newest change first, within the sitemap limit', async () => {
		database.respond = () => [
			{ id: 'g1', updatedAt: '2026-12-26 01:17:00' },
			{ id: 'g2', updatedAt: '2026-12-25 01:17:00' },
		];

		const result = await getIndexableGrantIds();

		expect(result).toEqual([
			{ id: 'g1', updatedAt: new Date('2026-12-26T01:17:00Z') },
			{ id: 'g2', updatedAt: new Date('2026-12-25T01:17:00Z') },
		]);
		const { text, values } = listStatement();
		expect(text).toMatch(/ORDER BY "Grant"\."updatedAt" DESC LIMIT 50000$/);
		expect(values).toContain('CLOSED');
	});
});

describe('getGrantSources', () => {
	it('returns each source that has an open grant', async () => {
		database.respond = () => [
			{ source: 'FEDERAL', total: '3' },
			{ source: 'CALIFORNIA', total: '1' },
		];

		expect(await getGrantSources()).toEqual(['FEDERAL', 'CALIFORNIA']);
		expect(grantStatements()[0].text).toMatch(/GROUP BY "Grant"\."source"/);
		expect(grantStatements()[0].values).toContain('CLOSED');
	});

	it('returns an empty list when there are none', async () => {
		database.respond = () => [];

		expect(await getGrantSources()).toEqual([]);
	});
});
