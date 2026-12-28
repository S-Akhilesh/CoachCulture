import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import {
  RESERVED_USERNAMES,
  cleanInstagram,
  cleanWhatsapp,
  parsePortfolio,
  suggestUsername,
} from "../../packages/shared/src/portfolio.ts"

const page = { username: "asha", name: "Asha", headline: "Strength coach" }
const parse = (more: object, publish = true) => parsePortfolio({ ...page, ...more }, publish)

test("contact details are accepted the way people type them", () => {
  assert.equal(cleanWhatsapp("+91 98765-43210"), "919876543210")
  assert.equal(cleanWhatsapp("098765 43210"), "919876543210")
  assert.equal(cleanWhatsapp("+44 7700 900123"), "447700900123")
  assert.equal(cleanInstagram("https://www.instagram.com/coach.asha/?hl=en"), "coach.asha")
  assert.equal(cleanInstagram(" @coach.asha "), "coach.asha")
})

test("a username is suggested from a name when it can be", () => {
  assert.equal(suggestUsername("Ásha Rao"), "asharao")
  assert.equal(suggestUsername("Admin"), "")
  assert.equal(suggestUsername("आशा"), "")
})

test("empty rows and repeated tags are dropped", () => {
  const result = parse({
    specialities: ["Yoga", " yoga ", ""],
    services: [{ name: "", description: " ", price: "" }, { name: "Online" }],
  })
  assert.ok(result.ok)
  assert.deepEqual(result.value.specialities, ["Yoga"])
  assert.deepEqual(result.value.services, [{ name: "Online", description: "", price: "" }])
})

test("mistakes are explained", () => {
  for (const more of [
    { username: "ab" },
    { username: "pricing" },
    { username: "a/b" },
    { name: " " },
    { headline: "" },
    { whatsapp: "call me" },
    { instagram: "a b" },
    { yearsExperience: 2.5 },
    { yearsExperience: Number.NaN },
    { training: "constructor" },
    { services: [{ price: "₹500" }] },
    { certifications: [{ name: "CPT", year: "last year" }] },
    { faqs: [{ question: "Why?" }] },
    { gallery: Array(7).fill("x") },
  ]) {
    assert.equal(parse(more).ok, false, JSON.stringify(more))
  }
  assert.equal(parse({ headline: "" }, false).ok, true, "a draft can wait for its headline")
  assert.equal(parsePortfolio(null, false).ok, false)
})

test("the app and the database reserve the same names", () => {
  const sql = readFileSync(
    new URL("../../supabase/migrations/20261231120000_coach_portfolios.sql", import.meta.url),
    "utf8"
  )
  const list = sql.match(/username <> ALL \(ARRAY\[([^\]]+)\]/)![1]
  assert.deepEqual([...list.matchAll(/'([^']+)'/g)].map((match) => match[1]), RESERVED_USERNAMES)
})
