import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type User = { id: string; email: string; emailVerified: Date | null };
type Token = { identifier: string; token: string; expires: Date };
type TokenWhere = {
	identifier?: string;
	token?: string | { not: string };
	expires?: { gt: Date };
};

const { sendVerificationEmail, store, db } = vi.hoisted(() => {
	const store = { users: [] as User[], tokens: [] as Token[] };

	const matches = (row: Token, where: TokenWhere) => {
		if (where.identifier && row.identifier !== where.identifier) return false;
		if (typeof where.token === 'string' && row.token !== where.token) {
			return false;
		}
		if (typeof where.token === 'object' && row.token === where.token.not) {
			return false;
		}
		return !where.expires || row.expires > where.expires.gt;
	};

	const db = {
		user: {
			findUnique: vi.fn(
				async ({ where }: { where: { email: string } }) =>
					store.users.find((user) => user.email === where.email) ?? null,
			),
		},
		verificationToken: {
			findFirst: vi.fn(
				async ({ where }: { where: TokenWhere }) =>
					store.tokens.find((row) => matches(row, where)) ?? null,
			),
			create: vi.fn(async ({ data }: { data: Token }) => {
				store.tokens.push(data);
				return data;
			}),
			deleteMany: vi.fn(async ({ where }: { where: TokenWhere }) => {
				store.tokens = store.tokens.filter((row) => !matches(row, where));
			}),
		},
		$queryRaw: vi.fn(async (_sql: TemplateStringsArray, id: string) =>
			store.users.filter((user) => user.id === id),
		),
		$transaction: vi.fn(async (run: (tx: unknown) => Promise<unknown>) =>
			run(db),
		),
	};

	return { sendVerificationEmail: vi.fn(), store, db };
});

vi.mock('@/lib/db', () => ({ db }));
vi.mock('@/lib/mail', () => ({ sendVerificationEmail }));

import {
	NEW_LINK_COOLDOWN_MINUTES,
	sendNewVerificationLink,
	VERIFICATION_LINK_TTL_MS,
} from './verification-link';

const EMAIL = 'ada@example.com';
const NOW = new Date('2026-12-28T12:00:00Z');

/** A link that went out this many minutes ago. */
const linkSent = (minutesAgo: number): Token => ({
	identifier: EMAIL,
	token: `sent-${minutesAgo}-minutes-ago`,
	expires: new Date(
		NOW.getTime() - minutesAgo * 60_000 + VERIFICATION_LINK_TTL_MS,
	),
});

describe('sendNewVerificationLink', () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
		store.users = [{ id: 'user-1', email: EMAIL, emailVerified: null }];
		store.tokens = [];
		sendVerificationEmail.mockReset();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('emails a fresh link and retires the older ones', async () => {
		store.tokens = [linkSent(60), linkSent(60 * 48)];

		await sendNewVerificationLink(EMAIL);

		expect(store.tokens).toHaveLength(1);
		const [{ token, expires }] = store.tokens;
		expect(sendVerificationEmail).toHaveBeenCalledExactlyOnceWith(EMAIL, token);
		expect(expires.getTime()).toBe(NOW.getTime() + VERIFICATION_LINK_TTL_MS);
	});

	it('leaves other accounts’ links alone', async () => {
		const other = { ...linkSent(60), identifier: 'grace@example.com' };
		store.tokens = [other];

		await sendNewVerificationLink(EMAIL);

		expect(store.tokens).toContain(other);
	});

	it('helps an account that has no link at all', async () => {
		await sendNewVerificationLink(EMAIL);

		expect(sendVerificationEmail).toHaveBeenCalledTimes(1);
	});

	it('sends nothing to an address without an account', async () => {
		await sendNewVerificationLink('nobody@example.com');

		expect(sendVerificationEmail).not.toHaveBeenCalled();
		expect(store.tokens).toHaveLength(0);
	});

	it('sends nothing to a verified account', async () => {
		store.users[0].emailVerified = NOW;

		await sendNewVerificationLink(EMAIL);

		expect(sendVerificationEmail).not.toHaveBeenCalled();
	});

	it('sends nothing when the account is verified before the lock', async () => {
		db.$queryRaw.mockResolvedValueOnce([
			{ id: 'user-1', email: EMAIL, emailVerified: NOW },
		]);

		await sendNewVerificationLink(EMAIL);

		expect(sendVerificationEmail).not.toHaveBeenCalled();
		expect(store.tokens).toHaveLength(0);
	});

	it('waits out the cooldown and keeps the link already sent', async () => {
		const recent = linkSent(NEW_LINK_COOLDOWN_MINUTES - 1);
		store.tokens = [recent];

		await sendNewVerificationLink(EMAIL);

		expect(sendVerificationEmail).not.toHaveBeenCalled();
		expect(store.tokens).toEqual([recent]);
	});

	it('sends again once the cooldown is over', async () => {
		store.tokens = [linkSent(NEW_LINK_COOLDOWN_MINUTES)];

		await sendNewVerificationLink(EMAIL);

		expect(sendVerificationEmail).toHaveBeenCalledTimes(1);
	});

	it('keeps the older link and skips the cooldown when sending fails', async () => {
		const older = linkSent(60);
		store.tokens = [older];
		sendVerificationEmail.mockRejectedValueOnce(new Error('quota'));

		await expect(sendNewVerificationLink(EMAIL)).rejects.toThrow('quota');
		expect(store.tokens).toEqual([older]);

		await sendNewVerificationLink(EMAIL);
		expect(sendVerificationEmail).toHaveBeenCalledTimes(2);
		expect(store.tokens).not.toContain(older);
	});
});
