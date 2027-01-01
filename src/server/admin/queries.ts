import { or } from '@prisma/orm-postgres/orm-client';
import { db8 } from '@/lib/prisma8';
import type { $Enums } from '@/prisma/generated/client';

export type AdminUserFilters = {
	query: string;
	role: $Enums.UserRole | null;
	state: string;
	organizationName: string;
	organizationFilter: string;
};

export function latestSyncRunQuery(source: $Enums.GrantSource) {
	return db8.orm.public.GrantSyncRun.where({ source })
		.orderBy((run) => run.startedAt.desc())
		.select(
			'id',
			'status',
			'startedAt',
			'finishedAt',
			'recordsFetched',
			'createdCount',
			'updatedCount',
			'unchangedCount',
			'closedCount',
			'reopenedCount',
		);
}

export function adminUsersQuery({
	query,
	role,
	state,
	organizationName,
	organizationFilter,
}: AdminUserFilters) {
	// "No organization" wins over the organization name and state filters.
	const without = organizationFilter === 'without';

	return db8.orm.public.User.with((users) => role && users.where({ role }))
		.with((users) => without && users.where((u) => u.organizationId.isNull()))
		.with(
			(users) =>
				organizationFilter === 'with' &&
				users.where((u) => u.organizationId.isNotNull()),
		)
		.with(
			(users) =>
				!without &&
				state &&
				users.where((u) => u.organization.some((o) => o.state.ilike(state))),
		)
		.with(
			(users) =>
				!without &&
				organizationName &&
				users.where((u) =>
					u.organization.some((o) => o.name.ilike(`%${organizationName}%`)),
				),
		)
		.with(
			(users) =>
				query &&
				users.where((u) =>
					or(
						u.firstName.ilike(`%${query}%`),
						u.lastName.ilike(`%${query}%`),
						u.email.ilike(`%${query}%`),
						u.organization.some((o) => o.name.ilike(`%${query}%`)),
					),
				),
		)
		.orderBy((u) => u.createdAt.desc())
		.select('id', 'firstName', 'lastName', 'email', 'role', 'createdAt')
		.include('organization', (organization) =>
			organization.select('name', 'state'),
		)
		.include('grantBookmarks', (bookmarks) => bookmarks.count());
}
