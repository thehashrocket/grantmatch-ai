import type { Metadata } from 'next';
import Link from 'next/link';
import { getGrantSources, getPublicGrants } from '@/lib/public-grants';
import { SITE_URL } from '@/lib/seo/site-url';
import { getFundingAmountInfo } from '@/lib/utils/funding-amount';
import { formatDeadline } from '@/lib/utils/format-deadline';

export const metadata: Metadata = {
	title: 'Browse Grants for Nonprofits | GrantMatch AI',
	description:
		'Browse open federal and California grants for nonprofits, with deadlines and funding amounts. No account required.',
	alternates: { canonical: `${SITE_URL}/grants` },
	openGraph: {
		title: 'Browse Grants for Nonprofits | GrantMatch AI',
		description:
			'Browse open federal and California grants for nonprofits, with deadlines and funding amounts. No account required.',
		type: 'website',
	},
};

const SOURCE_PAGES = [
	{ source: 'FEDERAL', href: '/grants/source/federal', label: 'Federal Grants' },
	{
		source: 'CALIFORNIA',
		href: '/grants/source/california',
		label: 'California Grants',
	},
	{ source: 'OHIO', href: '/grants/source/ohio', label: 'Ohio Grants' },
	{ source: 'OTHER', href: '/grants/source/other', label: 'Other Grants' },
] as const;

function formatFunding(
	estimatedTotalFunding: bigint | null,
	awardCeiling: bigint | null,
	awardFloor: bigint | null,
) {
	const info = getFundingAmountInfo({
		estimatedTotalFunding: estimatedTotalFunding ? Number(estimatedTotalFunding) : null,
		awardCeiling: awardCeiling ? Number(awardCeiling) : null,
		awardFloor: awardFloor ? Number(awardFloor) : null,
	});
	return info.status === 'MISSING' ? null : info.display;
}

export default async function GrantsBrowsePage() {
	const [{ grants, total, totalPages }, sources] = await Promise.all([
		getPublicGrants({ page: 1 }),
		getGrantSources(),
	]);
	// Only link to sources that have something open to show.
	const sourcePages = SOURCE_PAGES.filter(({ source }) =>
		sources.includes(source),
	);

	return (
		<div className="max-w-5xl mx-auto px-4 py-12 sm:px-6 lg:px-8">
			<div className="mb-10">
				<h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-3">
					Grants for Nonprofits
				</h1>
				<p className="text-lg text-gray-600 dark:text-gray-400 max-w-2xl">
					There are {total.toLocaleString()} open federal and state grants right
					now. Open any of the ones below without an account.
				</p>
			</div>

			<div className="flex flex-wrap gap-3 mb-10">
				{sourcePages.map(({ href, label }) => (
					<Link
						key={href}
						href={href}
						className="inline-flex items-center px-4 py-2 rounded-full border border-gray-300 dark:border-gray-700 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
					>
						{label}
					</Link>
				))}
			</div>

			<div className="space-y-4">
				{grants.map((grant) => {
					const funding = formatFunding(
						grant.estimatedTotalFunding,
						grant.awardCeiling,
						grant.awardFloor,
					);
					return (
						<Link
							key={grant.id}
							href={`/grants/${grant.id}`}
							className="block p-5 rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-blue-400 dark:hover:border-blue-600 transition-colors"
						>
							<div className="flex items-start justify-between gap-4">
								<div className="min-w-0">
									<h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 truncate">
										{grant.title}
									</h2>
									<p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
										{grant.grantor}
									</p>
									{grant.purpose && (
										<p className="text-sm text-gray-600 dark:text-gray-400 mt-2 line-clamp-2">
											{grant.purpose}
										</p>
									)}
								</div>
								<div className="shrink-0 text-right space-y-1">
									{funding && (
										<p className="text-sm font-medium text-green-700 dark:text-green-400">
											{funding}
										</p>
									)}
									<p className="text-xs text-gray-500 dark:text-gray-400">
										{formatDeadline(grant.deadline, grant.deadlineType)}
									</p>
									<span className="inline-block text-xs px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
										{grant.source.charAt(0) + grant.source.slice(1).toLowerCase()}
									</span>
								</div>
							</div>
						</Link>
					);
				})}
			</div>

			{totalPages > 1 && (
				<p className="mt-8 text-sm text-center text-gray-500 dark:text-gray-400">
					Showing first 24 of {total.toLocaleString()} grants.{' '}
					<Link href="/register" className="text-blue-600 dark:text-blue-400 hover:underline">
						Sign up free
					</Link>{' '}
					to search and filter all of them and see fit scores for your
					organization.
				</p>
			)}
		</div>
	);
}
