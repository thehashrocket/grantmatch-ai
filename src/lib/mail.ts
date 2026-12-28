import { Resend } from 'resend';

if (!process.env.RESEND_API_KEY) {
	throw new Error('RESEND_API_KEY is not set');
}

const resend = new Resend(process.env.RESEND_API_KEY);

/**
 * Sends the link that activates an account. Throws when the email could not be
 * sent, so callers can undo whatever depends on it.
 *
 * The link is a credential, so neither it nor the recipient is logged.
 */
export async function sendVerificationEmail(email: string, token: string) {
	const verificationUrl = `${process.env.NEXT_PUBLIC_APP_URL}/verify-email?token=${token}`;

	const { data, error } = await resend.emails.send({
		from:
			process.env.RESEND_FROM_EMAIL ||
			'AI GrantMatch <noreply@aigrantmatch.com>',
		to: email,
		subject: 'Verify your AI GrantMatch account',
		html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h1 style="color: #0066cc;">Welcome to AI GrantMatch!</h1>
          <p>Thank you for signing up. Please verify your email address to get started.</p>
          <div style="margin: 30px 0;">
            <a href="${verificationUrl}" 
               style="background-color: #0066cc; color: white; padding: 12px 24px; 
                      text-decoration: none; border-radius: 4px; display: inline-block;">
              Verify Email Address
            </a>
          </div>
          <p style="color: #666; font-size: 14px;">
            If you didn't create an account with AI GrantMatch, you can safely ignore this email.
          </p>
          <p style="color: #666; font-size: 14px;">
            If the button above doesn't work, copy and paste this link into your browser:
            <br>
            ${verificationUrl}
          </p>
        </div>
      `,
	});

	// Resend reports API failures (quota, sender domain, bad key, outage) in
	// `error` and resolves normally. It does not throw for them.
	if (error) {
		throw new Error(
			`Failed to send verification email: ${error.name}: ${error.message}`,
		);
	}

	console.log('Verification email accepted by Resend:', data.id);
}
