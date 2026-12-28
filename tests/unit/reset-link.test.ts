import assert from "node:assert/strict"
import test from "node:test"

import { readResetLink } from "../../packages/shared/src/supabase/reset-link.ts"

test("a reset link gives its session, an error, or nothing", () => {
  assert.deepEqual(readResetLink("#access_token=a.b&refresh_token=c&type=recovery"), {
    kind: "session",
    accessToken: "a.b",
    refreshToken: "c",
  })
  assert.deepEqual(readResetLink("#error=access_denied&error_code=otp_expired"), { kind: "expired" })
  assert.deepEqual(readResetLink("#access_token=a"), { kind: "none" })
  assert.deepEqual(readResetLink(""), { kind: "none" })
})
