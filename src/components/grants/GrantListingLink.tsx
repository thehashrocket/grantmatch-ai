import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getListingUrl } from '@/lib/utils/listing-url';
import { isGrantOpen } from '@/lib/utils/open-grants';

type GrantListingLinkProps = {
	grant: Parameters<typeof getListingUrl>[0] &
		Parameters<typeof isGrantOpen>[0];
};

/**
 * Link to the grant on its official site. That page may be the application, the
 * listing or an agency's general grants page, so the label promises no more
 * than that, and a closed grant doesn't invite anyone to apply.
 */
export function GrantListingLink({ grant }: GrantListingLinkProps) {
	const url = getListingUrl(grant);
	if (!url) return null;

	return (
		<div className="space-y-1">
			<Button asChild size="sm" variant="outline">
				<a href={url.href} target="_blank" rel="noopener noreferrer">
					{isGrantOpen(grant) ? 'Apply or learn more' : 'See original listing'}
					<ExternalLink aria-hidden="true" />
				</a>
			</Button>
			<p className="text-xs text-muted-foreground break-all">
				Opens {url.hostname.replace(/^www\./, '')}
			</p>
		</div>
	);
}
