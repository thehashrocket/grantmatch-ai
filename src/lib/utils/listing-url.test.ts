import { describe, expect, it } from 'vitest';
import { getListingUrl } from './listing-url';

const california = {
	source: 'CALIFORNIA',
	sourceRecordId: '12345',
	url: 'https://calrecycle.ca.gov/bevcontainer/grants/RIG/',
};

describe('getListingUrl', () => {
	it('opens federal grants by Grants.gov ID, not opportunity number', () => {
		expect(
			getListingUrl({
				source: 'FEDERAL',
				sourceRecordId: '361474',
				url: 'https://www.grants.gov/search-results-detail/RUS-26-01-DLT',
			})?.href,
		).toBe('https://www.grants.gov/search-results-detail/361474');
	});

	it('uses the saved address when a federal grant has no Grants.gov ID', () => {
		expect(
			getListingUrl({
				source: 'FEDERAL',
				sourceRecordId: null,
				url: 'https://www.rd.usda.gov/programs-services',
			})?.href,
		).toBe('https://www.rd.usda.gov/programs-services');
	});

	it('uses the saved address for other sources', () => {
		expect(getListingUrl(california)?.href).toBe(california.url);
	});

	it('refuses anything that is not a web address', () => {
		for (const url of [
			null,
			'',
			'N/A',
			'calrecycle.ca.gov/grants',
			'javascript:alert(1)',
			'mailto:grants@example.com',
		]) {
			expect(getListingUrl({ ...california, url })).toBeNull();
		}
	});
});
