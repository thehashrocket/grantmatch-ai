/** Grants.gov only recognizes its numeric ID here, not the opportunity number. */
export function grantsGovListingUrl(id: string): string {
	return `https://www.grants.gov/search-results-detail/${encodeURIComponent(id)}`;
}

/**
 * The web page for a grant's official listing, or null if there isn't a usable
 * one. Addresses come from the source feeds, so only http(s) ones become links.
 *
 * Federal grants use their Grants.gov ID instead of `url`. Older rows still hold
 * an address built from the opportunity number, which Grants.gov sends to its
 * home page, so link to a grant with this rather than with `grant.url`.
 */
export function getListingUrl(grant: {
	source: string;
	sourceRecordId: string | null;
	url: string | null;
}): URL | null {
	const id = grant.sourceRecordId ?? '';
	const address =
		grant.source === 'FEDERAL' && /^\d+$/.test(id)
			? grantsGovListingUrl(id)
			: grant.url;
	try {
		const url = new URL(address ?? '');
		return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
	} catch {
		return null;
	}
}
