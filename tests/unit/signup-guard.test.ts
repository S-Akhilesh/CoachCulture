import assert from "node:assert/strict"
import { test } from "node:test"

import { OPEN_SECONDS_FIELD, TRAP_FIELD, checkForBot } from "../../apps/coach/src/lib/signup-guard.ts"
import { rateLimitChecks } from "../../packages/shared/src/supabase/rate-limit-rules.ts"

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

test("people pass and simple bots don't", () => {
  const person = { [TRAP_FIELD]: "", [OPEN_SECONDS_FIELD]: "14.2" }
  assert.equal(checkForBot(form(person)), null)
  for (const change of [
    { [TRAP_FIELD]: "x" },
    { [OPEN_SECONDS_FIELD]: "0.3" },
    { [OPEN_SECONDS_FIELD]: "" },
    { [OPEN_SECONDS_FIELD]: "abc" },
  ]) {
    assert.ok(checkForBot(form({ ...person, ...change })), JSON.stringify(change))
  }
  assert.ok(checkForBot(form({})))
})

test("a new email each time still counts against the network", () => {
  const hashes = (email: string, network: string) =>
    Object.fromEntries(
      rateLimitChecks("coach_signup", [email, network]).map((c) => [c.bucket, c.subject_hash])
    )
  const first = hashes("a@example.com", "1.1.1.1")
  const second = hashes("b@example.com", "1.1.1.1")
  const elsewhere = hashes("c@example.com", "2.2.2.2")
  assert.notEqual(first.coach_signup, second.coach_signup)
  assert.equal(first.coach_signup_network, second.coach_signup_network)
  assert.notEqual(first.coach_signup_network, elsewhere.coach_signup_network)
  assert.equal(first.coach_signup_total, elsewhere.coach_signup_total)
  // Everyone else's limits are as they were.
  assert.deepEqual(
    rateLimitChecks("login", ["a@example.com", "1.1.1.1"]).map((c) => c.bucket),
    ["login", "login_overall"]
  )
})
