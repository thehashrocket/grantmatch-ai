import { describe, expect, it } from 'vitest';
import { isGrantOpen } from './open-grants';

const NOW = new Date('2026-12-26T17:30:00Z');

describe('isGrantOpen', () => {
	const grant = { status: 'OPEN', deadlineType: null, deadline: null };

	it('treats an undated grant with no deadline type as open', () => {
		expect(isGrantOpen(grant, NOW)).toBe(true);
	});

	it('keeps a grant open through its due date', () => {
		const deadline = new Date('2026-12-26T00:00:00Z');
		expect(isGrantOpen({ ...grant, deadline }, NOW)).toBe(true);
	});

	it('keeps a grant open on the evening of its due date in California', () => {
		const deadline = new Date('2026-12-26T00:00:00Z');
		const evening = new Date('2026-12-27T02:17:00Z');
		expect(isGrantOpen({ ...grant, deadline }, evening)).toBe(true);
	});

	it('closes a grant the day after its due date', () => {
		const deadline = new Date('2026-12-25T00:00:00Z');
		expect(isGrantOpen({ ...grant, deadline }, NOW)).toBe(false);
	});

	it('honors either closed marker', () => {
		expect(isGrantOpen({ ...grant, status: 'CLOSED' }, NOW)).toBe(false);
		expect(isGrantOpen({ ...grant, deadlineType: 'CLOSED' }, NOW)).toBe(false);
	});
});
