// src/lib/repositories/GrantRepository.ts

import { and, type ModelAccessor, or } from '@prisma/orm-postgres/orm-client';
import { db } from '@/lib/db';
import { db8 } from '@/lib/prisma8';
import { ensureGrantMatches } from '@/server/grants/match/upsertGrantMatch';
import type { GrantSearchFilters } from '@/lib/types/grant';
import { startOfDeadlineDay } from '@/lib/utils/deadline-day';
import type { $Enums } from '@/prisma/generated/client';
import type { Contract } from '@/prisma/generated/prisma8/contract';

const grantFields = [
	'id',
	'title',
	'url',
	'sourceRecordId',
	'deadline',
	'deadlineType',
	'openDate',
	'openDateType',
	'stateAgency',
	'matchFunding',
	'estimatedTotalFunding',
	'awardFloor',
	'awardCeiling',
	'estimatedAwardAmounts',
	'fundsDisbursment',
	'currentAsOf',
	'grantor',
	'portalId',
	'opportunityType',
	'purpose',
	'eligibleApplicants',
	'eligibleGeographies',
	'fitScore',
	'fitScoreVersion',
	'fitScoreComputedAt',
	'createdAt',
	'updatedAt',
	'source',
	'status',
	'closedAt',
	'detailsStatus',
	'detailsFetchedAt',
] as const;

type Sort = GrantSearchFilters['sort'];
type GrantColumns = ModelAccessor<Contract, 'Grant', 'public'>;

export type GrantRecord = Awaited<
	ReturnType<ReturnType<typeof grantsQuery>['all']>
>[number];

export type GrantMatchRecord = {
	fitScore: number;
	subscoresJson: unknown;
	explanation: string | null;
	grant: GrantRecord;
};

export interface GrantRepository {
	findWithFilters(filters: GrantSearchFilters): Promise<GrantRecord[]>;
	findWithFiltersPaginated(
		filters: GrantSearchFilters,
		page: number,
		pageSize: number,
	): Promise<{ grants: GrantRecord[]; total: number }>;
	findWithFiltersPaginatedForOrg(
		filters: GrantSearchFilters,
		page: number,
		pageSize: number,
		organizationId: string,
	): Promise<{ matches: GrantMatchRecord[]; total: number }>;
	findById(id: string): Promise<GrantRecord | null>;
}

export class PrismaGrantRepository implements GrantRepository {
	async findWithFilters(filters: GrantSearchFilters): Promise<GrantRecord[]> {
		return grantsQuery(filters).all();
	}

	async findWithFiltersPaginated(
		filters: GrantSearchFilters,
		page: number,
		pageSize: number,
	): Promise<{ grants: GrantRecord[]; total: number }> {
		const [grants, { total }] = await Promise.all([
			grantsQuery(filters)
				.offset((page - 1) * pageSize)
				.limit(pageSize)
				.all(),
			filteredGrants(filters).aggregate((grants) => ({
				total: grants.count(),
			})),
		]);

		return { grants, total };
	}

	async findWithFiltersPaginatedForOrg(
		filters: GrantSearchFilters,
		page: number,
		pageSize: number,
		organizationId: string,
	): Promise<{ matches: GrantMatchRecord[]; total: number }> {
		const offset = (page - 1) * pageSize;

		// Precompute matches for the slice of grants we’re about to read to keep pagination stable.
		// The fit score filter is left out: it applies to the organization's own scores below.
		const candidates = await sortGrants(
			filteredGrants({ ...filters, minFitScore: '', maxFitScore: '' }),
			filters.sort,
		)
			.select('id')
			.offset(offset)
			.limit(Math.min(pageSize * 2, 200))
			.all();

		if (candidates.length > 0) {
			// Scoring writes, so it still runs on Prisma 7.
			await ensureGrantMatches({
				prisma: db,
				organizationId,
				grantIds: candidates.map((grant) => grant.id),
			});
		}

		const matches = filteredMatches(filters, organizationId);
		const [rows, { total }] = await Promise.all([
			sortMatches(matches, filters.sort)
				.select('fitScore', 'subscoresJson', 'explanation')
				.include('grant', (grant) => grant.select(...grantFields))
				.offset(offset)
				.limit(pageSize)
				.all(),
			matches.aggregate((matches) => ({ total: matches.count() })),
		]);

		return {
			// A match always has its grant; the check is for the types.
			matches: rows.flatMap(({ grant, ...match }) =>
				grant ? [{ ...match, grant }] : [],
			),
			total,
		};
	}

	async findById(id: string): Promise<GrantRecord | null> {
		return db8.orm.public.Grant.where({ id })
			.select(...grantFields)
			.first();
	}
}

function grantsQuery(filters: GrantSearchFilters) {
	return sortGrants(filteredGrants(filters), filters.sort).select(
		...grantFields,
	);
}

