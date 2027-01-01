// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from '@sentry/nextjs';

Sentry.init({
	dsn: 'https://7bf56a5d2c1c135fd81a1223f00a8bbd@o4511061592834048.ingest.us.sentry.io/4511271437729792',

	// Add optional integrations for additional features
	integrations: [Sentry.replayIntegration()],

	// Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
	tracesSampleRate: 1,

	// Define how likely Replay events are sampled.
	// This sets the sample rate to be 10%. You may want this to be 100% while
	// in development and sample at a lower rate in production
	replaysSessionSampleRate: 0.1,

	// Define how likely Replay events are sampled when an error occurs.
	replaysOnErrorSampleRate: 1.0,

	// No `dataCollection` here, so Sentry collects its default set, which includes
	// user details, headers and request bodies. Set it to collect less:
	// https://docs.sentry.io/platforms/javascript/guides/nextjs/migration/v10-to-v11/
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
