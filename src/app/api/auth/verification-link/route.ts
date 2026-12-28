import { NextResponse } from 'next/server';
import * as z from 'zod';
import {
	NEW_LINK_COOLDOWN_MINUTES,
	sendNewVerificationLink,
} from '@/lib/verification-link';

const requestSchema = z.object({
	email: z.email('Please enter a valid email address'),
});

export async function POST(req: Request) {
	const parsed = requestSchema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json(
			{ message: 'Please enter a valid email address' },
			{ status: 422 },
		);
	}

	try {
		await sendNewVerificationLink(parsed.data.email);
	} catch (error) {
		console.error('Failed to send a new verification link:', error);
		return NextResponse.json(
			{
				message:
					"We couldn't send the email just now. Please try again in a few minutes.",
			},
			{ status: 502 },
		);
	}

	// The same answer whether or not anything was sent, so this doesn't say which
	// addresses have accounts.
	return NextResponse.json({
		message: `If that address has an account waiting to be verified, check its inbox and spam folder for our link. You can ask for another in ${NEW_LINK_COOLDOWN_MINUTES} minutes.`,
	});
}
