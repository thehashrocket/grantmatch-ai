import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMAIL_NOT_VERIFIED } from './auth-errors';

const { findUnique } = vi.hoisted(() => {
	process.env.GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? 'test-client';
	process.env.GOOGLE_CLIENT_SECRET =
		process.env.GOOGLE_CLIENT_SECRET ?? 'test-secret';
	return { findUnique: vi.fn() };
});

vi.mock('@/lib/db', () => ({ db: { user: { findUnique } } }));
vi.mock('bcryptjs', () => ({
	compare: async (password: string, hash: string) => hash === `#${password}`,
}));

import { authOptions } from './auth';

type Authorize = (credentials: {
	email: string;
	password: string;
}) => Promise<{ id: string } | null>;

const signIn = (password: string) => {
	const credentials = authOptions.providers.find(
		(provider) => provider.type === 'credentials',
	);
	if (!credentials) throw new Error('No password provider is configured');
	const { authorize } = credentials.options as { authorize: Authorize };
	return authorize({ email: 'ada@example.com', password });
};

const account = (emailVerified: Date | null) => ({
	id: 'user-1',
	email: 'ada@example.com',
	password: '#right',
	emailVerified,
	firstName: 'Ada',
	lastName: 'Lovelace',
	role: 'USER',
	organizationId: null,
});

describe('password sign-in', () => {
	beforeEach(() => {
		findUnique.mockReset();
	});

	it('lets a verified account in', async () => {
		findUnique.mockResolvedValue(account(new Date()));

		await expect(signIn('right')).resolves.toMatchObject({ id: 'user-1' });
	});

	it('says the email is unverified only when the password is right', async () => {
		findUnique.mockResolvedValue(account(null));

		await expect(signIn('right')).rejects.toThrow(EMAIL_NOT_VERIFIED);
		await expect(signIn('wrong')).rejects.toThrow('Invalid credentials');
	});
});
