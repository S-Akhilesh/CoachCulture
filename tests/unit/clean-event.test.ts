import assert from "node:assert/strict"
import { test } from "node:test"

import {
  cleanEvent,
  cleanText,
  cleanUrl,
  isNoise,
  toError,
} from "@formfit/shared/monitoring/clean-event"

const ID = "3f2b8c1e-5d4a-4c6b-9e7f-0a1b2c3d4e5f"
const TOKEN = "q7Zx_0aB3dE5fG7hJ9kL1mN3pQ5rS7tU"

test("a report keeps only the listed fields", () => {
  const report = cleanEvent({
    type: undefined,
    event_id: "1",
    level: "error",
    message: "priya@example.com",
    user: { id: ID, email: "priya@example.com", ip_address: "203.0.113.9" },
    request: {
      url: "https://app.example.com/?weight=71",
      headers: { cookie: "session=secret" },
      data: { weight: 71 },
    },
    breadcrumbs: [{ message: "typed 71 kg" }],
    contexts: { device: { name: "Priya's phone" } },
    extra: { weight: 71 },
    server_name: "host",
    tags: { app: "client", route: `/${ID}/progress`, coach: "Asha" },
    exception: {
      values: [
        {
          type: "Error",
          value: "No profile for priya@example.com",
          stacktrace: {
            frames: [
              {
                filename: "https://app.example.com/_next/a.js?dpl=1",
                function: "save",
                lineno: 3,
                colno: 7,
                vars: { weight: 71 },
                context_line: "const weight = 71",
              },
            ],
          },
        },
      ],
    },
  })

  const sent = JSON.stringify(report)
  for (const secret of ["priya", "Priya", "203.0", "secret", "71", ID, "Asha", "host"]) {
    assert.ok(!sent.includes(secret), `the report contains ${secret}`)
  }
  // This exact address is what stops Sentry from storing the sender's city.
  assert.deepEqual(report.user, { ip_address: "0.0.0.0" })
  assert.deepEqual(report.tags, { app: "client", route: "/[id]/progress" })
  assert.equal(report.exception?.values?.[0].value, "No profile for [email]")
  assert.equal(report.exception?.values?.[0].stacktrace?.frames?.[0].lineno, 3)
})

test("messages lose anything that identifies someone or that they typed", () => {
  const cases: [string, string][] = [
    [`User ${ID} not found`, "User [id] not found"],
    [`GET https://app.example.com/invite/${TOKEN}?next=/x failed`, "GET https://app.example.com/invite/[token] failed"],
    [`bad token ${TOKEN}`, "bad token [token]"],
    ['invalid input syntax for type numeric: "71 kg"', "invalid input syntax for type numeric: [value]"],
    ["Failing row contains (1, Priya, 71).", "Failing row contains [values]"],
    ["Key (email)=(priya@example.com) already exists.", "Key (email)=([value]) already exists."],
    [`Unexpected token 'P', "Priya, 71" is not valid JSON`, "Unexpected token 'P', [value] is not valid JSON"],
    ["relation workout_plan_exercises_position does not exist", "relation workout_plan_exercises_position does not exist"],
  ]
  for (const [message, cleaned] of cases) assert.equal(cleanText(message), cleaned)
  assert.equal(cleanText("x ".repeat(2000)).length, 500)
})

test("invite links lose their token", () => {
  assert.equal(cleanUrl(`/invite/${TOKEN}`), "/invite/[token]")
  assert.equal(cleanUrl("/invite/short#a"), "/invite/[token]")
})

test("harmless messages are ignored, real ones are not", () => {
  assert.ok(isNoise(new Error('Route "/" used an unstable value `Date.now()` while prerendering')))
  assert.ok(isNoise(new Error("Error: During prerendering, fetch() rejects when the prerender is complete. Typically")))
  assert.ok(isNoise(new Error("NEXT_REDIRECT")))
  assert.ok(isNoise(new DOMException("The user aborted a request.", "AbortError")))
  assert.ok(!isNoise(new Error("current transaction is aborted")))
  assert.ok(!isNoise({ message: "permission denied for table profiles" }))
})

test("Supabase's plain error objects become real errors", () => {
  const error = toError({ message: "permission denied", code: "42501" })
  assert.ok(error instanceof Error)
  assert.equal(error.message, "permission denied")
})
