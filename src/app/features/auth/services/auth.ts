import { Injectable, inject } from '@angular/core';
import type { User } from '@supabase/supabase-js';
import { Supabase } from '../../../core/services/supabase';

export interface SignUpResult {
	user: User;
	verificationRequired: boolean;
}

@Injectable({ providedIn: 'root' })
export class Auth {
	private readonly supabase = inject(Supabase);

	signIn(email: string, password: string): Promise<User> {
		return this.supabase.signIn(email, password);
	}

	async signUp(email: string, password: string, displayName: string): Promise<SignUpResult> {
		const callbackUrl = new URL('/auth/callback', window.location.origin);
		callbackUrl.searchParams.set('next', '/dashboard');

		const { data, error } = await this.supabase.client.auth.signUp({
			email,
			password,
			options: {
				emailRedirectTo: callbackUrl.toString(),
				data: { display_name: displayName.trim() },
			},
		});
		if (error) throw error;
		if (!data.user) throw new Error('Supabase did not return the new account.');

		if (data.session) this.supabase.currentUser.set(data.user);
		return { user: data.user, verificationRequired: !data.session };
	}

	async sendPasswordReset(email: string): Promise<void> {
		const redirectTo = new URL('/reset-password', window.location.origin).toString();
		const { error } = await this.supabase.client.auth.resetPasswordForEmail(email, { redirectTo });
		if (error) throw error;
	}

	async updatePassword(password: string): Promise<User> {
		const { data, error } = await this.supabase.client.auth.updateUser({ password });
		if (error) throw error;
		if (!data.user) throw new Error('Supabase did not return the updated account.');
		this.supabase.currentUser.set(data.user);
		return data.user;
	}

	getSession() {
		return this.supabase.getSession();
	}
}
