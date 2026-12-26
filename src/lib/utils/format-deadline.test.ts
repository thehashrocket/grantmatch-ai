import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { formatDeadline, formatDeadlineDate } from './format-deadline';

describe.each([
	['America/Los_Angeles', 480],
	['America/New_York', 300],
	['UTC', 0],
])('deadlines read in %s', (timeZone, offsetMinutes) => {
	beforeAll(() => {
		vi.stubEnv('TZ', timeZone);
	});

	afterAll(() => {
		vi.unstubAllEnvs();
	});

	it('really runs in that time zone', () => {
		expect(new Date(2026, 11, 26).getTimezoneOffset()).toBe(offsetMinutes);
	});

	it('prints the due date, not the day before', () => {
		expect(formatDeadline(new Date('2026-12-26T00:00:00Z'), null)).toBe(
			'Dec 26, 2026',
		);
		expect(formatDeadlineDate('2026-12-26T23:59:00.000Z')).toBe('Dec 26, 2026');
	});

	it('prints a date picked in the search filters unchanged', () => {
		expect(formatDeadlineDate('2026-12-26')).toBe('Dec 26, 2026');
	});
});

describe('formatDeadline', () => {
	it('names the type when there is no closing date', () => {
		expect(formatDeadline(null, 'ONGOING')).toBe('Ongoing');
		expect(formatDeadline(null, 'ROLLING')).toBe('Rolling');
		expect(formatDeadline(null, null)).toBe('Unknown');
	});
});
