import type { Page } from "@playwright/test"

import { check, expect, signIn, test } from "./fixtures"
import { fakeDevice } from "./fake-push"

const coachApp = "http://localhost:3000"
const clientApp = "http://localhost:3001"

const write = async (page: Page, text: string) => {
  await page.getByRole("textbox", { name: /^Message / }).fill(text)
  await page.getByRole("button", { name: "Send", exact: true }).click()
  await expect(page.getByText("Sending…")).toHaveCount(0)
}

const turnOn = async (page: Page) => {
  await page.getByRole("button", { name: "Turn on", exact: true }).click()
  await expect(page.getByText(/^Get a notification when/)).toHaveCount(0)
}

test("each side is notified of the other's messages, until they sign out", async ({
  page,
  studio,
  browser,
}) => {
  const phone = fakeDevice()
  await page.context().grantPermissions(["notifications"], { origin: clientApp })
  await phone.use(page)
  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/messages`)
  await turnOn(page)
  // It stays on. Then they leave the chat, so nothing is read as it arrives.
  await page.goto(`/${studio.client.id}`)
  await page.getByRole("button", { name: "Open menu" }).click()
  await expect(page.getByRole("button", { name: /App and notifications.*On/ })).toBeVisible()

  const laptop = fakeDevice("https://web.push.apple.com/")
  const context = await browser.newContext({
    viewport: { width: 1200, height: 800 },
    isMobile: false,
    hasTouch: false,
  })
  await context.grantPermissions(["notifications"], { origin: coachApp })
  const coach = await context.newPage()
  await laptop.use(coach)
  await signIn(coach, studio.coach, coachApp)
  await coach.goto(`${coachApp}/messages/${studio.client.id}`)
  await turnOn(coach)

  await write(coach, "How is the knee?")
  await write(coach, "Rest today")
  await expect.poll(async () => (await phone.received()).length).toBe(2)
  const [first] = await phone.received()
  expect(first.alert).toEqual({
    title: expect.stringContaining("Test coach"),
    // Who, never what: it shows on a locked phone.
    body: "Sent you a message",
    path: `/${studio.client.id}/messages`,
    always: false,
  })
  expect(first.headers.authorization).toMatch(/^vapid t=.+, k=.+/)
  expect(await laptop.received()).toEqual([])

  // The coach moves away and the client answers.
  await coach.goto(coachApp)
  await page.goto(`/${studio.client.id}/messages`)
  await write(page, "Much better")
  await expect.poll(async () => (await laptop.received()).length).toBe(1)
  expect((await laptop.received())[0].alert).toMatchObject({
    title: expect.stringContaining("Test client"),
    path: `/messages/${studio.client.id}`,
    always: true,
  })

  await page.goto(`/${studio.client.id}`)
  await page.getByRole("button", { name: "Open menu" }).click()
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(page).toHaveURL(/\/login/)
  await coach.goto(`${coachApp}/messages/${studio.client.id}`)
  await write(coach, "Are you there?")
  await expect(async () => {
    const [message] = check(
      await studio.admin.from("messages").select("alerted_at").eq("body", "Are you there?").eq("client_id", studio.client.id)
    )
    expect(message.alerted_at).not.toBeNull()
  }).toPass()
  expect(await phone.received()).toHaveLength(2)
})

test("notifications can be turned off, and a device that is gone is forgotten", async ({
  page,
  studio,
}) => {
  const device = fakeDevice(undefined, "gone")
  const saved = async () =>
    check(await studio.admin.from("push_devices").select("endpoint").eq("user_id", studio.client.id))
  await page.context().grantPermissions(["notifications"], { origin: clientApp })
  await device.use(page)
  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/messages`)
  await turnOn(page)
  expect(await saved()).toEqual([{ endpoint: device.endpoint }])

  await page.getByRole("button", { name: "Open menu" }).click()
  await page.getByRole("button", { name: /App and notifications/ }).click()
  await page.getByRole("button", { name: "Turn off notifications" }).click()
  await expect(page.getByRole("button", { name: "Turn on notifications" })).toBeVisible()
  expect(await saved()).toEqual([])

  await page.getByRole("button", { name: "Turn on notifications" }).click()
  await expect(page.getByRole("button", { name: "Turn off notifications" })).toBeVisible()
  await page.goto(`/${studio.client.id}`)
  const coach = await (await page.context().browser()!.newContext()).newPage()
  await signIn(coach, studio.coach, coachApp)
  await coach.goto(`${coachApp}/messages/${studio.client.id}`)
  await write(coach, "Hello?")
  await expect.poll(saved).toEqual([])
})

