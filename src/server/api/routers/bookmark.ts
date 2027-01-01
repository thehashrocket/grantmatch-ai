// /src/server/api/routers/bookmark.ts

import { router, protectedProcedure } from '../trpc';
import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import {
	calculateDaysUntilDeadline,
	calculateGrantFitScore,
} from '@/lib/utils/grant-scoring';
import { deriveScorePresentation } from '@/lib/services/score-presentation';
import { normalizeTags } from '@/lib/utils/normalizeTags';
import type { GrantMatch } from '@/lib/types/grant';
import { $Enums, Prisma } from '@/prisma/generated/client';
import type { PrismaClient } from '@/prisma/generated/client';
import { ensureGrantMatches } from '@/server/grants/match/upsertGrantMatch';
import { parseSubscoresJson } from '@/lib/utils/match-explanation';
import { getListingUrl } from '@/lib/utils/listing-url';
import {
	bookmarkListQuery,
	bookmarkStatusesQuery,
	bookmarkTagsQuery,
	countClosedBookmarks,
	grantMatchesQuery,
} from '@/server/bookmarks/queries';

const BOOKMARK_LIMIT = 100;

const bookmarkStatusSchema = z.enum($Enums.BookmarkStatus);
const grantStatusSchema = z.enum($Enums.GrantStatus);

const sortEnum = z.enum([
	'BOOKMARKED_AT_DESC',
	'DEADLINE_ASC',
	'DEADLINE_DESC',
	'TITLE_ASC',
	'AMOUNT_DESC',
	'FIT_DESC',
]);

type BookmarkGrant = NonNullable<
	Awaited<
		ReturnType<ReturnType<typeof bookmarkListQuery>['all']>
	>[number]['grant']
>;

// The tags column allows NULL in the database, which Prisma 7 read as no tags.
const toTagList = (tags: readonly (string | null)[] | null) =>
	(tags ?? []).filter((tag) => tag !== null);

const extractReasonsFromSubscores = (
	subscoresJson: unknown,
): GrantMatch['reasons'] | undefined => {
	const parsed = parseSubscoresJson(subscoresJson);
	if (!parsed?.reasons?.length) return undefined;
	return parsed.reasons;
};

const mapGrantToMatch = (
	grant: BookmarkGrant,
	override?: {
		fitScore?: number;
		explanation?: string | null;
		subscoresJson?: Record<string, unknown> | null;
		reasons?: GrantMatch['reasons'];
	},
): GrantMatch => {
	const fitScore =
		override?.fitScore ??
		grant.fitScore ??
		calculateGrantFitScore({
			estimatedTotalFunding: grant.estimatedTotalFunding ?? null,
			eligibleApplicants: grant.eligibleApplicants ?? null,
			eligibleGeographies: grant.eligibleGeographies ?? null,
			purpose: grant.purpose ?? null,
		});
	const estimatedTotalFunding =
		grant.estimatedTotalFunding === null ||
		grant.estimatedTotalFunding === undefined
			? null
			: Number(grant.estimatedTotalFunding);
	const awardFloor =
		grant.awardFloor === null || grant.awardFloor === undefined
			? null
			: Number(grant.awardFloor);
	const awardCeiling =
		grant.awardCeiling === null || grant.awardCeiling === undefined
			? null
			: Number(grant.awardCeiling);
	const fundingVaries =
		typeof grant.estimatedAwardAmounts === 'string' &&
		/vary/i.test(grant.estimatedAwardAmounts);
	const parsedExplanation = parseSubscoresJson(override?.subscoresJson);
	const subscores =
		parsedExplanation && Object.keys(parsedExplanation.subscores).length > 0
			? parsedExplanation.subscores
			: null;
	const explanation =
		override?.explanation ??
		'Preliminary score based on limited fields (purpose/eligibility may be missing).';
	const scorePresentation = deriveScorePresentation({
		grant: {
			fitScore,
			purpose: grant.purpose,
			eligibleApplicants: grant.eligibleApplicants,
			eligibleGeographies: grant.eligibleGeographies,
			estimatedTotalFunding,
			awardFloor,
			awardCeiling,
			fundingAmount: estimatedTotalFunding,
			deadline: grant.deadline,
			deadlineType: grant.deadlineType,
			fundingVaries,
		},
		subscores,
		fallbackExplanation: explanation,
	});

	return {
		id: grant.id,
		title: grant.title,
		url: getListingUrl(grant)?.href ?? '',
		internalUrl: `/grants/${grant.id}`,
		fitScore,
		explanation,
		subscores,
		subscoresJson: override?.subscoresJson,
		confidence: parsedExplanation?.confidence ?? scorePresentation.confidence,
		scoreSummary: scorePresentation.scoreSummary,
		scoreReasons: scorePresentation.scoreReasons,
		reasons:
			override?.reasons ??
			parsedExplanation?.reasons ??
			(override?.subscoresJson
				? extractReasonsFromSubscores(override.subscoresJson)
				: undefined),
		missing: parsedExplanation?.missing,
		matches: parsedExplanation?.matches,
		fundingAmount: estimatedTotalFunding,
		estimatedTotalFunding,
		awardFloor,
		awardCeiling,
		deadline: grant.deadline ? grant.deadline.toISOString() : null,
		deadlineType: grant.deadlineType,
		daysUntilDeadline: calculateDaysUntilDeadline(grant.deadline ?? null),
		source: grant.source,
		detailsStatus: grant.detailsStatus,
		detailsFetchedAt: grant.detailsFetchedAt
			? grant.detailsFetchedAt.toISOString()
			: null,
		status: grant.status,
		closedAt: grant.closedAt ? grant.closedAt.toISOString() : null,
	};
};

