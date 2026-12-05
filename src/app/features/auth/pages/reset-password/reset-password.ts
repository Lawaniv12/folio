import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../services/auth';

@Component({
	standalone: true,
	imports: [FormsModule, RouterLink],
	selector: 'app-reset-password',
	styleUrl: '../../auth-flow.scss',
	templateUrl: './reset-password.html',
})
export class ResetPassword implements OnInit {
	private readonly auth = inject(Auth);
	private readonly router = inject(Router);

	protected password = '';
	protected confirmPassword = '';
	protected readonly checkingSession = signal(true);
	protected readonly hasRecoverySession = signal(false);
	protected readonly busy = signal(false);
	protected readonly errorMessage = signal('');

	ngOnInit(): void {
		void this.checkSession();
	}

	protected async updatePassword(): Promise<void> {
		if (!this.hasRecoverySession()) {
			this.errorMessage.set('This password reset link is invalid or has expired. Request a new link to continue.');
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
		try {
			await this.auth.updatePassword(this.password);
			await this.router.navigateByUrl('/dashboard', { replaceUrl: true });
		} catch (error: unknown) {
			this.errorMessage.set(error instanceof Error ? error.message : 'Unable to update your password. Request a new reset link and try again.');
		} finally {
			this.busy.set(false);
		}
	}

	private async checkSession(): Promise<void> {
		try {
			this.hasRecoverySession.set(Boolean(await this.auth.getSession()));
			if (!this.hasRecoverySession()) {
				this.errorMessage.set('This password reset link is invalid or has expired. Request a new link to continue.');
			}
		} catch (error: unknown) {
			this.errorMessage.set(error instanceof Error ? error.message : 'Unable to verify your reset link. Request a new one to continue.');
		} finally {
			this.checkingSession.set(false);
		}
	}
}
