import { and, or } from '@prisma/orm-postgres/orm-client';
import { db8 } from '@/lib/prisma8';
import { startOfDeadlineDay } from '@/lib/utils/deadline-day';
import type { GrantSource } from '@/prisma/generated/client';

const PAGE_SIZE = 24;

/**
 * Grants that are still open. `isGrantOpen` is the same rule for a grant
 * already in memory.
 *
 * `deadlineType` is nullable and most synced grants have none. In SQL,
 * `NULL <> 'CLOSED'` is not true, so a bare `neq('CLOSED')` silently drops
 * every one of them. The null branch keeps them.
 */
export function openGrants(now = new Date()) {
	return db8.orm.public.Grant.where((grant) =>
		and(
			grant.status.neq('CLOSED'),
			or(grant.deadlineType.isNull(), grant.deadlineType.neq('CLOSED')),
			or(grant.deadline.isNull(), grant.deadline.gte(startOfDeadlineDay(now))),
		),
	);
}

function openGrantsFrom(source?: GrantSource) {
	return openGrants().with((grants) => source && grants.where({ source }));
}

export function publicGrantsQuery({
	source,
	page = 1,
	limit = PAGE_SIZE,
}: {
	source?: GrantSource;
	page?: number;
	limit?: number;
}) {
	return (
		openGrantsFrom(source)
			// Soonest deadline first. Grants without a deadline go last: Postgres
			// already sorts nulls last on ASC, but the order is deliberate, so it is
			// spelled out. `id` is unique, so tied grants can't repeat or go missing
			// between pages.
			.orderBy([
				(grant) => grant.deadline.asc({ nulls: 'last' }),
				(grant) => grant.createdAt.desc(),
				(grant) => grant.id.desc(),
			])
			.offset((page - 1) * limit)
			.limit(limit)
			.select(
				'id',
				'title',
				'grantor',
				'source',
				'deadline',
				'deadlineType',
				'estimatedTotalFunding',
				'awardFloor',
				'awardCeiling',
				'purpose',
				'eligibleApplicants',
				'updatedAt',
			)
	);
}

export async function getPublicGrants({
	source,
	page = 1,
	limit = PAGE_SIZE,
}: {
	source?: GrantSource;
	page?: number;
	limit?: number;
}) {
	const [grants, { total }] = await Promise.all([
		publicGrantsQuery({ source, page, limit }).all(),
		openGrantsFrom(source).aggregate((grants) => ({ total: grants.count() })),
	]);

	return { grants, total, page, limit, totalPages: Math.ceil(total / limit) };
}

/** One grant, open or closed, with everything its page shows. */
export async function getGrantById(id: string) {
	return db8.orm.public.Grant.where({ id })
		.include('details')
		.include('attachments')
		.first();
}

export type PublicGrant = NonNullable<Awaited<ReturnType<typeof getGrantById>>>;

export function indexableGrantsQuery() {
	return openGrants()
		.orderBy((grant) => grant.updatedAt.desc())
		.limit(50_000) // Google Sitemaps cap at 50,000 URLs per file
		.select('id', 'updatedAt');
}

export async function getIndexableGrantIds() {
	return indexableGrantsQuery().all();
}

export async function getGrantSources(): Promise<GrantSource[]> {
	const results = await openGrants()
		.groupBy('source')
		.aggregate((grants) => ({ total: grants.count() }));
	return results.map((r) => r.source);
}
