import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { db } = vi.hoisted(() => ({
	db: {
		verificationToken: { findUnique: vi.fn(), delete: vi.fn() },
		user: { update: vi.fn() },
		$transaction: vi.fn(),
	},
}));

vi.mock('@/lib/db', () => ({ db }));

import VerifyEmailPage from './page';

const render = async (token?: string) =>
	renderToStaticMarkup(
		await VerifyEmailPage({ searchParams: Promise.resolve({ token }) }),
	);

const link = (expires: Date) => ({
	identifier: 'ada@example.com',
	token: 'token-1',
	expires,
});

describe('VerifyEmailPage', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('verifies a working link and offers only sign-in', async () => {
		db.verificationToken.findUnique.mockResolvedValue(
			link(new Date(Date.now() + 60_000)),
		);

		const html = await render('token-1');

		expect(db.$transaction).toHaveBeenCalledTimes(1);
		expect(html).toContain('Email Verified!');
		expect(html).not.toContain('Send a new link');
	});

	it('offers a new link when the link has expired', async () => {
		db.verificationToken.findUnique.mockResolvedValue(
			link(new Date(Date.now() - 60_000)),
		);

		const html = await render('token-1');

		expect(db.$transaction).not.toHaveBeenCalled();
		expect(html).toContain('This link has expired.');
		expect(html).toContain('Send a new link');
	});

	it('offers a new link when the link is unknown', async () => {
		db.verificationToken.findUnique.mockResolvedValue(null);

		const html = await render('token-1');

		expect(html).toContain('This link is no longer valid.');
		expect(html).toContain('Send a new link');
	});

	it('offers a new link when opened without one', async () => {
		const html = await render();

		expect(db.verificationToken.findUnique).not.toHaveBeenCalled();
		expect(html).toContain('Verify Your Email');
		expect(html).toContain('Send a new link');
	});
});
