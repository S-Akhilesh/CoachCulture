import type { Page } from "@playwright/test"
import { PROGRESS_ENTRIES_STORAGE_KEY } from "@formfit/shared/portal-storage"
import { createClient } from "@supabase/supabase-js"

import { type Studio, check, expect, signIn, test } from "./fixtures"
import { localSupabase } from "./local-supabase"

// UTC+14: for most of the day this client's date is ahead of the server's.
const timeZone = "Pacific/Kiritimati"
test.use({ timezoneId: timeZone })

const localDay = () => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date())

const openProgress = async (page: Page, studio: Studio) => {
  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/progress`)
}

async function saved({ admin, client }: Studio) {
  return check(
    await admin
      .from("progress_entries")
      .select("recorded_at, body_weight, waist, notes")
      .eq("client_id", client.id)
      .order("recorded_at")
  )
}

test("a client adds and deletes progress entries", async ({ page, studio }) => {
  await openProgress(page, studio)
  await expect(page.getByLabel("Date")).toHaveValue(localDay())

  await page.getByLabel("Date").fill("2026-01-05")
  await page.getByLabel("Weight (kg)").fill("74.25")
  await page.getByLabel("Waist (cm)").fill("82")
  await page.getByLabel("Notes").fill("First check-in")
  await page.getByRole("button", { name: "Save entry" }).click()
  await expect(page.getByText("Waist 82 cm")).toBeVisible()

  await expect(page.getByLabel("Date")).toHaveValue(localDay())
  await page.getByLabel("Weight (kg)").fill("73")
  await page.getByRole("button", { name: "Save entry" }).click()
  await expect(page.getByText("74.25 → 73 kg")).toBeVisible()

  await page.reload()
  await expect(page.getByText("74.25 → 73 kg")).toBeVisible()
  await expect(page.getByText("First check-in")).toBeVisible()
  const rows = await saved(studio)
  expect(rows).toMatchObject([
    { body_weight: 74.25, waist: 82, notes: "First check-in" },
    { body_weight: 73, waist: null },
  ])
  expect(rows.map((row) => row.recorded_at.slice(0, 10))).toEqual(["2026-01-05", localDay()])

  await page.goto(`/${studio.client.id}`)
  await expect(page.getByText("73 kg · logged")).toBeVisible()

  await page.goto(`/${studio.client.id}/progress`)
  await page.getByRole("button", { name: /^Delete entry for .*Jan 5/ }).click()
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  await expect(page.getByText("First check-in")).toBeHidden()
  expect(await saved(studio)).toHaveLength(1)
})

test("a failed save keeps the form and adds the entry once", async ({ page, studio, context }) => {
  await openProgress(page, studio)
  await page.getByLabel("Weight (kg)").fill("80")

  // The server saves it, but the answer never arrives.
  await page.route("**/progress", async (route) => {
    if (route.request().method() !== "POST") return route.continue()
    await route.fetch()
    await route.abort()
  })
  await page.getByRole("button", { name: "Save entry" }).click()
  await expect(page.getByText("Couldn't save.", { exact: false })).toBeVisible()
  await expect(page.getByLabel("Weight (kg)")).toHaveValue("80")
  expect(await saved(studio)).toHaveLength(1)

  await page.unrouteAll()
  await context.setOffline(false)
  await page.getByRole("button", { name: "Save entry" }).click()
  await expect(page.getByText("Progress entry saved")).toBeVisible()
  expect(await saved(studio)).toHaveLength(1)
})

test("entries left on the device can be moved to the account", async ({ page, studio }) => {
  // In place before the app first loads, as it is for a returning client.
  await page.addInitScript(
    ({ key, clientId }) => {
      if (location.protocol === "about:" || sessionStorage.getItem("seeded")) return
      sessionStorage.setItem("seeded", "yes")
      localStorage.setItem(
        key,
        JSON.stringify([
          {
            id: `pe-${crypto.randomUUID()}`,
            clientId,
            date: "2026-02-01",
            weight: 77,
            waist: 0,
            chest: null,
            hips: null,
            notes: "From before",
            createdAt: "2026-02-01T08:00:00Z",
          },
        ])
      )
    },
    { key: PROGRESS_ENTRIES_STORAGE_KEY, clientId: studio.client.id }
  )
  await openProgress(page, studio)
  await page.getByRole("button", { name: "Save to my account" }).click()
  await expect(page.getByText("From before")).toBeVisible()
  await expect(page.getByText("saved only on this device")).toBeHidden()

  await page.reload()
  await expect(page.getByText("From before")).toBeVisible()
  await expect(page.getByText("saved only on this device")).toBeHidden()
  expect(await saved(studio)).toMatchObject([{ body_weight: 77, waist: null }])
})

test("other clients can't read or add to someone's progress", async ({ studio }) => {
  const { url, anonKey } = localSupabase()
  const row = { client_id: studio.client.id, body_weight: 70 }
  check(await studio.admin.from("progress_entries").insert(row).select("id"))

  const other = createClient(url, anonKey, { auth: { persistSession: false } })
  check(await other.auth.signInWithPassword(await studio.addClient()))
  expect(check(await other.from("progress_entries").select("id"))).toEqual([])
  expect((await other.from("progress_entries").insert(row)).error).not.toBeNull()
})
