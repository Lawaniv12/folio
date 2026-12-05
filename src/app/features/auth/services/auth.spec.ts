import { TestBed } from '@angular/core/testing';
import { Supabase } from '../../../core/services/supabase';
import { Auth } from './auth';

describe('Auth', () => {
	const signUp = vi.fn();
	const resetPasswordForEmail = vi.fn();
	const updateUser = vi.fn();
	const currentUserSet = vi.fn();
	const supabaseMock = {
		client: { auth: { signUp, resetPasswordForEmail, updateUser } },
		currentUser: { set: currentUserSet },
		getSession: vi.fn(),
		signIn: vi.fn(),
	};

	beforeEach(() => {
		signUp.mockReset();
		resetPasswordForEmail.mockReset();
		updateUser.mockReset();
		currentUserSet.mockReset();
		supabaseMock.getSession.mockReset();
		supabaseMock.signIn.mockReset();
		TestBed.configureTestingModule({
			providers: [{ provide: Supabase, useValue: supabaseMock }],
		});
	});

	it('registers with the email-verification callback and reports when verification is required', async () => {
		signUp.mockResolvedValue({ data: { user: { id: 'user-1' }, session: null }, error: null });
		const result = await TestBed.inject(Auth).signUp('author@example.com', 'long-password', 'A. Author');
		const options = signUp.mock.calls[0]?.[0].options;

		expect(result.verificationRequired).toBe(true);
		expect(options.data).toEqual({ display_name: 'A. Author' });
		expect(options.emailRedirectTo).toBe(`${window.location.origin}/auth/callback?next=%2Fdashboard`);
	});

	it('sends password recovery emails to the password reset route', async () => {
		resetPasswordForEmail.mockResolvedValue({ error: null });

		await TestBed.inject(Auth).sendPasswordReset('author@example.com');

		expect(resetPasswordForEmail).toHaveBeenCalledWith(
			'author@example.com',
			{ redirectTo: `${window.location.origin}/reset-password` },
		);
	});

	it('surfaces Supabase errors from the password recovery request', async () => {
		resetPasswordForEmail.mockResolvedValue({ error: new Error('Email service unavailable') });

		await expect(TestBed.inject(Auth).sendPasswordReset('author@example.com')).rejects.toThrow('Email service unavailable');
	});
});
