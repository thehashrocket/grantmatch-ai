import type { $Enums } from '@/prisma/generated/client';
import { db8 } from '@/lib/prisma8';
import { toTagList, userBookmarks } from './queries';

type NewBookmark = {
	grantId: string;
	status: $Enums.BookmarkStatus;
	tags?: string[];
	note?: string | null;
};

type BookmarkChanges = {
	status?: $Enums.BookmarkStatus;
	tags?: string[];
	note?: string | null;
};

// Every function takes the user and filters by them, so no change can reach
// another user's bookmark, even with its id.

export async function findBookmark(
	userId: string,
	by: { id: string } | { grantId: string },
) {
	const bookmark = await userBookmarks(userId).where(by).first();
	return bookmark && { ...bookmark, tags: toTagList(bookmark.tags) };
}

export async function countBookmarks(userId: string) {
	const { total } = await userBookmarks(userId).aggregate((bookmarks) => ({
		total: bookmarks.count(),
	}));
	return total;
}

/** Throws a unique violation when the user already saved this grant. */
export async function createBookmark(
	userId: string,
	{ grantId, status, tags = [], note = null }: NewBookmark,
) {
	const bookmark = await db8.orm.public.GrantBookmark.create({
		userId,
		grantId,
		status,
		tags,
		note,
	});
	return { ...bookmark, tags: toTagList(bookmark.tags) };
}

/** Returns null when the user has no such bookmark. */
export async function updateBookmark(
	userId: string,
	id: string,
	changes: BookmarkChanges,
) {
	const bookmark = await userBookmarks(userId)
		.where({ id })
		.updateFirst(changes);
	return bookmark && { ...bookmark, tags: toTagList(bookmark.tags) };
}

export async function setBookmarksStatus(
	userId: string,
	ids: string[],
	status: $Enums.BookmarkStatus,
) {
	return userBookmarks(userId)
		.where((b) => b.id.in(ids))
		.updateAndCount({ status });
}

export async function deleteBookmarks(userId: string, ids: string[]) {
	return userBookmarks(userId)
		.where((b) => b.id.in(ids))
		.deleteAndCount();
}

export async function deleteClosedBookmarks(userId: string) {
	return userBookmarks(userId)
		.where((b) => b.grant.some({ status: 'CLOSED' }))
		.deleteAndCount();
}
