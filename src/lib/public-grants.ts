import { db } from '@/lib/db';
import { openGrantsWhere } from '@/lib/utils/open-grants';
import type { GrantSource, Prisma } from '@/prisma/generated/client';

const PAGE_SIZE = 24;

// Soonest deadline first. Grants without a deadline go last: Postgres already
// sorts nulls last on ASC, but the order is deliberate, so it is spelled out.
// `id` is unique, so tied grants can't repeat or go missing between pages.
const PUBLIC_GRANTS_ORDER = [
	{ deadline: { sort: 'asc', nulls: 'last' } },
	{ createdAt: 'desc' },
	{ id: 'desc' },
] satisfies Prisma.GrantOrderByWithRelationInput[];

export async function getPublicGrants({
	source,
	page = 1,
	limit = PAGE_SIZE,
}: {
	source?: GrantSource;
	page?: number;
	limit?: number;
}) {
	const where = {
		...openGrantsWhere(),
		...(source ? { source } : {}),
	};

	const [grants, total] = await Promise.all([
		db.grant.findMany({
			where,
			select: {
				id: true,
				title: true,
				grantor: true,
				source: true,
				deadline: true,
				deadlineType: true,
				estimatedTotalFunding: true,
				awardFloor: true,
				awardCeiling: true,
				purpose: true,
				eligibleApplicants: true,
				updatedAt: true,
			},
			orderBy: PUBLIC_GRANTS_ORDER,
			skip: (page - 1) * limit,
			take: limit,
		}),
		db.grant.count({ where }),
	]);

	return { grants, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export async function getGrantById(id: string) {
	return db.grant.findUnique({
		where: { id },
		include: { details: true },
	});
}

export async function getIndexableGrantIds() {
	return db.grant.findMany({
		where: openGrantsWhere(),
		select: { id: true, updatedAt: true },
		orderBy: { updatedAt: 'desc' },
		take: 50_000, // Google Sitemaps cap at 50,000 URLs per file
	});
}

export async function getGrantSources(): Promise<GrantSource[]> {
	const results = await db.grant.groupBy({
		by: ['source'],
		where: openGrantsWhere(),
	});
	return results.map((r) => r.source);
}
