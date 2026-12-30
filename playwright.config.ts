import { defineConfig, devices } from "@playwright/test"
import { generateVAPIDKeys } from "web-push"

import { ERROR_INBOX } from "./tests/e2e/error-inbox"
import { FAKE_GOOGLE_PORT } from "./tests/e2e/fake-google"
import { FAKE_PUSH } from "./tests/e2e/fake-push"
import { FAKE_RESEND } from "./tests/e2e/fake-resend"
import { localSupabase } from "./tests/e2e/local-supabase"

const local = localSupabase()
const pushKeys = generateVAPIDKeys()

const env = {
  NEXT_PUBLIC_SUPABASE_URL: local.url,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: local.anonKey,
  SUPABASE_SERVICE_ROLE_KEY: local.serviceKey,
  NEXT_PUBLIC_COACH_APP_URL: "http://localhost:3000",
  NEXT_PUBLIC_CLIENT_APP_URL: "http://localhost:3001",
  NEXT_PUBLIC_LANDING_APP_URL: "http://localhost:3002",
  NEXT_PUBLIC_ADMIN_APP_URL: "http://localhost:3003",
  // Emails go to tests/e2e/fake-resend-server.ts, never to Resend.
  RESEND_API_KEY: "e2e",
  RESEND_API_URL: `${FAKE_RESEND}/emails`,
  // Notifications go to tests/e2e/fake-push-server.ts, never to a real phone.
  NEXT_PUBLIC_PUSH_PUBLIC_KEY: pushKeys.publicKey,
  PUSH_PRIVATE_KEY: pushKeys.privateKey,
  PUSH_TEST_URL: FAKE_PUSH,
  // Error reports go to the inbox in tests/e2e/error-inbox.ts, never to Sentry.
  NEXT_PUBLIC_SENTRY_DSN: `http://test@${ERROR_INBOX}/1`,
}

// Never reuse a running server: it could be connected to the live database.
const app = (name: string, port: number, path = "/login") => ({
  command: `npm run build --workspace=@formfit/${name} && npm run start --workspace=@formfit/${name}`,
  url: `http://localhost:${port}${path}`,
  env,
  reuseExistingServer: false,
  timeout: 180_000,
})

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  workers: 2,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    ...devices["Pixel 7"],
    trace: "retain-on-failure",
    baseURL: "http://localhost:3001",
    channel: "chrome",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: "node tests/e2e/fake-google-server.ts",
      url: `http://localhost:${FAKE_GOOGLE_PORT}/ready`,
      reuseExistingServer: false,
    },
    {
      command: "node tests/e2e/fake-resend-server.ts",
      url: `${FAKE_RESEND}/sent`,
      reuseExistingServer: false,
    },
    {
      command: "node tests/e2e/fake-push-server.ts",
      url: FAKE_PUSH,
      reuseExistingServer: false,
    },
    app("coach", 3000),
    app("client", 3001),
    app("landing", 3002, "/"),
    app("admin", 3003),
  ],
})