function filteredGrants(filters: GrantSearchFilters) {
	const { gte, lte } = fitScoreRange(filters);
	return db8.orm.public.Grant.where(grantFilter(filters))
		.with(
			(grants) => gte !== undefined && grants.where((g) => g.fitScore.gte(gte)),
		)
		.with(
			(grants) => lte !== undefined && grants.where((g) => g.fitScore.lte(lte)),
		);
}

function filteredMatches(filters: GrantSearchFilters, organizationId: string) {
	const { gte, lte } = fitScoreRange(filters);
	return db8.orm.public.GrantMatch.where({ organizationId })
		.where((match) => match.grant.some(grantFilter(filters)))
		.with(
			(matches) =>
				gte !== undefined && matches.where((m) => m.fitScore.gte(gte)),
		)
		.with(
			(matches) =>
				lte !== undefined && matches.where((m) => m.fitScore.lte(lte)),
		);
}

/** Every filter except the fit score, which is a column of the grant or of the match. */
function grantFilter(filters: GrantSearchFilters) {
	const { textSearch, minFunding, maxFunding, source } = filters;
	const deadline = deadlineFilter(filters);

	return (grant: GrantColumns) =>
		and(
			deadline(grant),
			...(textSearch
				? [
						or(
							grant.title.ilike(`%${textSearch}%`),
							grant.purpose.ilike(`%${textSearch}%`),
						),
					]
				: []),
			...(minFunding
				? [grant.estimatedTotalFunding.gte(BigInt(minFunding))]
				: []),
			...(maxFunding
				? [grant.estimatedTotalFunding.lte(BigInt(maxFunding))]
				: []),
			...(source && source !== 'ALL'
				? [grant.source.eq(source as $Enums.GrantSource)]
				: []),
		);
}

function deadlineFilter({
	minDeadline,
	maxDeadline,
	deadlineWithinDays,
}: GrantSearchFilters) {
	const latest = maxDeadline ? new Date(maxDeadline) : null;
	latest?.setHours(23, 59, 59, 999);
	const between = (grant: GrantColumns, start: Date, end: Date | null) =>
		and(grant.deadline.gte(start), ...(end ? [grant.deadline.lte(end)] : []));

	if (minDeadline) {
		const start = new Date(minDeadline);
		start.setHours(0, 0, 0, 0);
		return (grant: GrantColumns) => between(grant, start, latest);
	}

	const today = startOfDeadlineDay();
	const days = Number(deadlineWithinDays);
	if (deadlineWithinDays && days) {
		const end = new Date(today);
		end.setUTCDate(today.getUTCDate() + days);
		end.setUTCHours(23, 59, 59, 999);
		return (grant: GrantColumns) => between(grant, today, end);
	}

	// Otherwise hide past deadlines, and keep grants that have none.
	return (grant: GrantColumns) =>
		or(between(grant, today, latest), grant.deadline.isNull());
}

function fitScoreRange({ minFitScore, maxFitScore }: GrantSearchFilters) {
	const parse = (score?: string) => {
		const value = Number.parseFloat(score ?? '');
		return Number.isNaN(value) ? undefined : value;
	};
	return { gte: parse(minFitScore), lte: parse(maxFitScore) };
}

function sortGrants(grants: ReturnType<typeof filteredGrants>, sort: Sort) {
	switch (sort) {
		case 'DEADLINE_ASC':
			return grants.orderBy([
				(g) => g.deadline.asc({ nulls: 'last' }),
				(g) => g.fitScore.desc({ nulls: 'last' }),
				(g) => g.createdAt.desc(),
			]);
		case 'DEADLINE_DESC':
			return grants.orderBy([
				(g) => g.deadline.desc({ nulls: 'last' }),
				(g) => g.fitScore.desc({ nulls: 'last' }),
				(g) => g.createdAt.desc(),
			]);
		case 'NEWEST':
			return grants.orderBy([
				(g) => g.createdAt.desc(),
				(g) => g.fitScore.desc({ nulls: 'last' }),
				(g) => g.id.desc(),
			]);
		default:
			return grants.orderBy([
				(g) => g.fitScore.desc({ nulls: 'last' }),
				(g) => g.createdAt.desc(),
				(g) => g.id.desc(),
			]);
	}
}

function sortMatches(matches: ReturnType<typeof filteredMatches>, sort: Sort) {
	switch (sort) {
		case 'DEADLINE_ASC':
			return matches.orderBy([
				(m) => m.grant.deadline.asc({ nulls: 'last' }),
				(m) => m.fitScore.desc(),
				(m) => m.grantId.desc(),
			]);
		case 'DEADLINE_DESC':
			return matches.orderBy([
				(m) => m.grant.deadline.desc({ nulls: 'last' }),
				(m) => m.fitScore.desc(),
				(m) => m.grantId.desc(),
			]);
		case 'NEWEST':
			return matches.orderBy([
				(m) => m.grant.createdAt.desc(),
				(m) => m.fitScore.desc(),
				(m) => m.grantId.desc(),
			]);
		default:
			return matches.orderBy([
				(m) => m.fitScore.desc(),
				(m) => m.grantId.desc(),
			]);
	}
}
