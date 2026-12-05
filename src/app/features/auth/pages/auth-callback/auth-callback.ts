import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Auth } from '../../services/auth';
import { safeAuthDestination } from '../../auth-redirect';

@Component({
	standalone: true,
	imports: [RouterLink],
	selector: 'app-auth-callback',
	styleUrl: '../../auth-flow.scss',
	templateUrl: './auth-callback.html',
})
export class AuthCallback implements OnInit {
	private readonly auth = inject(Auth);
	private readonly route = inject(ActivatedRoute);
	private readonly router = inject(Router);

	protected readonly checking = signal(true);
	protected readonly errorMessage = signal('');

	ngOnInit(): void {
		void this.completeAuthentication();
	}

	private async completeAuthentication(): Promise<void> {
		try {
			const urlError = this.readUrlError();
			if (urlError) throw new Error(urlError);
			if (!await this.auth.getSession()) {
				throw new Error('The verification link is invalid or has expired. Sign in or request a new email link.');
			}
			const destination = safeAuthDestination(this.route.snapshot.queryParamMap.get('next'));
			await this.router.navigateByUrl(destination, { replaceUrl: true });
		} catch (error: unknown) {
			this.errorMessage.set(error instanceof Error ? error.message : 'Unable to verify this link. Please try again.');
		} finally {
			this.checking.set(false);
		}
	}

	private readUrlError(): string {
		const queryError = this.route.snapshot.queryParamMap.get('error_description');
		if (queryError) return queryError;

		const fragment = this.route.snapshot.fragment;
		if (!fragment) return '';
		return new URLSearchParams(fragment).get('error_description') ?? '';
	}
}
