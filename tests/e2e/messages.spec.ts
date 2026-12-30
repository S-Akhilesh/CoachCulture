import { randomUUID } from "node:crypto"

import type { Page } from "@playwright/test"

import { type Studio, check, expect, signIn, test } from "./fixtures"

const coachApp = "http://localhost:3000"
const clientApp = "http://localhost:3001"

const write = async (page: Page, text: string) => {
  await page.getByRole("textbox", { name: /^Message / }).fill(text)
  await page.getByRole("button", { name: "Send", exact: true }).click()
}
const chat = (page: Page) => page.getByRole("log")

/** Messages that were there before the test. */
const seed = async ({ admin, coach, client }: Studio, count: number, fromCoach = false) =>
  check(
    await admin
      .from("messages")
      .insert(
        Array.from({ length: count }, (_, i) => ({
          id: randomUUID(),
          coach_id: coach.id,
          client_id: client.id,
          from_coach: fromCoach,
          body: `Message number ${i + 1}`,
          created_at: new Date(Date.now() - 86_400_000 + i * 1000).toISOString(),
        }))
      )
      .select("id")
  )

test("a client and their coach chat", async ({ page, studio, browser }) => {
  await signIn(page, studio.client)
  await page.getByRole("link", { name: "Messages" }).click()
  await expect(page.getByText("Only the two of you see this chat")).toBeVisible()
  await write(page, "Can I swap squats?\nMy knee hurts")
  await expect(chat(page).getByText("My knee hurts")).toBeVisible()
  await expect(page.getByText("Sending…")).toHaveCount(0)

  // The coach finds it from the dashboard, and opening it is what marks it read.
  const computer = await browser.newContext({
    viewport: { width: 1200, height: 800 },
    isMobile: false,
    hasTouch: false,
  })
  const coach = await computer.newPage()
  await signIn(coach, studio.coach, coachApp)
  await expect(coach.getByRole("link", { name: "Messages 1 unread" })).toBeVisible()
  await expect(page.getByText("Seen")).toHaveCount(0)
  await coach.getByRole("link", { name: /1 unread message/ }).click()
  await expect(chat(coach).getByText("My knee hurts")).toBeVisible()
  await expect(coach.getByRole("link", { name: "Messages", exact: true })).toBeVisible()
  await expect(page.getByText("Seen")).toBeVisible()

  // Enter sends from a computer, and links can be opened.
  const box = coach.getByRole("textbox", { name: /^Message / })
  await box.fill("Try this: https://youtu.be/abc")
  await box.press("Enter")
  await expect(box).toHaveValue("")
  await expect(coach.getByRole("navigation", { name: "Chats" }).getByText("You: Try this")).toBeVisible({
    timeout: 20_000,
  })
  await expect(chat(page).getByRole("link", { name: "https://youtu.be/abc" })).toHaveAttribute(
    "rel",
    "noreferrer"
  )

  // It is all still there after closing the page.
  await page.reload()
  await expect(chat(page).getByText("Try this:")).toBeVisible()
  await expect(chat(page).getByText("My knee hurts")).toBeVisible()
})

test("a client sees that something is waiting, until they read it", async ({ page, studio }) => {
  await seed(studio, 2, true)
  await signIn(page, studio.client)
  await page.getByRole("link", { name: "Messages 2 unread" }).click()
  await expect(chat(page).getByText("Message number 2")).toBeVisible()
  await expect(page.getByRole("link", { name: "Messages", exact: true })).toBeVisible()
})

test("a long chat opens at the end, with the rest a tap away", async ({ page, studio }) => {
  await seed(studio, 70)
  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/messages`)
  await expect(page.getByText("Message number 70")).toBeInViewport()
  await expect(page.getByText("Message number 20", { exact: true })).toHaveCount(0)
  await page.getByRole("button", { name: "Show earlier messages" }).click()
  await expect(page.getByText("Message number 1", { exact: true })).toBeAttached()
  await expect(page.getByRole("button", { name: "Show earlier messages" })).toHaveCount(0)
  await expect(page.getByText(/^Message number/)).toHaveCount(70)

  // The page itself never scrolls sideways, and the box to write in stays on screen.
  await expect(page.getByRole("textbox", { name: /^Message / })).toBeInViewport()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(overflow).toBe(0)
})

test("a message that didn't send can be sent again, once", async ({ page, studio }) => {
  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/messages`)
  await page.route("**/messages", (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback()
  )
  await write(page, "Are you there?")
  await expect(page.getByText("Couldn't send.")).toBeVisible()
  await page.unroute("**/messages")
  await page.getByRole("button", { name: "Send again" }).click()
  await expect(page.getByText("Couldn't send.")).toHaveCount(0)
  await expect(page.getByText("Sending…")).toHaveCount(0)
  await expect(chat(page).getByText("Are you there?")).toHaveCount(1)
  expect(
    check(await studio.admin.from("messages").select("id").eq("client_id", studio.client.id))
  ).toHaveLength(1)
})

test("nobody else can read or join a chat", async ({ studio, browser }) => {
  await seed(studio, 1)
  const visit = async (user: Parameters<typeof signIn>[1] | null, app: string) => {
    const page = await (await browser.newContext()).newPage()
    if (user) await signIn(page, user, app)
    return page
  }

  const rival = await visit(await studio.addCoach(), coachApp)
  const theirs = await rival.request.get(`${coachApp}/api/messages/${studio.client.id}`)
  expect(await theirs.json()).toEqual({ messages: [], more: false })
  await rival.goto(`${coachApp}/messages/${studio.client.id}`)
  await expect(rival.getByText("This chat isn't available.")).toBeVisible()

  const other = await visit(await studio.addClient(), clientApp)
  expect(await (await other.request.get(`${clientApp}/api/messages`)).json()).toEqual({
    messages: [],
    more: false,
  })

  const stranger = await visit(null, clientApp)
  for (const address of [
    `${clientApp}/api/messages`,
    `${clientApp}/api/messages/unread`,
    `${coachApp}/api/messages`,
    `${coachApp}/api/messages/unread`,
    `${coachApp}/api/messages/${studio.client.id}`,
  ]) {
    expect((await stranger.request.get(address)).status()).toBe(401)
  }

  // Their own coach still reads the chat once they are inactive, but can't add to it.
  check(
    await studio.admin
      .from("coach_clients")
      .update({ status: "inactive" })
      .eq("client_id", studio.client.id)
      .select("id")
  )
  const coach = await visit(studio.coach, coachApp)
  await coach.goto(`${coachApp}/messages/${studio.client.id}`)
  await expect(chat(coach).getByText("Message number 1")).toBeVisible()
  await expect(coach.getByText("This client is inactive.")).toBeVisible()
  await expect(coach.getByRole("textbox")).toHaveCount(0)
})
