/**
 * The web page for a grant's official listing, or null if there isn't a usable
 * one. Addresses come from the source feeds, so only http(s) ones become links.
 *
 * Federal grants are looked up by Grants.gov's numeric ID instead of `url`. The
 * sync saves an address built from the opportunity number, which Grants.gov
 * doesn't recognize: it sends the visitor to its home page.
 */
export function getListingUrl(grant: {
	source: string;
	sourceRecordId: string | null;
	url: string | null;
}): URL | null {
	const id = grant.sourceRecordId ?? '';
	const address =
		grant.source === 'FEDERAL' && /^\d+$/.test(id)
			? `https://www.grants.gov/search-results-detail/${id}`
			: grant.url;
	try {
		const url = new URL(address ?? '');
		return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
	} catch {
		return null;
	}
}
