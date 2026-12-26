import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ActiveFilters } from '@/components/grants/ActiveFilters';
import { GrantCard } from '@/components/grants/GrantCard';
import type { GrantMatch, GrantSearchFilters } from '@/lib/types/grant';

const grant: GrantMatch = {
	id: 'g1',
	title: 'Community Garden Grant',
	url: 'https://example.com',
	internalUrl: '/grants/g1',
	fitScore: 8,
	explanation: 'Good fit',
	fundingAmount: null,
	deadline: null,
	source: 'CALIFORNIA',
};

const renderCard = (overrides: Partial<GrantMatch>) =>
	renderToStaticMarkup(
		createElement(GrantCard, { grant: { ...grant, ...overrides } }),
	);

describe('View Original', () => {
	it('links to the listing, and is left out without an address', () => {
		expect(renderCard({})).toContain('View Original');
		expect(renderCard({ url: '' })).not.toContain('View Original');
	});
});

describe('deadlines in a US time zone', () => {
	beforeEach(() => {
		vi.stubEnv('TZ', 'America/Los_Angeles');
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it('shows the due date on the card', () => {
		const html = renderCard({ deadline: '2026-12-26T00:00:00.000Z' });

		expect(html).toContain('Dec 26, 2026');
		expect(html).not.toContain('Dec 25, 2026');
	});

	it('labels ongoing and rolling grants instead of "Deadline TBD"', () => {
		for (const [deadlineType, label] of [
			['ONGOING', 'Ongoing'],
			['ROLLING', 'Rolling'],
		]) {
			const html = renderCard({ deadlineType });
			expect(html).toContain(label);
			expect(html).not.toContain('Deadline TBD');
		}
	});

	it('keeps "Deadline TBD" when the deadline is not known', () => {
		expect(renderCard({ deadlineType: null })).toContain('Deadline TBD');
		expect(renderCard({ deadlineType: 'UNKNOWN' })).toContain('Deadline TBD');
	});

	it('shows the dates picked in the search filters', () => {
		const filters: GrantSearchFilters = {
			textSearch: '',
			minFunding: '',
			maxFunding: '',
			minDeadline: '2026-12-26',
			maxDeadline: '2027-01-15',
			deadlineWithinDays: '',
			minFitScore: '',
			maxFitScore: '',
			source: 'ALL',
			sort: 'FIT_DESC',
		};
		const html = renderToStaticMarkup(
			createElement(ActiveFilters, { filters, onRemove: () => {} }),
		);

		expect(html).toContain('Dec 26, 2026');
		expect(html).toContain('Jan 15, 2027');
	});
});
