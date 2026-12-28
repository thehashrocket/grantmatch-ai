'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { signIn } from 'next-auth/react';
import * as z from 'zod';
import { UnverifiedEmailNotice } from '@/components/auth/new-verification-link';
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
import { EMAIL_NOT_VERIFIED } from '@/lib/auth-errors';
import { toast } from 'sonner';

const loginSchema = z.object({
	email: z.email('Please enter a valid email address'),
	password: z.string().min(8, 'Password must be at least 8 characters'),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginForm() {
	const router = useRouter();
	const [isPending, startTransition] = React.useTransition();
	const [unverifiedEmail, setUnverifiedEmail] = React.useState<string | null>(
		null,
	);

	const form = useForm<LoginValues>({
		resolver: zodResolver(loginSchema),
		defaultValues: {
			email: '',
			password: '',
		},
	});

	async function onSubmit(data: LoginValues) {
		setUnverifiedEmail(null);
		startTransition(async () => {
			try {
				const result = await signIn('credentials', {
					email: data.email,
					password: data.password,
					redirect: false,
				});

				if (result?.error === EMAIL_NOT_VERIFIED) {
					setUnverifiedEmail(data.email);
					return;
				}

				if (result?.error) {
					toast.error('Invalid email or password');
					return;
				}

				router.refresh();
				router.push('/');
				toast.success('Logged in successfully');
			} catch {
				toast.error('Something went wrong. Please try again.');
			}
		});
	}

	return (
		<Form {...form}>
			<form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
				<FormField
					control={form.control}
					name="email"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Email</FormLabel>
							<FormControl>
								<Input
									type="email"
									placeholder="name@example.com"
									{...field}
									disabled={isPending}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="password"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Password</FormLabel>
							<FormControl>
								<Input
									type="password"
									placeholder="Enter your password"
									autoComplete="current-password"
									{...field}
									disabled={isPending}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<Button type="submit" className="w-full" disabled={isPending}>
					{isPending ? 'Signing in...' : 'Sign in'}
				</Button>
				{unverifiedEmail && <UnverifiedEmailNotice email={unverifiedEmail} />}
			</form>
		</Form>
	);
}
