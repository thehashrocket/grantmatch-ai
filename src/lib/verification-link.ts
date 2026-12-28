import { db } from '@/lib/db';
import { sendVerificationEmail } from '@/lib/mail';

export const VERIFICATION_LINK_TTL_MS = 24 * 60 * 60 * 1000;
export const NEW_LINK_COOLDOWN_MINUTES = 5;

const COOLDOWN_MS = NEW_LINK_COOLDOWN_MINUTES * 60 * 1000;

/**
 * Emails a fresh verification link to an account that still needs one, then
 * retires that account's older links.
 *
 * Does nothing when there is no such account, when it is already verified, or
 * when a link went out within the cooldown. The caller isn't told which, so it
 * can't pass that on. Throws when the email could not be sent; the older links
 * then keep working and the person can ask again straight away.
 */
export async function sendNewVerificationLink(email: string): Promise<void> {
	const user = await db.user.findUnique({
		where: { email },
		select: { id: true, emailVerified: true },
	});
	if (!user || user.emailVerified) return;

	const token = await db.$transaction(async (tx) => {
		// Locking the user row makes simultaneous requests take turns, so the
		// second one sees the first one's token and stops at the cooldown.
		const [locked] = await tx.$queryRaw<{ emailVerified: Date | null }[]>`
      SELECT "emailVerified" FROM "User" WHERE "id" = ${user.id} FOR UPDATE
    `;
		if (!locked || locked.emailVerified) return null;

		// Tokens don't record when they were made. Every link lasts the same time,
		// so one that expires later than this was made within the cooldown.
		const now = Date.now();
		const recent = await tx.verificationToken.findFirst({
			where: {
				identifier: email,
				expires: { gt: new Date(now + VERIFICATION_LINK_TTL_MS - COOLDOWN_MS) },
			},
		});
		if (recent) return null;

		const created = await tx.verificationToken.create({
			data: {
				identifier: email,
				token: crypto.randomUUID(),
				expires: new Date(now + VERIFICATION_LINK_TTL_MS),
			},
		});
		return created.token;
	});
	if (!token) return;

	try {
		await sendVerificationEmail(email, token);
	} catch (error) {
		await db.verificationToken.deleteMany({ where: { token } });
		throw error;
	}

	await db.verificationToken.deleteMany({
		where: { identifier: email, token: { not: token } },
	});
}
