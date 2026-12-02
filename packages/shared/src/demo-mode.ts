import { initialClients } from "./clients-data"

/**
 * Demo / mock-client portal access (localStorage prototype UI).
 * Off in production by default; on in local development.
 * Override with ALLOW_DEMO_PORTAL=true|false (server/proxy env).
 */
export function isDemoModeEnabled(): boolean {
  const override = process.env.ALLOW_DEMO_PORTAL
  if (override === "true") return true
  if (override === "false") return false
  return process.env.NODE_ENV !== "production"
}

export function getMockClientIds(): string[] {
  return initialClients.map((client) => client.id)
}

export function isMockClientId(clientId: string): boolean {
  return initialClients.some((client) => client.id === clientId)
}
