import {
  BrowserClient,
  Scope,
  defaultStackParser,
  makeFetchTransport,
} from "@sentry/browser"

import { APP_NAME, clientOptions } from "./config"

let client: BrowserClient | null = null

export function sendBrowserError(error: Error, path: string) {
  client ??= new BrowserClient({
    ...clientOptions,
    stackParser: defaultStackParser,
    transport: makeFetchTransport,
  })
  const scope = new Scope()
  scope.setTags({ app: APP_NAME, side: "browser", route: path })
  client.captureException(error, undefined, scope)
}
