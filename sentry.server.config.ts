// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: "https://7bf56a5d2c1c135fd81a1223f00a8bbd@o4511061592834048.ingest.us.sentry.io/4511271437729792",

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: 1,

  // No `dataCollection` here, so Sentry collects its default set, which includes
  // user details, headers and request bodies. Set it to collect less:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/migration/v10-to-v11/
});
