import {
	defineConfig as definePostgresConfig,
	postgres15,
	postgresDriver,
	prisma7Schema,
} from '@prisma/orm-postgres/config';
import { definePrismaConfig } from 'prisma/config';

// Config for the Prisma 8 CLI (`prisma`). The app still runs on Prisma 7, whose
// CLI is `prisma7` and whose config is prisma7.config.js. Both read the same
// prisma/schema.prisma, and Prisma 7 still owns migrations.
//
// There is no `db.connection` here on purpose. `prisma contract emit` only reads
// the schema file, and previews share the production database, so no Prisma 8
// command should be able to reach a database by default until it takes over
// migrations.
export default definePrismaConfig({
	orm: definePostgresConfig({
		contract: prisma7Schema('prisma/schema.prisma', {
			requiredCapabilities: [...postgres15, ...postgresDriver],
		}),
		output: 'src/prisma/generated/prisma8',
	}),
});
