import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	useSession: vi.fn(),
	statusMap: vi.fn(),
	scoreMap: vi.fn(),
}));

vi.mock('next-auth/react', () => ({ useSession: mocks.useSession }));
vi.mock('next/navigation', () => ({
	useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/components/grants/BookmarkButton', () => ({
	BookmarkButton: () => 'bookmark-button',
}));
vi.mock('@/components/grants/BookmarkStatusSelect', () => ({
	BookmarkStatusSelect: () => null,
}));
vi.mock('@/components/grants/BookmarkMetaEditor', () => ({
	BookmarkMetaEditor: () => null,
}));
vi.mock('@/lib/trpc/client', () => ({
	trpc: {
		useUtils: () => ({}),
		bookmark: {
			statusMap: { useQuery: mocks.statusMap },
			list: { useQuery: () => ({ data: undefined }) },
		},
		match: {
			scoreMap: { useQuery: mocks.scoreMap },
			ensureForGrants: {
				useMutation: () => ({ isPending: false, mutate: vi.fn() }),
			},
		},
	},
}));

import GrantDetailsClient from './GrantDetailsClient';

type InitialGrant = Parameters<typeof GrantDetailsClient>[0]['initialGrant'];

const grant = {
	id: 'grant-1',
	title: 'Community Garden Fund',
	source: 'FEDERAL',
	sourceRecordId: '361474',
	detailsStatus: 'AVAILABLE',
	// HTML, as Grants.gov sends it: this used to throw while rendering on the
	// server because DOMPurify needs a DOM.
	details: { description: '<p>Grow <strong>food</strong> locally.</p>' },
	attachments: [],
} as unknown as InitialGrant;

const render = () =>
	renderToStaticMarkup(
		createElement(GrantDetailsClient, {
			grantId: 'grant-1',
			initialGrant: grant,
		}),
	);

const enabledFor = (query: ReturnType<typeof vi.fn>) =>
	query.mock.calls.at(-1)?.[1]?.enabled;

describe('GrantDetailsClient', () => {
	beforeEach(() => {
		mocks.statusMap.mockReset().mockReturnValue({ data: undefined });
		mocks.scoreMap
			.mockReset()
			.mockReturnValue({ data: undefined, isLoading: false, error: null });
	});

	it('shows signed-out visitors the grant and a way to sign up', () => {
		mocks.useSession.mockReturnValue({ data: null, status: 'unauthenticated' });

		const html = render();

		expect(html).toContain('Community Garden Fund');
		expect(html).toContain('Grow food locally.');
		expect(html).toContain('grants.gov/search-results-detail/361474');
		expect(html).toContain('href="/register"');
		expect(html).toContain('href="/login"');
		expect(html).not.toContain('bookmark-button');
		expect(html).not.toContain('Fit score:');
		expect(enabledFor(mocks.statusMap)).toBe(false);
		expect(enabledFor(mocks.scoreMap)).toBe(false);
	});

	it('points signed-in visitors without an organization to onboarding', () => {
		mocks.useSession.mockReturnValue({
			data: { user: { id: 'user-1', organizationId: null } },
			status: 'authenticated',
		});

		const html = render();

		expect(html).toContain('href="/onboarding"');
		expect(html).toContain('bookmark-button');
		expect(html).not.toContain('Fit score:');
		expect(enabledFor(mocks.scoreMap)).toBe(false);
	});

	it('keeps bookmarks and fit scores for organization members', () => {
		mocks.useSession.mockReturnValue({
			data: { user: { id: 'user-1', organizationId: 'org-1' } },
			status: 'authenticated',
		});

		const html = render();

		expect(html).toContain('bookmark-button');
		expect(html).toContain('Fit score:');
		expect(html).not.toContain('href="/register"');
		expect(enabledFor(mocks.statusMap)).toBe(true);
		expect(enabledFor(mocks.scoreMap)).toBe(true);
	});
});
