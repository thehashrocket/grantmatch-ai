'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';

type Result = { ok: boolean; message: string };

async function requestNewLink(email: string): Promise<Result> {
	const fallback = 'Something went wrong. Please try again.';
	try {
		const response = await fetch('/api/auth/verification-link', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email }),
		});
		const body = await response.json();
		return { ok: response.ok, message: body.message || fallback };
	} catch {
		return { ok: false, message: fallback };
	}
}

function useNewLinkRequest() {
	const [isPending, setIsPending] = React.useState(false);
	const [result, setResult] = React.useState<Result | null>(null);

	async function send(email: string) {
		setIsPending(true);
		setResult(null);
		setResult(await requestNewLink(email));
		setIsPending(false);
	}

	return { isPending, result, send };
}

function ResultMessage({ result }: { result: Result | null }) {
	return (
		<p
			aria-live="polite"
			className={
				result?.ok === false
					? 'text-sm text-destructive'
					: 'text-sm text-muted-foreground'
			}
		>
			{result?.message}
		</p>
	);
}

/** Shown on the sign-in form once the password for `email` has been accepted. */
export function UnverifiedEmailNotice({ email }: { email: string }) {
	const { isPending, result, send } = useNewLinkRequest();

	return (
		<div className="space-y-3 rounded-lg border p-4">
			<p className="text-sm">
				Your email isn&apos;t verified yet. Open the link we sent to {email}, or
				get a new one.
			</p>
			{!result?.ok && (
				<Button
					type="button"
					variant="outline"
					className="w-full"
					disabled={isPending}
					onClick={() => send(email)}
				>
					{isPending ? 'Sending...' : 'Send a new link'}
				</Button>
			)}
			<ResultMessage result={result} />
		</div>
	);
}

const newLinkSchema = z.object({
	email: z.email('Please enter a valid email address'),
});

type NewLinkValues = z.infer<typeof newLinkSchema>;

export function NewVerificationLinkForm() {
	const { isPending, result, send } = useNewLinkRequest();
	const form = useForm<NewLinkValues>({
		resolver: zodResolver(newLinkSchema),
		defaultValues: { email: '' },
	});

	return (
		<Form {...form}>
			<form
				onSubmit={form.handleSubmit(({ email }) => send(email))}
				className="space-y-4"
			>
				<FormField
					control={form.control}
					name="email"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Email you signed up with</FormLabel>
							<FormControl>
								<Input
									type="email"
									placeholder="name@example.com"
									autoComplete="email"
									{...field}
									disabled={isPending}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<Button type="submit" className="w-full" disabled={isPending}>
					{isPending ? 'Sending...' : 'Send a new link'}
				</Button>
				<ResultMessage result={result} />
			</form>
		</Form>
	);
}
