import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Auth } from '../../services/auth';

@Component({
	standalone: true,
	imports: [FormsModule, RouterLink],
	selector: 'app-forgot-password',
	styleUrl: '../../auth-flow.scss',
	templateUrl: './forgot-password.html',
})
export class ForgotPassword {
	private readonly auth = inject(Auth);

	protected email = '';
	protected readonly busy = signal(false);
	protected readonly message = signal('');
	protected readonly errorMessage = signal('');

	protected async sendResetLink(): Promise<void> {
		const email = this.email.trim();
		if (!email) {
			this.errorMessage.set('Enter the email address associated with your account.');
			return;
		}
		if (this.busy()) return;

		this.busy.set(true);
		this.errorMessage.set('');
		this.message.set('');
		try {
			await this.auth.sendPasswordReset(email);
			this.message.set('If an account exists for that email, a password reset link is on its way. Check your inbox.');
		} catch (error: unknown) {
			this.errorMessage.set(error instanceof Error ? error.message : 'Unable to send a password reset email. Please try again.');
		} finally {
			this.busy.set(false);
		}
	}
}
