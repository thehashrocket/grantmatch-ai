export const buildReturnTo = (
	pathname: string,
	search: string | null | undefined,
): string => {
	const query = search ? search.replace(/^\?/, '') : '';
	return `${pathname}${query ? `?${query}` : ''}`;
};

export const applyReturnTo = (
	internalUrl: string,
	returnTo?: string,
): string => {
	if (!returnTo) return internalUrl;
	const joinChar = internalUrl.includes('?') ? '&' : '?';
	return `${internalUrl}${joinChar}returnTo=${encodeURIComponent(returnTo)}`;
};

const PLACEHOLDER_ORIGIN = 'https://internal.invalid';

// `returnTo` comes from the query string, so anyone can craft it. Parsing it
// the way a browser does catches `//host` and its variants, which start with a
// slash but leave the site.
const isInternalPath = (target: string): boolean =>
	target.startsWith('/') &&
	new URL(target, PLACEHOLDER_ORIGIN).origin === PLACEHOLDER_ORIGIN;

export const resolveBackTarget = (
	returnToParam?: string | null,
	fallback = '/bookmarks',
): string => {
	if (!returnToParam) return fallback;
	try {
		const target = decodeURIComponent(returnToParam);
		return isInternalPath(target) ? target : fallback;
	} catch (error) {
		console.error('Failed to decode returnTo param', error);
		return fallback;
	}
};
