import { SqlQueryError } from '@prisma/orm-family-sql/errors';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import { prismaPool } from '@/lib/prisma';
import type { Contract } from '@/prisma/generated/prisma8/contract';
import contractJson from '@/prisma/generated/prisma8/contract.json' with {
	type: 'json',
};

// Prisma 8 client, for code that has moved off Prisma 7. Everything else still
// uses `db` from ./db. Both run on the same connection pool.
export const db8 = postgres({
	contract: contractFromJson<Contract>(contractJson),
	pg: prismaPool,
	log: {
		info: console.info,
		error: console.error,
		// The database gets its Prisma 8 signature only when Prisma 8 takes over
		// migrations. Until then the client would warn about it on every cold start.
		warn: (entry: unknown) => {
			if (isMissingSignature(entry)) return;
			console.warn(entry);
		},
	},
});

function isMissingSignature(entry: unknown) {
	return (
		typeof entry === 'object' &&
		entry !== null &&
		'code' in entry &&
		entry.code === 'CONTRACT.SIGNATURE_MISSING'
	);
}

/** True when a write would repeat a unique value: Prisma 7's P2002. */
export function isUniqueViolation(error: unknown) {
	return SqlQueryError.is(error) && error.sqlState === '23505';
}
