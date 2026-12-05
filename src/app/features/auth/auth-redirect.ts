const defaultDestination = '/dashboard';

export function safeAuthDestination(value: string | null | undefined): string {
	if (!value || !value.startsWith('/') || value.startsWith('//')) return defaultDestination;

	try {
		const candidate = new URL(value, 'https://folio.invalid');
		if (candidate.origin !== 'https://folio.invalid') return defaultDestination;
		return `${candidate.pathname}${candidate.search}${candidate.hash}`;
	} catch {
		return defaultDestination;
	}
}
