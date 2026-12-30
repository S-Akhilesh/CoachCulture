import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import { accountEmails, coachApprovedEmail, coachRequestEmail, emailName, invitationEmail } from "../../packages/shared/src/email/templates.ts"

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
  assert.match(text, /^Hi Rahul, your coach has invited you/)
  assert.ok(text.includes("https://app.example.com/invite/abc"))
  assert.ok(html.includes('href="https://app.example.com/invite/abc"'))
})

test("still reads well without names", () => {
  const { subject, text } = email({ coachName: "", clientName: " " })
  assert.equal(subject, "Your coach invited you to CoachCulture")
  assert.match(text, /^Your coach has invited you/)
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

test("a coach's initials come from their name", () => {
  const initials = (coachName: string) => email({ coachName }).html.match(/font-weight:600">([^<]*)<\/td><\/tr>/)?.[1]
  assert.equal(initials("Priya Shah"), "PS")
  assert.equal(initials("Priya Rani Shah"), "PS")
  assert.equal(initials("S.Kumar"), "SK")
  assert.equal(initials("प्रिया"), "प")
  assert.equal(initials("123"), "")
})

test("tells admins who is waiting and where to approve them", () => {
  const request = (name: string) =>
    coachRequestEmail({ name, email: "a.b@example.com", url: "https://admin.example.com/coaches" })
  const { subject, text, html } = request("Priya Shah")
  assert.equal(subject, "Priya Shah is waiting for approval")
  assert.ok(text.includes("Priya Shah (a.b@example.com)"))
  assert.ok(text.includes("https://admin.example.com/coaches"))
  assert.ok(html.includes('href="https://admin.example.com/coaches"'))
  assert.equal(request(" ").subject, "A new coach is waiting for approval")
  assert.ok(!request("<img src=x>").html.includes("<img src=x"))
})

test("tells a coach they're approved, with or without a name", () => {
  const { text, html } = coachApprovedEmail({ name: "Priya Shah", url: "https://coach.example.com" })
  assert.match(text, /^Welcome, Priya Shah\. Your studio is open/)
  assert.ok(html.includes('href="https://coach.example.com"'))
  assert.match(coachApprovedEmail({ name: "", url: "x" }).text, /^Welcome\. Your studio is open/)
})

test("Supabase's copies are up to date, with its link in place", () => {
  const read = (path: string) => readFileSync(new URL(`../../supabase/${path}`, import.meta.url), "utf8")
  const config = read("config.toml")
  for (const [name, { html, subject }] of Object.entries(accountEmails)) {
    assert.equal(read(`templates/${name}.html`), html, "run `npm run emails`")
    assert.equal(html.split('href="{{ .ConfirmationURL }}"').length, 3)
    assert.ok(config.includes(`[auth.email.template.${name}]\nsubject = "${subject}"`))
  }
})
