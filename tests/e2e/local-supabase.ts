import { execFileSync } from "node:child_process"

type LocalSupabase = {
  url: string
  anonKey: string
  serviceKey: string
  /** Mailpit, which catches every email the local Supabase sends. */
  mailUrl: string
}

/**
 * Connection details of the local Supabase started with `npm run supabase:start`.
 * These tests create users and plans, so they refuse to run anywhere else.
 */
export function localSupabase(): LocalSupabase {
  const { E2E_SUPABASE_URL, E2E_ANON_KEY, E2E_SERVICE_KEY, E2E_MAIL_URL } = process.env
  if (E2E_SUPABASE_URL && E2E_ANON_KEY && E2E_SERVICE_KEY && E2E_MAIL_URL) {
    return checked({
      url: E2E_SUPABASE_URL,
      anonKey: E2E_ANON_KEY,
      serviceKey: E2E_SERVICE_KEY,
      mailUrl: E2E_MAIL_URL,
    })
  }

  const output = execFileSync("npx", ["supabase", "status", "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  })
  const status = JSON.parse(output.slice(output.indexOf("{")))
  const local = checked({
    url: status.API_URL,
    anonKey: status.ANON_KEY,
    serviceKey: status.SERVICE_ROLE_KEY,
    mailUrl: status.MAILPIT_URL ?? status.INBUCKET_URL,
  })
  // Playwright's workers inherit these, so only the first process asks.
  process.env.E2E_SUPABASE_URL = local.url
  process.env.E2E_ANON_KEY = local.anonKey
  process.env.E2E_SERVICE_KEY = local.serviceKey
  process.env.E2E_MAIL_URL = local.mailUrl
  return local
}

function checked(local: LocalSupabase): LocalSupabase {
  if (!["127.0.0.1", "localhost"].includes(new URL(local.url).hostname)) {
    throw new Error("The browser tests only run against a local Supabase.")
  }
  return local
}
