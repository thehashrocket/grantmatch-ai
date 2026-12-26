import { describe, expect, it } from 'vitest';
import { isGrantOpen, openGrantsWhere } from './open-grants';

const NOW = new Date('2026-12-26T17:30:00Z');

describe('openGrantsWhere', () => {
	it('keeps grants with no deadline type, as most synced grants have none', () => {
		expect(openGrantsWhere(NOW).AND).toContainEqual({
			OR: [{ deadlineType: null }, { deadlineType: { not: 'CLOSED' } }],
		});
	});

	it('keeps undated grants and drops past deadlines', () => {
		expect(openGrantsWhere(NOW).AND).toContainEqual({
			OR: [
				{ deadline: null },
				{ deadline: { gte: new Date('2026-12-26T00:00:00Z') } },
			],
		});
	});

	it('drops grants marked closed', () => {
		expect(openGrantsWhere(NOW).status).toEqual({ not: 'CLOSED' });
	});
});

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
		expect(openGrantsWhere(evening).AND).toContainEqual({
			OR: [{ deadline: null }, { deadline: { gte: deadline } }],
		});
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
