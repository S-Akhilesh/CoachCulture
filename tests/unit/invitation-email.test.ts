import assert from "node:assert/strict"
import test from "node:test"

import { emailName, invitationEmail } from "../../packages/shared/src/email/invitation.ts"

const email = (more = {}) =>
  invitationEmail({
    coachName: "Priya Shah",
    clientName: "Rahul",
    url: "https://app.example.com/invite/abc",
    days: 7,
    ...more,
  })

test("says who it's from and carries the link in both versions", () => {
  const { subject, text, html } = email()
  assert.equal(subject, "Priya Shah invited you to CoachCulture")
  assert.match(text, /^Hi Rahul,/)
  assert.ok(text.includes("https://app.example.com/invite/abc"))
  assert.ok(html.includes('href="https://app.example.com/invite/abc"'))
})

test("still reads well without names", () => {
  const { subject, text } = email({ coachName: "", clientName: " " })
  assert.equal(subject, "Your coach invited you to CoachCulture")
  assert.match(text, /^Hi,/)
})

test("names can't add markup, headers or links", () => {
  assert.equal(emailName("A\r\nBcc: x@y.test", ""), "A Bcc x y. test")
  assert.equal(emailName("https://evil.com/win", ""), "https evil. com win")
  assert.equal(emailName("S.Kumar", ""), "S. Kumar")
  assert.equal(emailName("x".repeat(200), "").length, 80)
  const { html } = email({ coachName: '<b onclick="x">Tom & Co' })
  assert.ok(!html.includes("<b "))
  assert.ok(html.includes("Tom &amp; Co"))
})
