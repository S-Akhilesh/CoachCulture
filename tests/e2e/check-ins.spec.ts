import type { Page } from "@playwright/test"

import { type Studio, check, expect, signIn, test } from "./fixtures"
import { fakeDevice } from "./fake-push"

const coachApp = "http://localhost:3000"
const clientApp = "http://localhost:3001"

/** Someone who joined today isn't asked about a week they weren't here for. */
const joinedLongAgo = async ({ admin }: Studio, clientId: string) =>
  check(
    await admin
      .from("coach_clients")
      .update({ created_at: new Date(Date.now() - 30 * 86_400_000).toISOString() })
      .eq("client_id", clientId)
      .select("id")
  )

const answer = async (page: Page, question: RegExp, rating: string) =>
  page.getByRole("group", { name: question }).getByText(rating, { exact: true }).click()

test("a client checks in, and their coach sees it and who is left", async ({ page, studio, browser }) => {
  await joinedLongAgo(studio, studio.client.id)
  const quiet = await studio.addClient()
  await joinedLongAgo(studio, quiet.id)

  await signIn(page, studio.client)
  await page.getByRole("button", { name: "Check in", exact: true }).click()
  await page.getByRole("button", { name: "Send to my coach" }).click()
  await expect(page.getByText("Choose an answer for training, food, sleep, energy.")).toBeVisible()
  await answer(page, /workouts/, "Great")
  await answer(page, /diet plan/, "Okay")
  await answer(page, /sleep/, "Poor")
  await answer(page, /energy/, "Good")
  await page.getByLabel(/Weight/).fill("71.5")
  await page.getByLabel(/Anything your coach/).fill("Travelled for work")
  await page.getByRole("button", { name: "Send to my coach" }).click()
  await expect(page.getByRole("main").getByText("Sent to your coach")).toBeVisible()

  // The weight is on their Progress page, once, even after changing the answers.
  await page.getByRole("button", { name: "Change answers" }).click()
  await page.getByLabel(/Weight/).fill("71")
  await page.getByRole("button", { name: "Send to my coach" }).click()
  await expect(page.getByText("71 kg")).toBeVisible()
  const weights = check(
    await studio.admin.from("progress_entries").select("body_weight").eq("client_id", studio.client.id)
  )
  expect(weights).toEqual([{ body_weight: 71 }])

  const computer = await browser.newContext({
    viewport: { width: 1200, height: 800 },
    isMobile: false,
    hasTouch: false,
  })
  const coach = await computer.newPage()
  await signIn(coach, studio.coach, coachApp)
  await coach.getByRole("link", { name: /1 new check-in/ }).click()
  await expect(coach.getByText("1 of 2 checked in")).toBeVisible()
  const done = coach.getByRole("list", { name: "Checked in" })
  await expect(done.getByText("Travelled for work")).toBeVisible()
  await expect(done.getByText("Poor · 2/5")).toBeVisible()
  await expect(done.getByText("New", { exact: true })).toBeVisible()
  await expect(coach.getByRole("list", { name: "Not yet" }).getByRole("listitem")).toHaveCount(1)

  // Seen once it was on screen, for both of them.
  await expect(async () => {
    await page.reload()
    await expect(page.getByText("Your coach has seen this")).toBeVisible({ timeout: 1000 })
  }).toPass()
  await coach.goto(coachApp)
  await expect(coach.getByText("Needs attention")).toBeVisible()
  await expect(coach.getByText(/new check-in$/)).toHaveCount(0)

  await coach.goto(`${coachApp}/clients/${studio.client.id}`)
  await coach.getByRole("tab", { name: "Check-ins" }).click()
  await expect(coach.getByText("Travelled for work")).toBeVisible()
})

test("someone new isn't asked yet, and other coaches see nothing", async ({ page, studio, browser }) => {
  await signIn(page, studio.client)
  await expect(page.getByRole("heading", { name: /^Hi,/ })).toBeVisible()
  await expect(page.getByText("How was your week?")).toHaveCount(0)

  const rival = await (await browser.newContext()).newPage()
  await signIn(rival, await studio.addCoach(), coachApp)
  await rival.goto(`${coachApp}/check-ins`)
  await expect(rival.getByText("No check-ins to show yet.")).toBeVisible()
})

test("a client is reminded once, and only if they haven't checked in", async ({ page, studio, request }) => {
  await joinedLongAgo(studio, studio.client.id)
  const phone = fakeDevice()
  await page.context().grantPermissions(["notifications"], { origin: clientApp })
  await phone.use(page)
  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/messages`)
  await page.getByRole("button", { name: "Turn on", exact: true }).click()
  await expect(page.getByText(/^Get a notification when/)).toHaveCount(0)

  const week = check(await studio.admin.rpc("check_in_week"))
  const remind = async (time: string) => {
    const now = encodeURIComponent(`${week}T${time}+05:30`)
    expect((await request.get(`${clientApp}/api/reminders?now=${now}`)).status()).toBe(200)
  }
  await remind("07:00:00")
  expect(await phone.received()).toEqual([])
  await remind("10:15:00")
  await remind("10:20:00")
  expect((await phone.received()).map(({ alert }) => alert)).toEqual([
    {
      title: "How was your week?",
      body: "Check in with your coach. It takes a minute.",
      path: `/${studio.client.id}/check-in`,
      always: false,
    },
  ])
})
