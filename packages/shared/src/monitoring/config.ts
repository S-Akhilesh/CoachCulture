import { cleanEvent } from "./clean-event"

/** Where reports go. Without it nothing is sent. Not a secret. */
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN

/** The app name, environment and release are set in each next.config.ts. */
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME ?? "unknown"

export const clientOptions = {
  dsn: SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_APP_ENV ?? "local",
  release: process.env.NEXT_PUBLIC_APP_RELEASE || undefined,
  integrations: [],
  sendClientReports: false,
  beforeSend: cleanEvent,
  // cleanEvent already drops all of this; these stop it being collected.
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    databaseQueryData: false,
    stackFrameVariables: false,
    frameContextLines: 0,
  },
}
