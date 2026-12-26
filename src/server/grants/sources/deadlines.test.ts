import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { $Enums } from '@/prisma/generated/client';
import { caCkanAdapter } from '@/server/grants/sources/caCkanAdapter';
import { caCsvAdapter } from '@/server/grants/sources/caCsvAdapter';
import { federalGrantsGovAdapter } from '@/server/grants/sources/federalGrantsGovAdapter';

const californiaRecord = (ApplicationDeadline: string | null) => ({
	PortalID: '101',
	Title: 'Community Garden Grant',
	GrantURL: 'https://example.ca.gov/garden',
	AgencyDept: 'Department of Gardens',
	Status: 'active',
	ApplicationDeadline,
});

const federalRecord = (closeDate: string) => ({
	id: '202',
	number: 'FED-202',
	title: 'Federal Garden Grant',
	agency: 'Department of Gardens',
	oppStatus: 'posted',
	closeDate,
});

describe('deadlines from the grant sources', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-12-26T20:00:00Z'));
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	describe.each([
		['CKAN', caCkanAdapter],
		['CSV', caCsvAdapter],
	])('California %s', (_name, adapter) => {
		const map = (deadline: string | null) => {
			const grant = adapter.mapRecord(californiaRecord(deadline));
			if (!grant) throw new Error('Expected the record to map');
			return grant;
		};

		it.each(['Ongoing', ' ongoing '])('saves "%s" as ongoing', (value) => {
			expect(map(value)).toMatchObject({
				deadline: undefined,
				deadlineType: $Enums.GrantDeadlineType.ONGOING,
				status: $Enums.GrantStatus.OPEN,
			});
		});

		it.each([null, '', 'See guidelines'])(
			'leaves %j without a type',
			(value) => {
				expect(map(value)).toMatchObject({
					deadline: undefined,
					deadlineType: null,
				});
			},
		);

		it('saves a date as a fixed deadline', () => {
			expect(map('2027-01-15')).toMatchObject({
				deadline: new Date('2027-01-15T00:00:00Z'),
				deadlineType: $Enums.GrantDeadlineType.FIXED,
			});
		});

		it('changes the hash for ongoing grants, so saved ones get updated', () => {
			const untyped = map(null).contentHash;
			expect(map('Ongoing').contentHash).not.toBe(untyped);
			expect(map('See guidelines').contentHash).toBe(untyped);
		});

		it('closes a grant the day after its due date', () => {
			expect(map('2026-12-26').status).toBe($Enums.GrantStatus.OPEN);
			// 6:17 PM on the due date in California, when this sync runs.
			vi.setSystemTime(new Date('2026-12-27T02:17:00Z'));
			expect(map('2026-12-26').status).toBe($Enums.GrantStatus.OPEN);
			vi.setSystemTime(new Date('2026-12-28T02:17:00Z'));
			expect(map('2026-12-26').status).toBe($Enums.GrantStatus.CLOSED);
		});
	});

	it('closes a federal grant the day after its due date', () => {
		const status = () =>
			federalGrantsGovAdapter.mapRecord(federalRecord('12/26/2026'))?.status;
		expect(status()).toBe($Enums.GrantStatus.OPEN);
		vi.setSystemTime(new Date('2026-12-27T01:17:00Z'));
		expect(status()).toBe($Enums.GrantStatus.OPEN);
		vi.setSystemTime(new Date('2026-12-28T01:17:00Z'));
		expect(status()).toBe($Enums.GrantStatus.CLOSED);
	});

	it('still closes a grant early when the source says it closed', () => {
		const closed = {
			...federalRecord('12/31/2026'),
			oppStatus: 'closed',
		};
		expect(federalGrantsGovAdapter.mapRecord(closed)?.status).toBe(
			$Enums.GrantStatus.CLOSED,
		);
	});
});
