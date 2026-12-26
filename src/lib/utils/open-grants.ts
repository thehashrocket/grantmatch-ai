import type { Prisma } from '@/prisma/generated/client';

// Deadlines are stored as midnight UTC on the due date, so comparing against
// the current time would drop a grant before its last day is over.
export function startOfTodayUtc(now = new Date()): Date {
	return new Date(
		Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
	);
}

/**
 * Prisma filter for grants that are still open.
 *
 * `deadlineType` is nullable and the nightly syncs never set it. In SQL,
 * `NULL <> 'CLOSED'` is not true, so a bare `{ not: 'CLOSED' }` silently drops
 * every synced grant. The null branch keeps them.
 */
export function openGrantsWhere(now = new Date()): Prisma.GrantWhereInput {
	return {
		status: { not: 'CLOSED' },
		AND: [
			{ OR: [{ deadlineType: null }, { deadlineType: { not: 'CLOSED' } }] },
			{ OR: [{ deadline: null }, { deadline: { gte: startOfTodayUtc(now) } }] },
		],
	};
}

/** The same rule as `openGrantsWhere`, for a grant already in memory. */
export function isGrantOpen(
	grant: {
		status?: string | null;
		deadlineType: string | null;
		deadline: Date | null;
	},
	now = new Date(),
): boolean {
	return (
		grant.status !== 'CLOSED' &&
		grant.deadlineType !== 'CLOSED' &&
		(grant.deadline === null || grant.deadline >= startOfTodayUtc(now))
	);
}
