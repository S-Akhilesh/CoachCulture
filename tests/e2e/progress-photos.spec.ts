import type { Page } from "@playwright/test"

import { type Studio, check, expect, photo, signIn, test } from "./fixtures"

const clientApp = "http://localhost:3001"
const coachApp = "http://localhost:3000"

const stored = async ({ admin, client }: Studio) =>
  check(await admin.storage.from("progress-photos").list(client.id)).map((file) => file.name)

const loaded = (page: Page, alt: string) =>
  expect
    .poll(() => page.getByAltText(alt, { exact: true }).evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)

async function addPhoto(page: Page, day: string, angle: string, shade: number) {
  await page.getByLabel("Taken on").fill(day)
  await page.getByLabel(`Add ${angle}`).setInputFiles(photo(1600, shade))
  await expect(page.getByLabel(`Replace ${angle}`)).toBeAttached()
}

test("a client adds photos and their coach compares them", async ({ page, studio, browser }) => {
  check(
    await studio.admin
      .from("progress_entries")
      .insert([
        { client_id: studio.client.id, recorded_at: "2026-01-04T12:00:00Z", body_weight: 80 },
        { client_id: studio.client.id, recorded_at: "2026-03-02T12:00:00Z", body_weight: 76.5 },
      ])
      .select("id")
  )

  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/progress`)
  await addPhoto(page, "2026-01-05", "front", 60)
  await expect(page.getByText("Comparing starts once", { exact: false })).toBeVisible()
  await addPhoto(page, "2026-02-02", "front", 120)
  await addPhoto(page, "2026-03-02", "front", 180)
  await addPhoto(page, "2026-03-02", "side", 180)
  await expect(page.getByText("8 weeks apart · -3.5 kg")).toBeVisible()
  await loaded(page, "Before: Front, Jan 5, 2026")
  expect(await stored(studio)).toHaveLength(4)

  // Another photo for the same day and angle takes the old one's place.
  const before = await stored(studio)
  await page.getByLabel("Replace side").setInputFiles(photo(1600, 90))
  await expect.poll(async () => (await stored(studio)).join() !== before.join()).toBe(true)
  await expect.poll(async () => (await stored(studio)).length).toBe(4)

  const coach = await (await browser.newContext()).newPage()
  await signIn(coach, studio.coach, coachApp)
  await coach.goto(`${coachApp}/clients/${studio.client.id}`)
  await coach.getByRole("tab", { name: "Photos" }).click()
  await expect(coach.getByText("8 weeks apart · -3.5 kg")).toBeVisible()
  await loaded(coach, "Before: Front, Jan 5, 2026")
  await loaded(coach, "After: Front, Mar 2, 2026")
  await coach.getByLabel("Before").selectOption({ label: "Feb 2, 2026" })
  await expect(coach.getByText("4 weeks apart")).toBeVisible()
  await expect(coach.getByText("No weight logged that week")).toBeVisible()
  await loaded(coach, "Before: Front, Feb 2, 2026")
  // Coaches look, and only the client can delete.
  await expect(coach.getByRole("button", { name: /Delete photos/ })).toHaveCount(0)

  await page.getByRole("button", { name: "Delete photos from Mar 2, 2026" }).click()
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  await expect(page.getByText("Photos deleted")).toBeVisible()
  await expect(page.getByText("4 weeks apart")).toBeVisible()
  expect(await stored(studio)).toHaveLength(2)
})

test("nobody else can open a client's photo", async ({ page, studio, browser }) => {
  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/progress`)
  await addPhoto(page, "2026-01-05", "front", 60)
  const [row] = check(
    await studio.admin.from("progress_photos").select("id").eq("client_id", studio.client.id)
  )
  const path = `/api/progress-photos/${row.id}`

  const mine = await page.request.get(clientApp + path)
  expect(mine.status()).toBe(200)
  expect(mine.headers()["content-type"]).toBe("image/jpeg")
  expect(mine.headers()["cache-control"]).toContain("private")

  const open = async (user: { id: string; email: string; password: string } | null, app: string) => {
    const context = await browser.newContext()
    const visitor = await context.newPage()
    if (user) await signIn(visitor, user, app)
    const response = await visitor.request.get(app + path, { maxRedirects: 0 })
    await context.close()
    return response.status()
  }
  expect(await open(studio.coach, coachApp)).toBe(200)
  expect(await open(null, clientApp)).toBe(404)
  expect(await open(null, coachApp)).toBe(404)
  expect(await open(await studio.addClient(), clientApp)).toBe(404)
  expect(await open(await studio.addCoach(), coachApp)).toBe(404)
})
