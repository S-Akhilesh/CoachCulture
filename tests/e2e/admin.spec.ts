import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto"

import type { Page } from "@playwright/test"

import { emailsTo, linkIn } from "./fake-resend"
import { check, emailedLink, expect, photo, signIn, test, type Studio } from "./fixtures"

const adminApp = "http://localhost:3003"
const coachApp = "http://localhost:3000"
const clientApp = "http://localhost:3001"
const landingSite = "http://localhost:3002"

/** What an authenticator app would show for this key right now. */
function authenticatorCode(secret: string) {
  const bits = [...secret.replace(/[\s=]/g, "")]
    .map((char) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(char).toString(2).padStart(5, "0"))
    .join("")
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const hash = createHmac("sha1", key).update(counter).digest()
  const number = hash.readUInt32BE(hash[hash.length - 1] & 15) & 0x7fffffff
  return String(number % 1_000_000).padStart(6, "0")
}

async function enterPassword(page: Page, user: { email: string; password: string }) {
  await page.goto(`${adminApp}/login`)
  await page.getByLabel("Email").fill(user.email)
  await page.getByLabel("Password").fill(user.password)
  await page.getByRole("button", { name: "Continue" }).click()
}

async function addAdmin(studio: Studio) {
  const user = await studio.addUser("admin")
  check(await studio.admin.from("platform_admins").insert({ user_id: user.id }).select("user_id"))
  return user
}

/** Signs in for the first time and returns the authenticator key. */
async function setUpAdmin(page: Page, studio: Studio) {
  const user = await addAdmin(studio)
  await enterPassword(page, user)
  await page.getByRole("button", { name: "Set up authenticator app" }).click()
  await expect(page.getByAltText(/QR code/)).toBeVisible()
  await page.getByText("Can't scan it?").click()
  const secret = (await page.locator("code").textContent())!.trim()
  await page.getByLabel("6-digit code").fill(authenticatorCode(secret))
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()
  return { user, secret }
}

