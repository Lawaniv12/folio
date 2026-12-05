import { safeAuthDestination } from './auth-redirect';

describe('safeAuthDestination', () => {
	it('keeps safe same-app paths and their query strings', () => {
		expect(safeAuthDestination('/books?sort=recent')).toBe('/books?sort=recent');
	});

	it('uses the dashboard for empty or external destinations', () => {
		expect(safeAuthDestination(null)).toBe('/dashboard');
		expect(safeAuthDestination('https://example.com')).toBe('/dashboard');
		expect(safeAuthDestination('//example.com')).toBe('/dashboard');
	});

	it('rejects paths that resolve outside the application origin', () => {
		expect(safeAuthDestination('/\\\\example.com')).toBe('/dashboard');
	});
});
