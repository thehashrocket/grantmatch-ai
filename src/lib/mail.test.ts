import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { send } = vi.hoisted(() => {
	process.env.RESEND_API_KEY = 're_test';
	return { send: vi.fn() };
});

vi.mock('resend', () => ({
	Resend: class {
		emails = { send };
	},
}));

import { sendVerificationEmail } from './mail';

describe('sendVerificationEmail', () => {
	const log = vi.spyOn(console, 'log');

	beforeEach(() => {
		send.mockReset();
		log.mockReset();
		vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://app.example.com');
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it('emails the verification link', async () => {
		send.mockResolvedValue({ data: { id: 'email-1' }, error: null });

		await sendVerificationEmail('ada@example.com', 'token-1');

		expect(send).toHaveBeenCalledTimes(1);
		expect(send.mock.calls[0][0]).toMatchObject({ to: 'ada@example.com' });
		expect(send.mock.calls[0][0].html).toContain(
			'https://app.example.com/verify-email?token=token-1',
		);
	});

	it('throws when Resend returns an error instead of throwing one', async () => {
		send.mockResolvedValue({
			data: null,
			error: {
				name: 'daily_quota_exceeded',
				message: 'quota',
				statusCode: 429,
			},
		});

		await expect(
			sendVerificationEmail('ada@example.com', 'token-1'),
		).rejects.toThrow('daily_quota_exceeded');
		expect(log).not.toHaveBeenCalled();
	});

	it('throws when the request itself fails', async () => {
		send.mockRejectedValue(new Error('network down'));

		await expect(
			sendVerificationEmail('ada@example.com', 'token-1'),
		).rejects.toThrow('network down');
	});

	it('keeps the link and the recipient out of the logs', async () => {
		send.mockResolvedValue({ data: { id: 'email-1' }, error: null });

		await sendVerificationEmail('ada@example.com', 'token-1');

		const logged = JSON.stringify(log.mock.calls);
		expect(logged).not.toContain('token-1');
		expect(logged).not.toContain('ada@example.com');
	});
});
