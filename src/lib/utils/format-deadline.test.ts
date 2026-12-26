import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
	describeDeadline,
	formatDeadline,
	formatDeadlineDate,
} from './format-deadline';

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

describe('describeDeadline', () => {
	const NOW = new Date('2026-12-26T17:30:00Z');
	const open = { status: 'OPEN', deadlineType: null, deadline: null };
	const describeAt = (
		overrides: Partial<Parameters<typeof describeDeadline>[0]>,
		now = NOW,
	) => describeDeadline({ ...open, ...overrides }, now);

	it('shows the due date', () => {
		expect(
			describeAt({
				deadline: new Date('2027-01-15T00:00:00Z'),
				deadlineType: 'FIXED',
			}),
		).toBe('Application deadline: Jan 15, 2027');
	});

	it('names ongoing and rolling grants', () => {
		expect(describeAt({ deadlineType: 'ONGOING' })).toBe(
			'Application deadline: Ongoing',
		);
		expect(describeAt({ deadlineType: 'ROLLING' })).toBe(
			'Application deadline: Rolling',
		);
	});

	it('says so when there is no date', () => {
		for (const deadlineType of [null, 'UNKNOWN', 'TBD', 'FIXED']) {
			expect(describeAt({ deadlineType })).toBe(
				'Application deadline: No date listed',
			);
		}
	});

	it('stays open through the due date in California, then closes', () => {
		const deadline = new Date('2026-12-26T00:00:00Z');
		expect(describeAt({ deadline }, new Date('2026-12-27T07:59:00Z'))).toBe(
			'Application deadline: Dec 26, 2026',
		);
		expect(describeAt({ deadline }, new Date('2026-12-27T08:00:00Z'))).toBe(
			'Closed. Applications were due Dec 26, 2026.',
		);
	});

	it('does not show a future date for a grant that closed early', () => {
		const deadline = new Date('2027-01-15T00:00:00Z');
		expect(describeAt({ status: 'CLOSED', deadline })).toBe(
			'Closed to applications.',
		);
		expect(describeAt({ deadlineType: 'CLOSED' })).toBe(
			'Closed to applications.',
		);
	});
});
