import { isPastDeadline } from '@/lib/utils/deadline-day';
import { isGrantOpen } from '@/lib/utils/open-grants';

/**
 * Deadlines are calendar dates stored as UTC. Formatting them in the reader's
 * own time zone would show the day before anywhere in the US.
 */
export function formatDeadlineDate(deadline: Date | string): string {
	return new Date(deadline).toLocaleDateString('en-US', {
		timeZone: 'UTC',
		month: 'short',
		day: 'numeric',
		year: 'numeric',
	});
}

/** Ongoing and rolling grants are open with no closing date. */
export function hasNoClosingDate(
	deadlineType: string | null | undefined,
): boolean {
	return deadlineType === 'ONGOING' || deadlineType === 'ROLLING';
}

export function formatDeadline(
	deadline: Date | null,
	deadlineType: string | null,
): string {
	if (deadlineType && hasNoClosingDate(deadlineType))
		return deadlineType.charAt(0) + deadlineType.slice(1).toLowerCase();
	if (!deadline) return deadlineType ?? 'Unknown';
	return formatDeadlineDate(deadline);
}

/**
 * The deadline line on a grant's own page. Closed grants stay reachable by
 * link, so the line has to say so rather than show a date that looks open.
 */
export function describeDeadline(
	grant: Parameters<typeof isGrantOpen>[0],
	now = new Date(),
): string {
	const { deadline, deadlineType } = grant;
	if (!isGrantOpen(grant, now)) {
		// A source can close a grant early, before the date we have for it.
		return deadline && isPastDeadline(deadline, now)
			? `Closed. Applications were due ${formatDeadlineDate(deadline)}.`
			: 'Closed to applications.';
	}
	if (!deadline && !hasNoClosingDate(deadlineType))
		return 'Application deadline: No date listed';
	return `Application deadline: ${formatDeadline(deadline, deadlineType)}`;
}