test("an admin needs both their password and a code", async ({ page, studio }) => {
  // Coaches get the same answer as a wrong password, and no session.
  await enterPassword(page, studio.coach)
  await expect(page.getByText("Email or password is incorrect.")).toBeVisible()
  await page.goto(`${adminApp}/coaches`)
  await expect(page).toHaveURL(/\/login/)

  const { user, secret } = await setUpAdmin(page, studio)
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(page).toHaveURL(/\/login/)

  // The password alone opens nothing, and no second app can be linked.
  await enterPassword(page, user)
  await expect(page.getByRole("heading", { name: "Enter your code" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Set up authenticator app" })).toHaveCount(0)
  await page.goto(`${adminApp}/coaches`)
  await expect(page).toHaveURL(/\/verify/)

  const wrong = String((Number(authenticatorCode(secret)) + 1) % 1_000_000).padStart(6, "0")
  await page.getByLabel("6-digit code").fill(wrong)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByText("That code didn't work")).toBeVisible()

  await page.getByLabel("6-digit code").fill(authenticatorCode(secret))
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()
})

test("an admin approves, suspends and reactivates a coach", async ({ page, studio, browser }) => {
  const coach = await studio.addCoach("pending")
  const coachPage = await (await browser.newContext()).newPage()
  await signIn(coachPage, coach, coachApp)
  await expect(coachPage.getByRole("heading", { name: "Waiting for approval" })).toBeVisible()
  await coachPage.getByRole("button", { name: "A friend" }).click()
  await expect(coachPage.getByText("Thanks, that helps us a lot.")).toBeVisible()

  await setUpAdmin(page, studio)
  await expect(page.getByRole("heading", { name: "How coaches found us" })).toBeVisible()
  await expect(page.getByRole("listitem").filter({ hasText: /^A friend\d+ coach/ })).toBeVisible()
  await page.getByRole("link", { name: "Coaches", exact: true }).click()
  const find = async (tab: RegExp) => {
    // The overview has links with the same names, and can still be on screen.
    const link = page.getByRole("navigation", { name: "Filter" }).getByRole("link", { name: tab })
    await link.click()
    await expect(link).toHaveAttribute("aria-current", "page")
    await page.getByLabel("Search coaches").fill(coach.email)
    await page.getByRole("button", { name: "Search" }).click()
    await expect(page.getByRole("listitem").filter({ hasText: coach.email })).toBeVisible()
  }

  await find(/^Waiting/)
  await expect(page.getByText("Heard about us: A friend")).toBeVisible()
  await page.getByRole("button", { name: /^Approve/ }).click()
  await expect(page.getByText("No coaches here match")).toBeVisible()
  await expect(page.getByText(/ approved$/)).toBeVisible()
  const [approval] = await emailsTo(coach.email)
  expect(approval.subject).toBe("Your CoachCulture account is approved")
  await coachPage.goto(linkIn(approval))
  await expect(coachPage.getByText("Active clients")).toBeVisible()

  await find(/^Active/)
  await page.getByRole("button", { name: /^Suspend/ }).click()
  await page.getByLabel("Reason").fill("Payment overdue")
  await page.getByRole("dialog").getByRole("button", { name: "Suspend" }).click()
  await expect(page.getByText("No coaches here match")).toBeVisible()
  await coachPage.goto(`${coachApp}/clients`)
  await expect(coachPage.getByRole("heading", { name: "Account suspended" })).toBeVisible()
  await expect(coachPage.getByText("Payment overdue")).toHaveCount(0)

  await find(/^Suspended/)
  await page.getByRole("button", { name: /^Reactivate/ }).click()
  await expect(page.getByText("No coaches here match")).toBeVisible()
  await coachPage.goto(`${coachApp}/clients`)
  await expect(coachPage.getByRole("button", { name: "Invite client" }).first()).toBeVisible()
  // The email is only for the first time.
  expect(await emailsTo(coach.email)).toHaveLength(1)

  await page.goto(`${adminApp}/activity`)
  const entries = page.getByRole("listitem").filter({ hasText: coach.email.split("@")[0].split("-")[1] })
  await expect(entries).toHaveCount(3)
  await expect(entries.nth(1)).toContainText("suspended")
  await expect(entries.nth(1)).toContainText("Reason: Payment overdue")
})

test("coaches who never signed in are kept apart", async ({ page, studio, browser }) => {
  const coach = await studio.addCoach("pending")
  await setUpAdmin(page, studio)

  const row = await search(page, "/coaches?status=unfinished", "Search coaches", coach.email)
  await expect(row.getByRole("button", { name: /^(Approve|Reject)/ })).toHaveCount(0)
  await expect(row.getByRole("button", { name: /^Delete/ })).toBeVisible()
  await page.goto(`${adminApp}/coaches?q=${coach.email}`)
  await expect(page.getByText("No coaches here match")).toBeVisible()

  const coachPage = await (await browser.newContext()).newPage()
  await signIn(coachPage, coach, coachApp)
  await expect(coachPage.getByRole("heading", { name: "Waiting for approval" })).toBeVisible()
  await page.reload()
  await expect(page.getByRole("button", { name: /^Approve/ })).toBeVisible()
})

test("approving works even if the coach can't be emailed", async ({ page, studio }) => {
  const refused = await studio.addUser("bounce")
  const unconfirmed = `unconfirmed-${randomBytes(6).toString("hex")}@example.com`
  const { user } = check(await studio.admin.auth.admin.createUser({ email: unconfirmed }))
  for (const id of [refused.id, user!.id]) {
    const { error } = await studio.admin.rpc("admin_set_user_role", { p_user_id: id, p_role: "coach" })
    expect(error).toBeNull()
    // Waiting only lists coaches who have signed in.
    await studio.setCoachStatus(id, "rejected")
  }

  await setUpAdmin(page, studio)
  for (const [coach, warning] of [
    [{ id: refused.id, email: refused.email }, "let them know yourself"],
    [{ id: user!.id, email: unconfirmed }, "haven't confirmed their email"],
  ] as const) {
    const row = await search(page, "/coaches?status=rejected", "Search coaches", coach.email)
    await row.getByRole("button", { name: /^Approve/ }).click()
    await expect(page.getByText(warning)).toBeVisible()
    expect(check(await studio.admin.from("coach_access").select("status").eq("coach_id", coach.id))).toEqual([
      { status: "approved" },
    ])
  }
  expect(await emailsTo(unconfirmed)).toEqual([])
})

test("a suspended coach's clients keep their plan, but nobody new can join", async ({ page, studio }) => {
  const token = randomBytes(32).toString("hex")
  const email = `invited-${randomBytes(6).toString("hex")}@example.com`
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
  await studio.setCoachStatus(studio.coach.id, "suspended")

  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/workouts`)
  await expect(page.getByText("Plan A").first()).toBeVisible()
  await page.context().clearCookies()

  await page.goto(`/invite/${token}`)
  const password = `Aa1!${randomBytes(12).toString("hex")}`
  await page.getByLabel("Password", { exact: true }).fill(password)
  await page.getByLabel("Confirm password").fill(password)
  await page.getByRole("button", { name: /accept|create|join/i }).click()
  await expect(page.getByText("can't take on clients right now")).toBeVisible()
  expect(check(await studio.admin.from("profiles").select("id").eq("email", email))).toEqual([])
})

/**
 * Opens a page of the admin app and searches it for someone. Goes there by address:
 * after a change, the message about it can cover the menu on a phone.
 */
async function search(page: Page, path: string, label: string, email: string) {
  await page.goto(`${adminApp}${path}`)
  await page.getByLabel(label).fill(email)
  await page.getByRole("button", { name: "Search" }).click()
  await expect(page).toHaveURL(/q=/)
  return page.getByRole("listitem").filter({ hasText: email })
}

test("an admin moves a client to another coach", async ({ page, studio, browser }) => {
  const newCoach = await studio.addCoach()
  await setUpAdmin(page, studio)

  const row = await search(page, "/clients", "Search clients", studio.client.email)
  await row.getByRole("button", { name: /^Move/ }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("button", { name: "Move client" })).toBeDisabled()
  await dialog.getByLabel("New coach").fill(studio.coach.email)
  await expect(dialog.getByText("No other active coaches found.")).toBeVisible()
  await dialog.getByLabel("New coach").fill(newCoach.email)
  await dialog.getByRole("radio", { name: newCoach.email }).check()
  await dialog.getByLabel("Reason").fill("Asked to switch")
  await dialog.getByRole("button", { name: "Move client" }).click()
  await expect(dialog).toHaveCount(0)
  const newName = newCoach.email.split("@")[0].replace("-", " ")
  await expect(row).toContainText(newName)

  await page.goto(`${adminApp}/activity`)
  const entry = page.getByRole("listitem").filter({ hasText: /moved/ }).filter({ hasText: newName })
  await expect(entry).toContainText("Reason: Asked to switch")

  for (const [coach, visible] of [[newCoach, true], [studio.coach, false]] as const) {
    const coachPage = await (await browser.newContext()).newPage()
    await signIn(coachPage, coach, coachApp)
    await coachPage.goto(`${coachApp}/clients`)
    await expect(coachPage.getByRole("heading", { name: "Clients", exact: true })).toBeVisible()
    await expect(coachPage.getByText(studio.client.email).filter({ visible: true })).toHaveCount(
      visible ? 1 : 0
    )
  }

  // The old plan has stopped.
  const theirs = await (await browser.newContext()).newPage()
  await signIn(theirs, studio.client, clientApp)
  await theirs.goto(`${clientApp}/${studio.client.id}/workouts`)
  await expect(theirs.getByText("No workout plan assigned")).toBeVisible()
})

test("an admin cancels an invitation", async ({ page, studio, browser }) => {
  const token = randomBytes(32).toString("hex")
  const email = `invited-${randomBytes(6).toString("hex")}@example.com`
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
  await setUpAdmin(page, studio)

  const row = await search(page, "/invitations", "Search invitations", email)
  await row.getByRole("button", { name: /^Cancel invitation/ }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Cancel invitation" }).click()
  await expect(page.getByText("No invitations here match")).toBeVisible()

  const invited = await (await browser.newContext()).newPage()
  await invited.goto(`${clientApp}/invite/${token}`)
  await expect(invited.getByLabel("Confirm password")).toHaveCount(0)
})

for (const kind of ["coach", "client"] as const) {
  test(`a ${kind} chooses a new password from an admin's link`, async ({ page, studio, browser }) => {
    const user = studio[kind]
    const other = kind === "coach" ? await studio.addCoach() : await studio.addClient()
    const app = kind === "coach" ? coachApp : clientApp
    await setUpAdmin(page, studio)

    const row =
      kind === "coach"
        ? await search(page, "/coaches?status=approved", "Search coaches", user.email)
        : await search(page, "/clients", "Search clients", user.email)
    await row.getByRole("button", { name: /^Reset password/ }).click()
    await page.getByRole("button", { name: "Send email" }).click()
    await expect(page.getByText(`Reset link sent to ${user.email}`)).toBeVisible()

    // Opened on a browser where someone else is signed in: the link must win.
    const theirs = await (await browser.newContext()).newPage()
    await signIn(theirs, other, app)
    const link = await emailedLink(user.email)
    await theirs.goto(link)
    await expect(theirs.getByText(user.email)).toBeVisible()
    expect(theirs.url()).toBe(`${app}/auth/update-password`)

    const password = `Aa1!${randomBytes(12).toString("hex")}`
    await theirs.getByLabel("New password").fill(password)
    await theirs.getByLabel("Confirm password").fill(password)
    await theirs.getByRole("button", { name: "Update password" }).click()
    await theirs.waitForURL((url) => !url.pathname.includes("update-password"))

    const fresh = await (await browser.newContext()).newPage()
    await signIn(fresh, { ...user, password }, app)

    // The other account is untouched, and the link works once.
    const again = await (await browser.newContext()).newPage()
    await again.goto(link)
    await expect(again).toHaveURL(/\/login\?error=link_expired/)
    await signIn(again, other, app)
  })
}

test("an admin hides a coach's page and shows it again", async ({ page, studio, request }) => {
  const url = `${coachApp}/api/portfolio/${await studio.savePortfolio()}`
  await setUpAdmin(page, studio)

  const row = await search(page, "/portfolios", "Search portfolios", studio.coach.email)
  await row.getByRole("button", { name: /^Hide/ }).click()
  await page.getByLabel("Reason").fill("Fake certificate")
  await page.getByRole("dialog").getByRole("button", { name: "Hide page" }).click()
  await expect(page.getByText("No portfolios here match")).toBeVisible()
  expect((await request.get(url)).status()).toBe(404)

  // Publishing again doesn't undo it.
  await studio.savePortfolio()
  expect((await request.get(url)).status()).toBe(404)

  const hidden = await search(page, "/portfolios?state=hidden", "Search portfolios", studio.coach.email)
  await hidden.getByRole("button", { name: /^Show again/ }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Show page" }).click()
  await expect(page.getByText("No portfolios here match")).toBeVisible()
  expect((await request.get(url)).status()).toBe(200)
})

test("an admin chooses who the home page shows", async ({ page, studio }) => {
  // Names are the same for every test's coach, so this one gets its own.
  const name = `Asha ${studio.coach.id.slice(0, 8)}`
  const username = await studio.savePortfolio({
    name,
    city: "Bengaluru",
    training: "both",
    yearsExperience: 8,
    specialities: ["Fat loss", "Strength", "Yoga", "Running"],
  })
  const visitor = await page.context().newPage()
  const card = visitor.getByRole("link", { name })
  await visitor.goto(landingSite)
  await expect(visitor.getByRole("heading", { name: "Also included" })).toBeVisible()
  await expect(card).toHaveCount(0)

  await setUpAdmin(page, studio)
  const row = await search(page, "/portfolios", "Search portfolios", studio.coach.email)
  await row.getByRole("button", { name: /^Show on home page/ }).click()
  const confirm = page.getByRole("dialog").getByRole("button", { name: "Show coach" })
  await expect(confirm).toBeDisabled()
  await page.getByRole("checkbox", { name: /The coach said yes/ }).click()
  await confirm.click()
  await expect(row.getByText("On home page", { exact: true })).toBeVisible()

  await visitor.reload()
  await expect(visitor.getByRole("region", { name: "Meet our coaches" })).toBeVisible()
  await expect(card).toContainText("Strength coach for beginners")
  await expect(card).toContainText("Bengaluru · Online and in person · 8 years")
  await expect(card.getByRole("listitem")).toHaveText(["Fat loss", "Strength", "Yoga"])
  await card.click()
  await expect(visitor).toHaveURL(`${landingSite}/${username}`)
  await expect(visitor.getByRole("heading", { level: 1, name })).toBeVisible()

  await row.getByRole("button", { name: /^Take off home page/ }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Take off" }).click()
  await expect(row.getByRole("button", { name: /^Show on home page/ })).toBeVisible()
  await visitor.goto(landingSite)
  await expect(visitor.getByRole("heading", { name: "Also included" })).toBeVisible()
  await expect(card).toHaveCount(0)

  await page.goto(`${adminApp}/activity`)
  await expect(page.getByText(/took .* off the home page/).first()).toBeVisible()
})

/** A finished workout and an eaten meal from the client's current plans. */
async function logWorkoutAndMeal({ admin, client }: Studio) {
  const workout = check(
    await admin
      .from("workout_assignments")
      .select("id, revision:workout_plan_revisions!inner(days:workout_revision_days(id, day_order, exercises:workout_revision_exercises(id)))")
      .eq("client_id", client.id)
      .single()
  ) as unknown as {
    id: string
    revision: { days: { id: string; day_order: number; exercises: { id: string }[] }[] }
  }
  const day = workout.revision.days.find((item) => item.day_order === 1)!
  const now = new Date().toISOString()
  const session = check(
    await admin
      .from("workout_sessions")
      .insert({
        client_id: client.id,
        workout_assignment_id: workout.id,
        workout_revision_day_id: day.id,
        started_at: now,
        completed_at: now,
        status: "completed",
      })
      .select("id")
      .single()
  )
  check(
    await admin
      .from("exercise_set_logs")
      .insert({
        workout_session_id: session.id,
        workout_revision_exercise_id: day.exercises[0].id,
        set_number: 1,
        actual_reps: 10,
        is_completed: true,
      })
      .select("id")
  )
  const diet = check(
    await admin
      .from("diet_assignments")
      .select("id, revision:diet_plan_revisions!inner(meals:diet_revision_meals(id))")
      .eq("client_id", client.id)
      .single()
  ) as unknown as { id: string; revision: { meals: { id: string }[] } }
  check(
    await admin
      .from("meal_logs")
      .insert({
        client_id: client.id,
        diet_assignment_id: diet.id,
        diet_revision_meal_id: diet.revision.meals[0].id,
        status: "completed",
      })
      .select("id")
  )
  return session.id as string
}

async function addPicture(studio: Studio, bucket: string, folder: string) {
  const id = randomUUID()
  // The buckets only take JPEGs, going by what the upload says it is.
  check(
    await studio.admin.storage
      .from(bucket)
      .upload(`${folder}/${id}.jpg`, photo(20).buffer, { contentType: "image/jpeg" })
  )
  return id
}

async function picturesIn(studio: Studio, bucket: string, folder: string) {
  return check(await studio.admin.storage.from(bucket).list(folder)).length
}

/** Fills in the dialog, which stays locked until the email matches. */
async function confirmDelete(page: Page, email: string) {
  const dialog = page.getByRole("dialog")
  const button = dialog.getByRole("button", { name: "Delete account" })
  await dialog.getByLabel("Reason").fill("Asked by email")
  await dialog.getByLabel("Their email, to confirm").fill("someone@example.com")
  await expect(button).toBeDisabled()
  await dialog.getByLabel("Their email, to confirm").fill(email)
  await button.click()
  return dialog
}

test("an admin deletes a client and everything they stored", async ({ page, studio, browser }) => {
  const { admin, client, coach } = studio
  await logWorkoutAndMeal(studio)
  const picture = await addPicture(studio, "progress-photos", client.id)
  check(
    await admin
      .from("progress_photos")
      .insert({ id: picture, client_id: client.id, taken_on: "2026-12-01", angle: "front" })
      .select("id")
  )
  const now = Date.now()
  check(
    await admin
      .from("client_invitations")
      .insert({
        coach_id: coach.id,
        email: client.email,
        full_name: "Invited Client",
        token_hash: createHash("sha256").update(randomBytes(32)).digest("hex"),
        expires_at: new Date(now + 86_400_000).toISOString(),
        status: "accepted",
        accepted_at: new Date(now).toISOString(),
        accepted_by: client.id,
      })
      .select("id")
  )
  const theirs = await (await browser.newContext()).newPage()
  await signIn(theirs, client, clientApp)

  await setUpAdmin(page, studio)
  const row = await search(page, "/clients", "Search clients", client.email)
  await row.getByRole("button", { name: /^Delete account/ }).click()
  await expect(await confirmDelete(page, client.email)).toHaveCount(0)
  await expect(page.getByText("No clients here match")).toBeVisible()

  for (const [table, column] of [
    ["profiles", "id"],
    ["workout_sessions", "client_id"],
    ["meal_logs", "client_id"],
    ["progress_photos", "client_id"],
    ["client_invitations", "accepted_by"],
  ]) {
    expect(check(await admin.from(table).select(column).eq(column, client.id)), table).toEqual([])
  }
  expect(await picturesIn(studio, "progress-photos", client.id)).toBe(0)

  await page.goto(`${adminApp}/activity`)
  await expect(
    page.getByRole("listitem").filter({ hasText: "deleted a client's account" }).first()
  ).toContainText("Reason: Asked by email")

  // Being signed in already doesn't help.
  await theirs.goto(`${clientApp}/${client.id}/workouts`)
  await expect(theirs).toHaveURL(/\/login/)
  await theirs.getByLabel("Email").fill(client.email)
  await theirs.getByLabel("Password").fill(client.password)
  await theirs.getByRole("button", { name: "Sign in" }).click()
  await expect(theirs.getByText("Invalid login credentials")).toBeVisible()
  await expect(theirs).toHaveURL(/\/login/)
})

test("an admin deletes a coach, and past clients keep their history", async ({
  page,
  studio,
  browser,
  request,
}) => {
  const { admin, client, coach } = studio
  const sessionId = await logWorkoutAndMeal(studio)
  const picture = await addPicture(studio, "portfolio", coach.id)
  const publicPage = `${coachApp}/api/portfolio/${await studio.savePortfolio({
    photo: `${coach.id}/${picture}.jpg`,
  })}`
  expect((await request.get(publicPage)).status()).toBe(200)
  const newCoach = await studio.addCoach()

  // Refused while they have a client, and nothing is touched.
  await setUpAdmin(page, studio)
  const row = await search(page, "/coaches?status=approved", "Search coaches", coach.email)
  await row.getByRole("button", { name: /^Delete account/ }).click()
  await expect(await confirmDelete(page, coach.email)).toContainText("This coach still has clients")
  expect(await picturesIn(studio, "portfolio", coach.id)).toBe(1)

  const clientRow = await search(page, "/clients", "Search clients", client.email)
  await clientRow.getByRole("button", { name: /^Move/ }).click()
  const move = page.getByRole("dialog")
  await move.getByLabel("New coach").fill(newCoach.email)
  await move.getByRole("radio", { name: newCoach.email }).check()
  await move.getByLabel("Reason").fill("Coach is leaving")
  await move.getByRole("button", { name: "Move client" }).click()
  await expect(move).toHaveCount(0)

  await search(page, "/coaches?status=approved", "Search coaches", coach.email)
  await row.getByRole("button", { name: /^Delete account/ }).click()
  await expect(await confirmDelete(page, coach.email)).toHaveCount(0)
  await expect(page.getByText("No coaches here match")).toBeVisible()

  expect(check(await admin.from("profiles").select("id").eq("id", coach.id))).toEqual([])
  expect(await picturesIn(studio, "portfolio", coach.id)).toBe(0)
  expect((await request.get(publicPage)).status()).toBe(404)

  const theirs = await (await browser.newContext()).newPage()
  await signIn(theirs, client, clientApp)
  await theirs.goto(`${clientApp}/${client.id}/workouts/history/${sessionId}`)
  await expect(theirs.getByText("Plan A").first()).toBeVisible()
  await expect(theirs.getByText(studio.exercises[0]).first()).toBeVisible()
})

test("an admin can't delete an admin", async ({ page, studio }) => {
  // The coach becomes an admin too.
  const { admin, coach, client } = studio
  check(await admin.from("platform_admins").insert({ user_id: coach.id }).select("user_id"))
  check(await admin.from("coach_clients").delete().eq("client_id", client.id).select("id"))

  await setUpAdmin(page, studio)
  const row = await search(page, "/coaches?status=approved", "Search coaches", coach.email)
  await row.getByRole("button", { name: /^Delete account/ }).click()
  await expect(await confirmDelete(page, coach.email)).toContainText("belongs to an admin")
  expect(check(await admin.from("profiles").select("id").eq("id", coach.id))).toHaveLength(1)
})