test("a notification shows, replaces the last one, and goes once the chat is open", async ({
  page,
  studio,
}) => {
  await page.context().grantPermissions(["notifications"], { origin: clientApp })
  await fakeDevice().use(page)
  await signIn(page, studio.client)

  // Hands sw.js a notification the way the browser does.
  const devtools = await page.context().newCDPSession(page)
  const registered = new Promise<string>((resolve) =>
    devtools.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
      if (registrations[0]) resolve(registrations[0].registrationId)
    })
  )
  await devtools.send("ServiceWorker.enable")
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null))
  const path = `/${studio.client.id}/messages`
  const deliver = async (title: string) =>
    devtools.send("ServiceWorker.deliverPushMessage", {
      origin: clientApp,
      registrationId: await registered,
      data: JSON.stringify({ title, body: "Sent you a message", path, always: false }),
    })
  const shown = () =>
    page.evaluate(async () =>
      (await (await navigator.serviceWorker.ready).getNotifications()).map(({ title, body }) => ({ title, body }))
    )

  await deliver("Asha")
  await expect.poll(shown).toEqual([{ title: "Asha", body: "Sent you a message" }])
  await deliver("Asha Rao")
  await expect.poll(shown).toEqual([{ title: "Asha Rao", body: "Sent you a message" }])

  check(
    await studio.admin
      .from("messages")
      .insert({
        id: crypto.randomUUID(),
        coach_id: studio.coach.id,
        client_id: studio.client.id,
        from_coach: true,
        body: "Hi",
      })
      .select("id")
  )
  await page.goto(path)
  await expect(page.getByRole("log").getByText("Hi")).toBeVisible()
  await expect.poll(shown).toEqual([])
})

test("an iPhone is shown how to add the app first, once if they say no", async ({ browser, studio }) => {
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  })
  const page = await context.newPage()
  // Safari has no notifications until the app is on the home screen.
  await page.addInitScript(() => Reflect.deleteProperty(window, "PushManager"))
  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/messages`)
  await page.getByRole("button", { name: "Set up" }).click()
  await expect(page.getByText("Add to Home Screen")).toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Not now" }).click()
  await page.reload()
  await expect(page.getByRole("log")).toBeAttached()
  await expect(page.getByRole("button", { name: "Set up" })).toHaveCount(0)
})

test("both apps can be installed, and strangers can't register a device", async ({ request }) => {
  for (const [app, name] of [
    [clientApp, "CoachCulture"],
    [coachApp, "Coach Studio"],
  ]) {
    const manifest = await (await request.get(`${app}/manifest.webmanifest`)).json()
    expect(manifest).toMatchObject({ short_name: name, display: "standalone", start_url: "/" })
    for (const { src } of manifest.icons) expect((await request.get(app + src)).status()).toBe(200)

    const worker = await request.get(`${app}/sw.js`)
    expect(worker.headers()["content-type"]).toContain("text/javascript")
    const { endpoint } = fakeDevice()
    const keys = { p256dh: "p".repeat(87), auth: "a".repeat(22) }
    const refused = await request.post(`${app}/api/notifications`, { data: { endpoint, keys } })
    expect(refused.status()).toBe(401)
  }
})
