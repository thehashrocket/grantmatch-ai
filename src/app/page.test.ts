import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getServerSession } = vi.hoisted(() => ({
	getServerSession: vi.fn(),
}));

vi.mock('next-auth', () => ({ getServerSession }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));

import Home from './page';

const renderHome = async () => renderToStaticMarkup(await Home());

describe('Home', () => {
	beforeEach(() => {
		getServerSession.mockReset();
	});

	it('asks signed-out visitors to sign up', async () => {
		getServerSession.mockResolvedValue(null);

		const html = await renderHome();

		expect(html).toContain('href="/register"');
		expect(html).toContain('href="/login"');
		expect(html).not.toContain('href="/dashboard"');
	});

	it('sends signed-in visitors to the dashboard instead', async () => {
		getServerSession.mockResolvedValue({ user: { email: 'a@example.com' } });

		const html = await renderHome();

		expect(html).toContain('href="/dashboard"');
		expect(html).not.toContain('href="/register"');
		expect(html).not.toContain('href="/login"');
	});
});
