import { describe, expect, it, vi } from 'vitest';

import { $Enums } from '@/prisma/generated/client';
import type { NormalizedGrantInput } from '@/server/grants/ingest/types';
import { upsertGrantFromNormalized } from '@/server/grants/ingest/upsertGrant';

const run = { id: 'run-1', source: $Enums.GrantSource.CALIFORNIA };

const incoming: NormalizedGrantInput = {
	source: $Enums.GrantSource.CALIFORNIA,
	sourceRecordId: '101',
	url: 'https://example.ca.gov/garden',
	title: 'Community Garden Grant',
	grantor: 'Department of Gardens',
	status: $Enums.GrantStatus.OPEN,
	closedAt: null,
	contentHash: 'same-hash',
	lastSeenAt: new Date('2026-12-26T02:17:00Z'),
};

function setup(saved: Record<string, unknown>) {
	const existing = {
		id: 'grant-1',
		...incoming,
		deadline: null,
		deadlineType: null,
		...saved,
	};
	const update = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
		...existing,
		...data,
	}));
	const prisma = {
		grant: { findUnique: vi.fn().mockResolvedValue(existing), update },
		grantChange: { create: vi.fn() },
		grantDetail: {},
	} as unknown as Parameters<typeof upsertGrantFromNormalized>[0];
	return { prisma, savedData: () => update.mock.calls[0][0].data };
}

describe('upsertGrantFromNormalized', () => {
	const closedAt = new Date('2026-12-26T00:00:00Z');

	it('reopens a grant that was closed too early, and clears its closed date', async () => {
		const { prisma, savedData } = setup({
			status: $Enums.GrantStatus.CLOSED,
			closedAt,
		});

		const result = await upsertGrantFromNormalized(prisma, run, incoming);

		expect(result.reopened).toBe(true);
		expect(savedData()).toMatchObject({
			status: $Enums.GrantStatus.OPEN,
			closedAt: null,
		});
	});

	it('clears a closed date left on a grant that is already open', async () => {
		const { prisma, savedData } = setup({ closedAt });

		const result = await upsertGrantFromNormalized(prisma, run, incoming);

		expect(result.unchanged).toBe(true);
		expect(savedData()).toMatchObject({ closedAt: null });
	});

	it('keeps the closed date of a grant that stays closed', async () => {
		const { prisma, savedData } = setup({
			status: $Enums.GrantStatus.CLOSED,
			closedAt,
		});

		await upsertGrantFromNormalized(prisma, run, {
			...incoming,
			status: $Enums.GrantStatus.CLOSED,
			closedAt: new Date('2026-12-27T02:17:00Z'),
		});

		expect(savedData()).toMatchObject({ closedAt });
	});

	it('saves the deadline type on a grant that is already stored', async () => {
		const { prisma, savedData } = setup({ contentHash: 'old-hash' });

		await upsertGrantFromNormalized(prisma, run, {
			...incoming,
			deadlineType: $Enums.GrantDeadlineType.ONGOING,
		});

		expect(savedData()).toMatchObject({
			deadlineType: $Enums.GrantDeadlineType.ONGOING,
		});
	});

	it("puts back an agency's name that was replaced, without rewriting the grant", async () => {
		const { prisma, savedData } = setup({
			grantor: 'Jordan Example, Program Specialist',
			currentAsOf: new Date('2026-12-01T00:00:00Z'),
			awardCeiling: BigInt(50000),
		});

		const result = await upsertGrantFromNormalized(prisma, run, incoming);

		expect(result).toEqual({ unchanged: true });
		expect(savedData()).toMatchObject({ grantor: 'Department of Gardens' });
		// Prisma skips undefined, so what the feed leaves out stays saved.
		expect(savedData().currentAsOf).toBeUndefined();
		expect(savedData()).not.toHaveProperty('awardCeiling');
		expect(prisma.grant.update).toHaveBeenCalledTimes(1);
		expect(prisma.grantChange.create).not.toHaveBeenCalled();
	});
});
