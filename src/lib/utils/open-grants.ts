import { isPastDeadline } from '@/lib/utils/deadline-day';

/** The same rule as `openGrants` in public-grants.ts, for a grant in memory. */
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
