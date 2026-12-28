import { beforeEach, describe, expect, it, vi } from 'vitest';

const { sendNewVerificationLink } = vi.hoisted(() => ({
	sendNewVerificationLink: vi.fn(),
}));

vi.mock('@/lib/verification-link', () => ({
	NEW_LINK_COOLDOWN_MINUTES: 5,
	sendNewVerificationLink,
}));

import { POST } from './route';

const post = (body: string) =>
	POST(
		new Request('https://app.example.com/api/auth/verification-link', {
			method: 'POST',
			body,
		}),
	);

describe('POST /api/auth/verification-link', () => {
	beforeEach(() => {
		sendNewVerificationLink.mockReset();
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});

	it('asks for a link and does not say whether the account exists', async () => {
		const response = await post(JSON.stringify({ email: 'ada@example.com' }));

		expect(sendNewVerificationLink).toHaveBeenCalledExactlyOnceWith(
			'ada@example.com',
		);
		expect(response.status).toBe(200);
		expect((await response.json()).message).toMatch(/^If that address has/);
	});

	it.each([
		['an invalid address', JSON.stringify({ email: 'nope' })],
		['no address', '{}'],
		['a body that is not JSON', 'nope'],
	])('turns away %s', async (_label, body) => {
		const response = await post(body);

		expect(response.status).toBe(422);
		expect(sendNewVerificationLink).not.toHaveBeenCalled();
	});

	it('says so when the email could not be sent', async () => {
		sendNewVerificationLink.mockRejectedValue(new Error('quota'));

		const response = await post(JSON.stringify({ email: 'ada@example.com' }));

		expect(response.status).toBe(502);
		expect((await response.json()).message).toContain("couldn't send");
	});
});
