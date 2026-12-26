import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GrantListingLink } from './GrantListingLink';

type Grant = Parameters<typeof GrantListingLink>[0]['grant'];

const grant: Grant = {
	source: 'CALIFORNIA',
	sourceRecordId: '12345',
	url: 'https://www.parks.ca.gov/?page_id=21360',
	status: 'OPEN',
	deadline: null,
	deadlineType: null,
};

const render = (overrides: Partial<Grant> = {}) =>
	renderToStaticMarkup(
		createElement(GrantListingLink, { grant: { ...grant, ...overrides } }),
	);

describe('GrantListingLink', () => {
	it('links an open grant to its official site in a new tab', () => {
		const html = render();

		expect(html).toContain('href="https://www.parks.ca.gov/?page_id=21360"');
		expect(html).toContain('target="_blank"');
		expect(html).toContain('rel="noopener noreferrer"');
		expect(html).toContain('Apply or learn more');
		expect(html).toContain('Opens parks.ca.gov');
	});

	it('does not invite visitors to apply to a closed grant', () => {
		for (const closed of [
			{ deadline: new Date('2020-01-15T00:00:00Z') },
			{ status: 'CLOSED' },
		]) {
			const html = render(closed);
			expect(html).toContain('See original listing');
			expect(html).not.toContain('Apply');
		}
	});

	it('shows nothing when the address is not usable', () => {
		expect(render({ url: 'N/A' })).toBe('');
	});
});
