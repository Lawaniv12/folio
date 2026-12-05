import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../services/auth';

@Component({
	standalone: true,
	imports: [FormsModule, RouterLink],
	selector: 'app-register',
	styleUrl: '../../auth-flow.scss',
	templateUrl: './register.html',
})
export class Register {
	private readonly auth = inject(Auth);
	private readonly router = inject(Router);

	protected displayName = '';
	protected email = '';
	protected password = '';
	protected confirmPassword = '';
	protected readonly busy = signal(false);
	protected readonly message = signal('');
	protected readonly errorMessage = signal('');

	protected async register(): Promise<void> {
		const displayName = this.displayName.trim();
		const email = this.email.trim();
		if (!displayName || !email || !this.password) {
			this.errorMessage.set('Enter your name, email address, and password to continue.');
			return;
		}
		if (this.password.length < 8) {
			this.errorMessage.set('Choose a password with at least 8 characters.');
			return;
		}
		if (this.password !== this.confirmPassword) {
			this.errorMessage.set('Your passwords do not match.');
			return;
		}
		if (this.busy()) return;

		this.busy.set(true);
		this.errorMessage.set('');
		this.message.set('');
		try {
			const result = await this.auth.signUp(email, this.password, displayName);
			if (result.verificationRequired) {
				this.message.set('Your account has been created. Check your email and follow the verification link to finish signing up.');
				return;
			}
			await this.router.navigateByUrl('/dashboard', { replaceUrl: true });
		} catch (error: unknown) {
			this.errorMessage.set(error instanceof Error ? error.message : 'Unable to create your account. Please try again.');
		} finally {
			this.busy.set(false);
		}
	}
}
