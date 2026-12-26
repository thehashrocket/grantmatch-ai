// Sources give a due date with no time zone, and we store it as if it were UTC:
// federal grants as midnight, California ones sometimes with a time of day. So
// a stored deadline names a calendar day, not the moment a grant closes.
//
// That day ends latest in Pacific time. California deadlines are Pacific, and
// grants.gov closes at midnight Eastern, three hours earlier. Using the UTC day
// instead would end the last day at 4 or 5 PM in California.
const DEADLINE_TIME_ZONE = 'America/Los_Angeles';

const calendarDay = new Intl.DateTimeFormat('en-US', {
	timeZone: DEADLINE_TIME_ZONE,
	year: 'numeric',
	month: 'numeric',
	day: 'numeric',
});

/**
 * Today's date in Pacific time, as midnight UTC, which is how deadlines are
 * stored. A grant is still open when its deadline is on or after this.
 */
export function startOfDeadlineDay(now = new Date()): Date {
	const parts = calendarDay.formatToParts(now);
	const get = (type: 'year' | 'month' | 'day') =>
		Number(parts.find((part) => part.type === type)?.value);
	return new Date(Date.UTC(get('year'), get('month') - 1, get('day')));
}

/** True once the whole due date is over. */
export function isPastDeadline(
	deadline: Date | null | undefined,
	now = new Date(),
): boolean {
	return !!deadline && deadline < startOfDeadlineDay(now);
}

/** Whole days from today until the due date: 0 on the day, negative after it. */
export function calendarDaysUntil(deadline: Date, now = new Date()): number {
	const dueDay = Date.UTC(
		deadline.getUTCFullYear(),
		deadline.getUTCMonth(),
		deadline.getUTCDate(),
	);
	return Math.round((dueDay - startOfDeadlineDay(now).getTime()) / 86_400_000);
}

export function isDueWithinDays(
	deadline: Date,
	days: number,
	now = new Date(),
): boolean {
	const daysLeft = calendarDaysUntil(deadline, now);
	return daysLeft >= 0 && daysLeft <= days;
}
