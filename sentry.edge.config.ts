// This file configures the initialization of Sentry for edge features (middleware, edge routes, and so on).
// The config you add here will be used whenever one of the edge features is loaded.
// Note that this config is unrelated to the Vercel Edge Runtime and is also required when running locally.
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