const ensureBookmarkLimit = async (
	prismaClient: PrismaClient,
	userId: string,
) => {
	const count = await prismaClient.grantBookmark.count({
		where: { userId },
	});

	if (count >= BOOKMARK_LIMIT) {
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: 'BOOKMARK_LIMIT_REACHED',
		});
	}
};

const requireUserId = (ctx: {
	session?: { userId?: string | null } | null;
}) => {
	const userId = ctx.session?.userId ?? null;
	if (!userId) {
		throw new TRPCError({ code: 'UNAUTHORIZED' });
	}
	return userId;
};

export const bookmarkRouter = router({
	toggle: protectedProcedure
		.input(z.object({ grantId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const userId = requireUserId(ctx);
			const prismaClient = ctx.prisma;

			const existing = await prismaClient.grantBookmark.findUnique({
				where: {
					userId_grantId: { userId, grantId: input.grantId },
				},
			});

			if (existing) {
				await prismaClient.grantBookmark.delete({
					where: { id: existing.id },
				});
				return { isBookmarked: false as const };
			}

			await ensureBookmarkLimit(prismaClient, userId);

			try {
				const bookmark = await prismaClient.grantBookmark.create({
					data: {
						userId,
						grantId: input.grantId,
						status: $Enums.BookmarkStatus.INTERESTED,
					},
				});

				return {
					isBookmarked: true as const,
					status: bookmark.status,
				};
			} catch (error) {
				if (
					error instanceof Prisma.PrismaClientKnownRequestError &&
					error.code === 'P2002'
				) {
					return {
						isBookmarked: true as const,
						status: $Enums.BookmarkStatus.INTERESTED,
					};
				}
				throw error;
			}
		}),

	setStatus: protectedProcedure
		.input(
			z.object({
				grantId: z.string(),
				status: bookmarkStatusSchema,
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const userId = requireUserId(ctx);
			const prismaClient = ctx.prisma;

			const existing = await prismaClient.grantBookmark.findUnique({
				where: {
					userId_grantId: { userId, grantId: input.grantId },
				},
			});

			if (!existing) {
				await ensureBookmarkLimit(prismaClient, userId);
				const bookmark = await prismaClient.grantBookmark.create({
					data: {
						userId,
						grantId: input.grantId,
						status: input.status,
					},
				});

				return {
					isBookmarked: true as const,
					status: bookmark.status,
				};
			}

			const updated = await prismaClient.grantBookmark.update({
				where: { id: existing.id },
				data: { status: input.status },
			});

			return {
				isBookmarked: true as const,
				status: updated.status,
			};
		}),

	statusMap: protectedProcedure
		.input(z.object({ grantIds: z.array(z.string()) }))
		.query(async ({ ctx, input }) => {
			const userId = requireUserId(ctx);
			if (input.grantIds.length === 0) {
				return {};
			}

			const bookmarks = await bookmarkStatusesQuery(
				userId,
				input.grantIds,
			).all();

			return bookmarks.reduce(
				(acc, bookmark) => {
					acc[bookmark.grantId] = {
						isBookmarked: true as const,
						status: bookmark.status,
						tags: toTagList(bookmark.tags),
					};
					return acc;
				},
				{} as Record<
					string,
					{
						isBookmarked: true;
						status: $Enums.BookmarkStatus;
						tags: string[];
					}
				>,
			);
		}),

	list: protectedProcedure
		.input(
			z
				.object({
					filters: z
						.object({
							bookmarkStatus: z.array(bookmarkStatusSchema).optional(),
							grantStatus: z.array(grantStatusSchema).optional(),
							search: z.string().optional(),
							tagsAny: z.array(z.string()).optional(),
							tagsAll: z.array(z.string()).optional(),
							hasNote: z.boolean().optional(),
						})
						.optional(),
					sort: sortEnum.default('BOOKMARKED_AT_DESC').optional(),
				})
				.optional(),
		)
		.query(async ({ ctx, input }) => {
			const prismaClient = ctx.prisma;
			const userId = requireUserId(ctx);
			const organizationId = ctx.session?.organizationId ?? null;
			const filters = input?.filters;
			const sort = input?.sort ?? 'BOOKMARKED_AT_DESC';

			const tagsAny = normalizeTags(filters?.tagsAny);
			const tagsAll = normalizeTags(filters?.tagsAll);
			const searchTerm = filters?.search?.trim().toLowerCase();

			const rows = await bookmarkListQuery(
				userId,
				{
					bookmarkStatus: filters?.bookmarkStatus,
					grantStatus: filters?.grantStatus,
					tagsAny,
					tagsAll,
				},
				sort,
			).all();
			// A bookmark always has its grant; the check is for the types.
			const bookmarks = rows.flatMap(({ grant, tags, ...row }) =>
				grant ? [{ ...row, grant, tags: toTagList(tags) }] : [],
			);

			const noteFiltered =
				filters?.hasNote === true
					? bookmarks.filter(
							(bookmark) => (bookmark.note ?? '').trim().length > 0,
						)
					: filters?.hasNote === false
						? bookmarks.filter(
								(bookmark) => (bookmark.note ?? '').trim().length === 0,
							)
						: bookmarks;

			const filtered = searchTerm
				? noteFiltered.filter((bookmark) => {
						const note = (bookmark.note ?? '').toLowerCase();
						const tagsText = bookmark.tags.join(' ').toLowerCase();
						const title = bookmark.grant.title.toLowerCase();
						const purpose = (bookmark.grant.purpose ?? '').toLowerCase();
						return (
							title.includes(searchTerm) ||
							purpose.includes(searchTerm) ||
							note.includes(searchTerm) ||
							tagsText.includes(searchTerm)
						);
					})
				: noteFiltered;

			const grantIds = filtered.map((bookmark) => bookmark.grantId);
			let matchMap: Record<
				string,
				{
					fitScore: number;
					explanation: string | null;
					subscoresJson: Record<string, unknown> | null;
					reasons?: GrantMatch['reasons'];
				}
			> = {};

			if (organizationId && grantIds.length > 0) {
				await ensureGrantMatches({
					prisma: prismaClient,
					organizationId,
					grantIds,
				});

				const matches = await grantMatchesQuery(organizationId, grantIds).all();

				matchMap = matches.reduce<typeof matchMap>((acc, match) => {
					const reasons = extractReasonsFromSubscores(match.subscoresJson);
					acc[match.grantId] = {
						fitScore: match.fitScore,
						explanation: match.explanation ?? null,
						subscoresJson:
							typeof match.subscoresJson === 'object' && match.subscoresJson
								? (match.subscoresJson as Record<string, unknown>)
								: null,
						reasons,
					};
					return acc;
				}, {});
			}

			const sorted =
				sort === 'FIT_DESC'
					? [...filtered].sort((a, b) => {
							const scoreA = matchMap[a.grantId]?.fitScore ?? null;
							const scoreB = matchMap[b.grantId]?.fitScore ?? null;
							if (scoreA === null && scoreB === null) return 0;
							if (scoreA === null) return 1;
							if (scoreB === null) return -1;
							if (scoreB !== scoreA) return scoreB - scoreA;
							return b.createdAt.getTime() - a.createdAt.getTime();
						})
					: filtered;

			return {
				items: sorted.map((bookmark) => {
					const match = matchMap[bookmark.grantId];
					return {
						id: bookmark.id,
						status: bookmark.status,
						createdAt: bookmark.createdAt,
						updatedAt: bookmark.updatedAt,
						grantStatus: bookmark.grant.status,
						note: bookmark.note ?? null,
						tags: bookmark.tags,
						grant: mapGrantToMatch(bookmark.grant, {
							fitScore: match?.fitScore,
							explanation: match?.explanation ?? undefined,
							subscoresJson: match?.subscoresJson ?? null,
							reasons: match?.reasons,
						}),
					};
				}),
			};
		}),

	closedSummary: protectedProcedure.query(async ({ ctx }) => {
		const userId = requireUserId(ctx);
		return { closedCount: await countClosedBookmarks(userId) };
	}),

	removeClosed: protectedProcedure.mutation(async ({ ctx }) => {
		const userId = requireUserId(ctx);
		const result = await ctx.prisma.grantBookmark.deleteMany({
			where: {
				userId,
				grant: {
					status: $Enums.GrantStatus.CLOSED,
				},
			},
		});

		return { removedCount: result.count };
	}),

	updateMeta: protectedProcedure
		.input(
			z.object({
				grantId: z.string(),
				note: z.string().max(2000).nullable().optional(),
				tags: z.array(z.string()).optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const userId = requireUserId(ctx);
			const prismaClient = ctx.prisma;
			const normalizedTags = normalizeTags(input.tags);
			const note = input.note === undefined ? undefined : (input.note ?? null);

			let bookmark = await prismaClient.grantBookmark.findUnique({
				where: {
					userId_grantId: { userId, grantId: input.grantId },
				},
			});

			if (!bookmark) {
				await ensureBookmarkLimit(prismaClient, userId);
				bookmark = await prismaClient.grantBookmark.create({
					data: {
						userId,
						grantId: input.grantId,
						status: $Enums.BookmarkStatus.INTERESTED,
						tags: normalizedTags,
						note: note ?? null,
					},
				});
				return {
					isBookmarked: true as const,
					status: bookmark.status,
					note: bookmark.note ?? null,
					tags: bookmark.tags,
				};
			}

			const updated = await prismaClient.grantBookmark.update({
				where: { id: bookmark.id },
				data: {
					...(input.tags !== undefined ? { tags: normalizedTags } : {}),
					...(note !== undefined ? { note } : {}),
				},
			});

			return {
				isBookmarked: true as const,
				status: updated.status,
				note: updated.note ?? null,
				tags: updated.tags,
			};
		}),

	addTag: protectedProcedure
		.input(
			z.object({
				bookmarkId: z.string(),
				tag: z.string(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const userId = requireUserId(ctx);
			const prismaClient = ctx.prisma;

			const bookmark = await prismaClient.grantBookmark.findFirst({
				where: { id: input.bookmarkId, userId },
			});

			if (!bookmark) {
				throw new TRPCError({ code: 'NOT_FOUND' });
			}

			const nextTags = normalizeTags([...bookmark.tags, input.tag]);
			if (nextTags.length === bookmark.tags.length) {
				return { tags: bookmark.tags };
			}

			const updated = await prismaClient.grantBookmark.update({
				where: { id: bookmark.id },
				data: { tags: nextTags },
			});

			return { tags: updated.tags };
		}),

	removeTag: protectedProcedure
		.input(
			z.object({
				bookmarkId: z.string(),
				tag: z.string(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const userId = requireUserId(ctx);
			const prismaClient = ctx.prisma;

			const bookmark = await prismaClient.grantBookmark.findFirst({
				where: { id: input.bookmarkId, userId },
			});

			if (!bookmark) {
				throw new TRPCError({ code: 'NOT_FOUND' });
			}

			const normalized = normalizeTags([input.tag])[0];
			if (!normalized) {
				return { tags: bookmark.tags };
			}

			const nextTags = bookmark.tags.filter((tag) => tag !== normalized);
			if (nextTags.length === bookmark.tags.length) {
				return { tags: bookmark.tags };
			}

			const updated = await prismaClient.grantBookmark.update({
				where: { id: bookmark.id },
				data: { tags: nextTags },
			});

			return { tags: updated.tags };
		}),

	bulkUpdate: protectedProcedure
		.input(
			z.object({
				ids: z.array(z.string()).min(1),
				setStatus: bookmarkStatusSchema.optional(),
				addTags: z.array(z.string()).optional(),
				removeTags: z.array(z.string()).optional(),
				remove: z.boolean().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const userId = requireUserId(ctx);
			const prismaClient = ctx.prisma;
			const addTags = normalizeTags(input.addTags);
			const removeTags = normalizeTags(input.removeTags);

			if (input.remove) {
				const removed = await prismaClient.grantBookmark.deleteMany({
					where: {
						userId,
						id: { in: input.ids },
					},
				});
				return { removedCount: removed.count, updatedCount: 0 };
			}

			const updatedIds = new Set<string>();
			const needsLookup = Boolean(
				input.setStatus || addTags.length || removeTags.length,
			);
			const bookmarks = needsLookup
				? await prismaClient.grantBookmark.findMany({
						where: { userId, id: { in: input.ids } },
						select: { id: true, tags: true },
					})
				: [];

			if (input.setStatus) {
				await prismaClient.grantBookmark.updateMany({
					where: {
						userId,
						id: { in: input.ids },
					},
					data: { status: input.setStatus },
				});
				for (const bookmark of bookmarks) {
					updatedIds.add(bookmark.id);
				}
			}

			if (addTags.length || removeTags.length) {
				for (const bookmark of bookmarks) {
					let nextTags = bookmark.tags;
					if (removeTags.length) {
						nextTags = nextTags.filter((tag) => !removeTags.includes(tag));
					}
					if (addTags.length) {
						nextTags = normalizeTags([...nextTags, ...addTags]);
					}
					const unchanged =
						nextTags.length === bookmark.tags.length &&
						nextTags.every((tag, index) => tag === bookmark.tags[index]);
					if (unchanged) continue;
					await prismaClient.grantBookmark.update({
						where: { id: bookmark.id },
						data: { tags: nextTags },
					});
					updatedIds.add(bookmark.id);
				}
			}

			return { removedCount: 0, updatedCount: updatedIds.size };
		}),

	getMyTags: protectedProcedure.query(async ({ ctx }) => {
		const userId = requireUserId(ctx);
		const bookmarks = await bookmarkTagsQuery(userId).all();

		const counts = new Map<
			string,
			{
				count: number;
				lastUsedAt: Date | null;
			}
		>();

		for (const bookmark of bookmarks) {
			for (const tag of toTagList(bookmark.tags)) {
				const entry = counts.get(tag);
				const lastUsedAt = bookmark.updatedAt ?? null;
				if (!entry) {
					counts.set(tag, { count: 1, lastUsedAt });
					continue;
				}
				counts.set(tag, {
					count: entry.count + 1,
					lastUsedAt:
						entry.lastUsedAt && entry.lastUsedAt > lastUsedAt
							? entry.lastUsedAt
							: lastUsedAt,
				});
			}
		}

		return Array.from(counts.entries())
			.map(([tag, info]) => ({
				tag,
				count: info.count,
				lastUsedAt: info.lastUsedAt,
			}))
			.sort((a, b) => {
				const aTime = a.lastUsedAt?.getTime() ?? 0;
				const bTime = b.lastUsedAt?.getTime() ?? 0;
				if (bTime !== aTime) return bTime - aTime;
				if (b.count !== a.count) return b.count - a.count;
				return a.tag.localeCompare(b.tag);
			});
	}),
});
