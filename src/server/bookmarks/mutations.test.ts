import { beforeEach, describe, expect, it, vi } from 'vitest';

// Stands in for the database: records each statement and answers with no rows.
const database = vi.hoisted(() => ({
	statements: [] as { text: string; values: unknown[] }[],
	error: null as Error | null,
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
			database.statements.push({
				text: config.text.replace(/\s+/g, ' '),
				values: config.values ?? [],
			});
			if (database.error && config.text.includes('"GrantBookmark"')) {
				throw database.error;
			}
			return { rows: [], rowCount: 0 };
		},
	};
	pool.connect = (async () => client) as unknown as typeof pool.connect;
	return { prismaPool: pool };
});

import { isUniqueViolation } from '@/lib/prisma8';
import {
	createBookmark,
	deleteBookmarks,
	deleteClosedBookmarks,
	findBookmark,
	setBookmarksStatus,
	updateBookmark,
} from './mutations';

const bookmarkStatements = () =>
	database.statements.filter(({ text }) => text.includes('"GrantBookmark"'));

beforeEach(() => {
	database.statements = [];
	database.error = null;
});

describe('bookmark changes', () => {
	it.each([
		['findBookmark', () => findBookmark('user-1', { id: 'b1' })],
		['updateBookmark', () => updateBookmark('user-1', 'b1', { note: 'hi' })],
		[
			'setBookmarksStatus',
			() => setBookmarksStatus('user-1', ['b1', 'b2'], 'APPLIED'),
		],
		['deleteBookmarks', () => deleteBookmarks('user-1', ['b1'])],
		['deleteClosedBookmarks', () => deleteClosedBookmarks('user-1')],
	])('%s only reaches the bookmarks of its user', async (_name, run) => {
		await run();
		const statements = bookmarkStatements();
		expect(statements.length).toBeGreaterThan(0);
		for (const { text, values } of statements) {
			expect(text).toMatch(/WHERE .*"userId" = \$\d/);
			expect(values).toContain('user-1');
		}
	});

	it('moves updatedAt on every change', async () => {
		await updateBookmark('user-1', 'b1', { tags: ['stem'] });
		await setBookmarksStatus('user-1', ['b1'], 'APPLIED');
		const updates = bookmarkStatements().filter(({ text }) =>
			text.startsWith('UPDATE'),
		);
		expect(updates).toHaveLength(2);
		for (const { text } of updates) {
			expect(text.slice(0, text.indexOf('WHERE'))).toContain('"updatedAt" =');
			expect(text.slice(0, text.indexOf('WHERE'))).not.toContain('"createdAt"');
		}
	});

	it('removes only bookmarks of closed grants', async () => {
		await deleteClosedBookmarks('user-1');
		const [{ text, values }] = bookmarkStatements();
		expect(text).toMatch(/^DELETE FROM .*EXISTS .*"Grant"/);
		expect(values).toContain('CLOSED');
	});

	it('recognizes a grant that is already saved', async () => {
		database.error = Object.assign(new Error('duplicate key'), {
			code: '23505',
		});
		const error = await createBookmark('user-1', {
			grantId: 'g1',
			status: 'INTERESTED',
		}).catch((caught: unknown) => caught);
		expect(isUniqueViolation(error)).toBe(true);
	});

	it('does not mistake other failures for a saved grant', () => {
		expect(isUniqueViolation(new Error('duplicate key'))).toBe(false);
	});
});
