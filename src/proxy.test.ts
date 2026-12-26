import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getToken } = vi.hoisted(() => ({ getToken: vi.fn() }));

vi.mock('next-auth/jwt', () => ({ getToken }));

import { proxy } from './proxy';

const ORIGIN = 'https://www.aigrantmatch.com';

const redirectFor = async (pathname: string) => {
	const response = await proxy(new NextRequest(new URL(pathname, ORIGIN)));
	const location = response.headers.get('location');
	return location ? new URL(location).pathname : null;
};

const PUBLIC_GRANT_PATHS = [
	'/grants',
	'/grants/source/federal',
	'/grants/grant-1',
];

describe('proxy', () => {
	beforeEach(() => {
		getToken.mockReset();
	});

	it.each(PUBLIC_GRANT_PATHS)('lets signed-out visitors open %s', async (path) => {
		getToken.mockResolvedValue(null);

		expect(await redirectFor(path)).toBeNull();
	});

	it.each([
		'/dashboard',
		'/profile',
		'/org/new',
		'/admin',
		'/onboarding',
	])('still sends signed-out visitors from %s to login', async (path) => {
		getToken.mockResolvedValue(null);

		expect(await redirectFor(path)).toBe('/login');
	});

	it.each(
		PUBLIC_GRANT_PATHS,
	)('lets signed-in visitors without an organization open %s', async (path) => {
		getToken.mockResolvedValue({ role: 'USER', organizationId: null });

		expect(await redirectFor(path)).toBeNull();
	});

	it('still sends visitors without an organization from the dashboard to onboarding', async () => {
		getToken.mockResolvedValue({ role: 'USER', organizationId: null });

		expect(await redirectFor('/dashboard')).toBe('/onboarding');
	});

	it('still keeps non-admins out of admin pages', async () => {
		getToken.mockResolvedValue({ role: 'USER', organizationId: 'org-1' });

		expect(await redirectFor('/admin')).toBe('/');
	});
});
