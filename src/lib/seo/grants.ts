import type { Metadata } from 'next';
import type { Grant, GrantDetail } from '@/prisma/generated/client';
import { SITE_URL } from '@/lib/seo/site-url';
import { getListingUrl } from '@/lib/utils/listing-url';
import { isGrantOpen } from '@/lib/utils/open-grants';

type GrantWithDetails = Grant & { details: GrantDetail | null };

export function truncateDescription(
	text: string | null | undefined,
	maxLen = 160,
): string {
	if (!text) return '';
	return text.length <= maxLen ? text : `${text.slice(0, maxLen - 1)}…`;
}

export function grantMetadata(grant: GrantWithDetails): Metadata {
	const rawDescription =
		grant.details?.description ??
		grant.details?.purpose ??
		grant.purpose;
	const description = truncateDescription(rawDescription);
	const canonical = `${SITE_URL}/grants/${grant.id}`;

	return {
		title: `${grant.title} | GrantMatch AI`,
		description: description || undefined,
		alternates: { canonical },
		openGraph: {
			title: `${grant.title} | GrantMatch AI`,
			description: description || undefined,
			type: 'article',
			url: canonical,
		},
		robots: isGrantOpen(grant) ? 'index, follow' : 'noindex',
	};
}

export function grantJsonLd(grant: GrantWithDetails): Record<string, unknown> {
	const description =
		grant.details?.description ??
		grant.details?.purpose ??
		grant.purpose;
	const fundingAmount =
		grant.estimatedTotalFunding ?? grant.awardCeiling ?? grant.awardFloor;

	return {
		'@context': 'https://schema.org',
		'@type': 'CreativeWork',
		name: grant.title,
		...(description && { description }),
		url: getListingUrl(grant)?.href,
		dateModified: grant.updatedAt?.toISOString(),
		...(grant.deadline && { expires: grant.deadline.toISOString() }),
		...(fundingAmount && {
			offers: {
				'@type': 'Offer',
				price: fundingAmount.toString(),
				priceCurrency: 'USD',
			},
		}),
		...(grant.grantor && {
			publisher: { '@type': 'Organization', name: grant.grantor },
		}),
	};
}
