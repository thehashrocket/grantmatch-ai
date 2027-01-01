import { and, or } from '@prisma/orm-postgres/orm-client';
import { db8 } from '@/lib/prisma8';
import { $Enums } from '@/prisma/generated/client';

export type BookmarkSort =
	| 'BOOKMARKED_AT_DESC'
	| 'DEADLINE_ASC'
	| 'DEADLINE_DESC'
	| 'TITLE_ASC'
	| 'AMOUNT_DESC'
	| 'FIT_DESC';

export type BookmarkListFilters = {
	bookmarkStatus?: $Enums.BookmarkStatus[];
	grantStatus?: $Enums.GrantStatus[];
	tagsAny: string[];
	tagsAll: string[];
};

// Every bookmark query starts here, so none can reach another user's rows.
function userBookmarks(userId: string) {
	return db8.orm.public.GrantBookmark.where({ userId });
}

export function bookmarkStatusesQuery(userId: string, grantIds: string[]) {
	return userBookmarks(userId)
		.where((b) => b.grantId.in(grantIds))
		.select('grantId', 'status', 'tags');
}

export function bookmarkListQuery(
	userId: string,
	{ bookmarkStatus, grantStatus, tagsAny, tagsAll }: BookmarkListFilters,
	sort: BookmarkSort,
) {
	return sortBookmarks(
		userBookmarks(userId)
			.with(
				(bookmarks) =>
					bookmarkStatus && bookmarks.where((b) => b.status.in(bookmarkStatus)),
			)
			.with(
				(bookmarks) =>
					grantStatus &&
					bookmarks.where((b) =>
						b.grant.some((grant) => grant.status.in(grantStatus)),
					),
			)
			// "All of these tags" wins when both tag filters are set.
			.with(
				(bookmarks) =>
					tagsAny.length > 0 &&
					tagsAll.length === 0 &&
					bookmarks.where((b, { fns }) =>
						or(
							...tagsAny.map((tag) =>
								fns.raw`${tag} = ANY(${b.tags})`.returns('pg/bool@1'),
							),
						),
					),
			)
			.with(
				(bookmarks) =>
					tagsAll.length > 0 &&
					bookmarks.where((b, { fns }) =>
						and(
							...tagsAll.map((tag) =>
								fns.raw`${tag} = ANY(${b.tags})`.returns('pg/bool@1'),
							),
						),
					),
			),
		sort,
	).include('grant', (grant) =>
		grant.select(
			'id',
			'title',
			'url',
			'sourceRecordId',
			'deadline',
			'deadlineType',
			'fitScore',
			'fitScoreVersion',
			'fitScoreComputedAt',
			'source',
			'purpose',
			'estimatedTotalFunding',
			'awardFloor',
			'awardCeiling',
			'estimatedAwardAmounts',
			'eligibleApplicants',
			'eligibleGeographies',
			'status',
			'closedAt',
			'detailsStatus',
			'detailsFetchedAt',
		),
	);
}

type Bookmarks = ReturnType<typeof userBookmarks>;

function sortBookmarks(bookmarks: Bookmarks, sort: BookmarkSort) {
	switch (sort) {
		case 'DEADLINE_ASC':
			return bookmarks.orderBy([
				(b) => b.grant.deadline.asc(),
				(b) => b.id.desc(),
			]);
		case 'DEADLINE_DESC':
			return bookmarks.orderBy([
				(b) => b.grant.deadline.desc(),
				(b) => b.id.desc(),
			]);
		case 'TITLE_ASC':
			return bookmarks.orderBy([
				(b) => b.grant.title.asc(),
				(b) => b.id.desc(),
			]);
		case 'AMOUNT_DESC':
			return bookmarks.orderBy([
				(b) => b.grant.estimatedTotalFunding.desc(),
				(b) => b.id.desc(),
			]);
		default:
			// FIT_DESC is sorted again in memory with the organization's own scores.
			return bookmarks.orderBy([(b) => b.createdAt.desc(), (b) => b.id.desc()]);
	}
}

export async function countClosedBookmarks(userId: string) {
	const { total } = await userBookmarks(userId)
		.where((b) => b.grant.some({ status: $Enums.GrantStatus.CLOSED }))
		.aggregate((bookmarks) => ({ total: bookmarks.count() }));
	return total;
}

export function bookmarkTagsQuery(userId: string) {
	return userBookmarks(userId).select('tags', 'updatedAt');
}

export function grantMatchesQuery(organizationId: string, grantIds: string[]) {
	return db8.orm.public.GrantMatch.where({ organizationId })
		.where((match) => match.grantId.in(grantIds))
		.select('grantId', 'fitScore', 'explanation', 'subscoresJson');
}
