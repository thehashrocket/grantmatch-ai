import { isPastDeadline, startOfDeadlineDay } from '@/lib/utils/deadline-day';
import type { Prisma } from '@/prisma/generated/client';

/**
 * Prisma filter for grants that are still open.
 *
 * `deadlineType` is nullable and most synced grants have none. In SQL,
 * `NULL <> 'CLOSED'` is not true, so a bare `{ not: 'CLOSED' }` silently drops
 * every one of them. The null branch keeps them.
 */
export function openGrantsWhere(now = new Date()): Prisma.GrantWhereInput {
	return {
		status: { not: 'CLOSED' },
		AND: [
			{ OR: [{ deadlineType: null }, { deadlineType: { not: 'CLOSED' } }] },
			{
				OR: [
					{ deadline: null },
					{ deadline: { gte: startOfDeadlineDay(now) } },
				],
			},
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
		!isPastDeadline(grant.deadline, now)
	);
}
