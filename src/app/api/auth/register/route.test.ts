import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;

const { send, store, db } = vi.hoisted(() => {
	process.env.RESEND_API_KEY = 're_test';

	const store = { users: [] as Row[], tokens: [] as Row[] };
	const remove = (rows: Row[], key: string, value: unknown) => {
		const index = rows.findIndex((row) => row[key] === value);
		if (index === -1) throw new Error('Record to delete does not exist');
		return rows.splice(index, 1)[0];
	};

	return {
		send: vi.fn(),
		store,
		db: {
			user: {
				findUnique: vi.fn(
					async ({ where }: { where: { email: string } }) =>
						store.users.find((user) => user.email === where.email) ?? null,
				),
				create: vi.fn(async ({ data }: { data: Row }) => {
					const user = { id: `user-${store.users.length + 1}`, ...data };
					store.users.push(user);
					return user;
				}),
				delete: vi.fn(async ({ where }: { where: { id: string } }) =>
					remove(store.users, 'id', where.id),
				),
			},
			verificationToken: {
				create: vi.fn(async ({ data }: { data: Row }) => {
					store.tokens.push(data);
					return data;
				}),
				delete: vi.fn(async ({ where }: { where: { token: string } }) =>
					remove(store.tokens, 'token', where.token),
				),
			},
			$transaction: vi.fn((operations: Promise<unknown>[]) =>
				Promise.all(operations),
			),
		},
	};
});

vi.mock('@/lib/db', () => ({ db }));
vi.mock('bcryptjs', () => ({ hash: async () => 'hashed' }));
// Only Resend is faked, so these tests cover the route and src/lib/mail.ts
// together. That seam is where the rollback used to get lost.
vi.mock('resend', () => ({
	Resend: class {
		emails = { send };
	},
}));

import { POST } from './route';

const register = () =>
	POST(
		new Request('https://app.example.com/api/auth/register', {
			method: 'POST',
			body: JSON.stringify({
				firstName: 'Ada',
				lastName: 'Lovelace',
				email: 'ada@example.com',
				password: 'Correct-Horse-9',
			}),
		}),
	);

const quotaExceeded = {
	data: null,
	error: { name: 'daily_quota_exceeded', message: 'quota', statusCode: 429 },
};

describe('POST /api/auth/register', () => {
	beforeEach(() => {
		store.users.length = 0;
		store.tokens.length = 0;
		send.mockReset();
		vi.spyOn(console, 'log').mockImplementation(() => {});
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});

	it('creates the account when the email is sent', async () => {
		send.mockResolvedValue({ data: { id: 'email-1' }, error: null });

		const response = await register();

		expect(response.status).toBe(201);
		expect(store.users).toHaveLength(1);
		expect(store.tokens).toHaveLength(1);
	});

	it('leaves nothing behind when Resend returns an error', async () => {
		send.mockResolvedValue(quotaExceeded);

		const response = await register();

		expect(response.status).toBe(502);
		expect((await response.json()).message).toContain(
			"your account wasn't created",
		);
		expect(store.users).toHaveLength(0);
		expect(store.tokens).toHaveLength(0);
	});

	it('lets the same address register again after a failed email', async () => {
		send.mockResolvedValueOnce(quotaExceeded);
		send.mockResolvedValueOnce({ data: { id: 'email-1' }, error: null });

		expect((await register()).status).toBe(502);
		expect((await register()).status).toBe(201);
		expect(store.users).toHaveLength(1);
	});
});
