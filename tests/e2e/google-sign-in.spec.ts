import { createHash, randomBytes } from "node:crypto"

import type { Page } from "@playwright/test"

import { chooseGoogleAccount } from "./fake-google"
import { type Studio, check, expect, test } from "./fixtures"

const coachApp = "http://localhost:3000"
const google = (page: Page) => page.getByRole("button", { name: "Continue with Google" })
const newEmail = (kind: string) => `${kind}-${randomBytes(6).toString("hex")}@example.com`

async function profilesOf(studio: Studio, email: string) {
  return check(await studio.admin.from("profiles").select("id, role, full_name").eq("email", email))
}

async function invite(studio: Studio, email: string) {
  const token = randomBytes(32).toString("hex")
  check(
    await studio.admin
      .from("client_invitations")
      .insert({
        coach_id: studio.coach.id,
        email,
        full_name: "Invited Client",
        token_hash: createHash("sha256").update(token, "utf8").digest("hex"),
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .select("id")
  )
  return token
}

test("a new coach signs up with Google and waits for approval", async ({ page, studio }) => {
  const email = newEmail("coach")
  await chooseGoogleAccount(page, { email, name: "Priya Shah" })

  // Signing in doesn't make a coach account by accident, or keep anything.
  await page.goto(`${coachApp}/login`)
  await google(page).click()
  await expect(page.getByText("no coach account for that Google email")).toBeVisible()
  expect(await profilesOf(studio, email)).toEqual([])
  await page.goto(`${coachApp}/clients`)
  await expect(page).toHaveURL(/\/login/)

  await page.goto(`${coachApp}/signup`)
  await google(page).click()
  await expect(page.getByRole("heading", { name: "Waiting for approval" })).toBeVisible()
  const [profile] = await profilesOf(studio, email)
  expect(profile).toMatchObject({ role: "coach", full_name: "Priya Shah" })

  await studio.setCoachStatus(profile.id, "approved")
  await page.context().clearCookies()
  await page.goto(`${coachApp}/login`)
  await google(page).click()
  await expect(page.getByText("Active clients")).toBeVisible()
})

test("people with a password can use Google for the same account", async ({ page, studio }) => {
  const { client, coach } = studio
  await chooseGoogleAccount(page, client)
  await page.goto("/login")
  await google(page).click()
  await expect(page).toHaveURL(new RegExp(`/${client.id}$`))
  await page.goto(`/${client.id}/workouts`)
  await expect(page.getByText("Plan A").first()).toBeVisible()
  expect(await profilesOf(studio, client.email)).toHaveLength(1)

  // Their password still works.
  await page.context().clearCookies()
  await page.goto("/login")
  await page.getByLabel("Email").fill(client.email)
  await page.getByLabel("Password").fill(client.password)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).toHaveURL(new RegExp(`/${client.id}$`))

  // Each app only takes its own people, and leaves the others' accounts alone.
  await page.context().clearCookies()
  await page.goto(`${coachApp}/signup`)
  await google(page).click()
  await expect(page.getByText("Coach access required")).toBeVisible()
  await chooseGoogleAccount(page, coach)
  await page.goto("/login")
  await google(page).click()
  await expect(page.getByText("Client access required")).toBeVisible()
  expect(await profilesOf(studio, client.email)).toMatchObject([{ id: client.id, role: "client" }])
  expect(await profilesOf(studio, coach.email)).toMatchObject([{ id: coach.id, role: "coach" }])
})

test("clients need an invitation, and the Google email it was sent to", async ({ page, studio }) => {
  const stranger = newEmail("stranger")
  await chooseGoogleAccount(page, { email: stranger, name: "A Stranger" })
  await page.goto("/login")
  await google(page).click()
  await expect(page.getByText("No coach has added that Google email")).toBeVisible()
  expect(await profilesOf(studio, stranger)).toEqual([])

  const email = newEmail("client")
  const token = await invite(studio, email)
  await page.goto(`/invite/${token}`)
  await google(page).click()
  await expect(page.getByText(`This invitation is for ${email}`)).toBeVisible()
  expect(await profilesOf(studio, stranger)).toEqual([])

  await chooseGoogleAccount(page, null)
  await google(page).click()
  await expect(page.getByText("Google sign-in didn't finish")).toBeVisible()

  await chooseGoogleAccount(page, { email, name: "Rahul Verma" })
  await google(page).click()
  await expect(page).not.toHaveURL(/invite|login/)
  const [profile] = await profilesOf(studio, email)
  expect(profile).toMatchObject({ role: "client", full_name: "Rahul Verma" })
  await expect(page).toHaveURL(new RegExp(`/${profile.id}$`))
  expect(
    check(await studio.admin.from("coach_clients").select("coach_id, status").eq("client_id", profile.id))
  ).toEqual([{ coach_id: studio.coach.id, status: "active" }])

  // Once.
  await page.goto(`/invite/${token}`)
  await expect(page.getByText("already been used")).toBeVisible()
})

test("an admin's account isn't removed for trying the client app", async ({ page, studio }) => {
  const admin = await studio.addUser("admin")
  check(await studio.admin.from("platform_admins").insert({ user_id: admin.id }).select("user_id"))
  await chooseGoogleAccount(page, admin)
  await page.goto("/login")
  await google(page).click()
  await expect(page.getByText("No coach has added that Google email")).toBeVisible()
  expect(await profilesOf(studio, admin.email)).toHaveLength(1)
})
