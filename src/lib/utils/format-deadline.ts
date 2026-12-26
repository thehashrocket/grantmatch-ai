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
