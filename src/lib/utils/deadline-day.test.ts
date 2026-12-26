import { describe, expect, it } from 'vitest';
import {
	calendarDaysUntil,
	isDueWithinDays,
	isPastDeadline,
	startOfDeadlineDay,
} from './deadline-day';

describe('startOfDeadlineDay', () => {
	it('stays on the Pacific date after UTC has moved to the next day', () => {
		// 5:17 PM on Dec 26 in California, when the federal sync runs.
		expect(startOfDeadlineDay(new Date('2026-12-27T01:17:00Z'))).toEqual(
			new Date('2026-12-26T00:00:00Z'),
		);
	});

	it('follows daylight saving time', () => {
		expect(startOfDeadlineDay(new Date('2026-07-02T06:59:00Z'))).toEqual(
			new Date('2026-07-01T00:00:00Z'),
		);
		expect(startOfDeadlineDay(new Date('2026-07-02T07:00:00Z'))).toEqual(
			new Date('2026-07-02T00:00:00Z'),
		);
	});
});

describe('isPastDeadline', () => {
	const midnight = new Date('2026-12-26T00:00:00Z');
	const withTime = new Date('2026-12-26T23:59:00Z');

	it.each([
		['the evening before', '2026-12-26T01:17:00Z'],
		['noon on the due date', '2026-12-26T20:00:00Z'],
		['the evening of the due date', '2026-12-27T02:17:00Z'],
		['the last minute of the due date', '2026-12-27T07:59:00Z'],
	])('is false on %s', (_label, now) => {
		expect(isPastDeadline(midnight, new Date(now))).toBe(false);
		expect(isPastDeadline(withTime, new Date(now))).toBe(false);
	});

	it('is true the day after', () => {
		const dayAfter = new Date('2026-12-27T08:00:00Z');
		expect(isPastDeadline(midnight, dayAfter)).toBe(true);
		expect(isPastDeadline(withTime, dayAfter)).toBe(true);
	});

	it('is false without a deadline', () => {
		expect(isPastDeadline(null)).toBe(false);
		expect(isPastDeadline(undefined)).toBe(false);
	});
});

describe('calendarDaysUntil', () => {
	const noon = new Date('2026-12-26T20:00:00Z');
	const evening = new Date('2026-12-27T02:17:00Z');

	it.each([
		['2026-12-25T00:00:00Z', -1],
		['2026-12-26T00:00:00Z', 0],
		['2026-12-26T23:59:00Z', 0],
		['2026-12-27T00:00:00Z', 1],
		['2027-01-09T00:00:00Z', 14],
	])('counts calendar days to %s', (deadline, days) => {
		for (const now of [noon, evening]) {
			expect(calendarDaysUntil(new Date(deadline), now)).toBe(days);
		}
	});

	it('includes the due date and the last day of the window', () => {
		const now = evening;
		const isDue = (deadline: string) =>
			isDueWithinDays(new Date(deadline), 14, now);
		expect(isDue('2026-12-25T00:00:00Z')).toBe(false);
		expect(isDue('2026-12-26T00:00:00Z')).toBe(true);
		expect(isDue('2027-01-09T23:59:00Z')).toBe(true);
		expect(isDue('2027-01-10T00:00:00Z')).toBe(false);
	});
});
