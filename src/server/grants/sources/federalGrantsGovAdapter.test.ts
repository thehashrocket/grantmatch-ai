import { describe, expect, it } from 'vitest';
import { federalGrantsGovAdapter } from './federalGrantsGovAdapter';

const record = {
	id: '202',
	number: 'FED-202',
	title: 'Federal Garden Grant',
	agency: 'Department of Gardens',
	oppStatus: 'posted',
	closeDate: '01/15/2027',
};

describe('federalGrantsGovAdapter', () => {
	it('saves the address with the Grants.gov ID, not the opportunity number', () => {
		expect(federalGrantsGovAdapter.mapRecord(record)?.url).toBe(
			'https://www.grants.gov/search-results-detail/202',
		);
	});

	// This is the hash saved before the address changed. If it moves, the next
	// sync rewrites every federal grant.
	it('keeps the hash that grants were saved with', () => {
		expect(federalGrantsGovAdapter.mapRecord(record)?.contentHash).toBe(
			'953f130eab4e08d3de8351ead7f55c07e2129e508ee7f73cf2f4b136795092fc',
		);
	});
});
