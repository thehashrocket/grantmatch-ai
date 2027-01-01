import { db8 } from '@/lib/prisma8';

export function grantMatchesQuery(organizationId: string, grantIds: string[]) {
	return db8.orm.public.GrantMatch.where({ organizationId })
		.where((match) => match.grantId.in(grantIds))
		.select('grantId', 'fitScore', 'explanation', 'subscoresJson');
}
