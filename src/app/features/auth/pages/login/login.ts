import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Auth } from '../../services/auth';
import { safeAuthDestination } from '../../auth-redirect';

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink],
  selector: 'app-login',
  styleUrl: './login.scss',
  templateUrl: './login.html',
})
export class Login implements OnInit {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected email = '';
  protected password = '';
  protected readonly notice = signal('');
  protected readonly isSigningIn = signal(false);

  ngOnInit(): void {
    void this.redirectIfSignedIn();
  }

  protected async signIn(): Promise<void> {
    const email = this.email.trim();
    if (!email || !this.password) {
      this.notice.set('Enter your email and password to continue.');
      return;
    }
    if (this.isSigningIn()) return;

    this.isSigningIn.set(true);
    this.notice.set('');
    try {
      await this.auth.signIn(email, this.password);
      await this.router.navigateByUrl(this.destination(), { replaceUrl: true });
    } catch (error: unknown) {
      this.notice.set(error instanceof Error ? error.message : 'Unable to sign in. Please try again.');
    } finally {
      this.isSigningIn.set(false);
    }
  }

  private async redirectIfSignedIn(): Promise<void> {
    try {
      if (await this.auth.getSession()) {
        await this.router.navigateByUrl(this.destination(), { replaceUrl: true });
      }
    } catch (error: unknown) {
      this.notice.set(error instanceof Error ? error.message : 'Unable to verify your sign-in session.');
    }
  }

  private destination(): string {
    return safeAuthDestination(this.route.snapshot.queryParamMap.get('returnUrl'));
  }
}
