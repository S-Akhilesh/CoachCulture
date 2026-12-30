import { randomBytes } from "node:crypto"
import { deflateSync } from "node:zlib"

import { type Page, test as base, expect } from "@playwright/test"
import { type SupabaseClient, createClient } from "@supabase/supabase-js"

import { localSupabase } from "./local-supabase"

type Result<T> = { data: T; error: { message: string } | null }

function check<T>({ data, error }: Result<T>): NonNullable<T> {
  if (error) throw new Error(error.message)
  return data as NonNullable<T>
}

type User = { id: string; email: string; password: string }

export type Studio = {
  admin: SupabaseClient
  coach: User
  client: User
  addClient: () => Promise<User>
  /** Someone with an account and nothing else. */
  addUser: (kind: string) => Promise<User>
  /** Another coach, approved unless told otherwise. */
  addCoach: (status?: string) => Promise<User>
  setCoachStatus: (coachId: string, status: string) => Promise<void>
  /** Saves the coach's public page, as the coach. Returns its username. */
  savePortfolio: (more?: object, publish?: boolean) => Promise<string>
  exercises: string[]
  foods: { name: string; calories: number }[]
  /** Saves the plan as the coach, moving assigned clients to the new version. */
  saveWorkoutPlan: (name: string) => Promise<void>
  saveDietPlan: (name: string) => Promise<void>
}

/** A coach and a client of their own for every test, each with both plans. */
export const test = base.extend<{ studio: Studio }>({
  studio: async ({}, provide) => {
    const local = localSupabase()
    const options = { auth: { persistSession: false } }
    const admin = createClient(local.url, local.serviceKey, options)

    // Sign-ins are rate limited by address, which every test shares.
    check(await admin.from("auth_rate_limits").delete().gte("created_at", "2000-01-01").select("id"))

    const addUser = async (kind: string): Promise<User> => {
      const id = randomBytes(6).toString("hex")
      const user = { email: `${kind}-${id}@example.com`, password: randomBytes(12).toString("hex") }
      const { user: created } = check(
        await admin.auth.admin.createUser({
          ...user,
          email_confirm: true,
          user_metadata: { full_name: `Test ${kind} ${id}` },
        })
      )
      return { ...user, id: created!.id }
    }

    const setCoachStatus = async (coachId: string, status: string) => {
      check(
        await admin.from("coach_access").update({ status }).eq("coach_id", coachId).select("coach_id")
      )
    }
    const addCoach = async (status = "approved") => {
      const coach = await addUser("coach")
      check(await admin.rpc("admin_set_user_role", { p_user_id: coach.id, p_role: "coach" }))
      await setCoachStatus(coach.id, status)
      return coach
    }
    const coach = await addCoach()
    const addClient = async () => {
      const client = await addUser("client")
      check(
        await admin
          .from("coach_clients")
          .insert({ coach_id: coach.id, client_id: client.id })
          .select("id")
      )
      return client
    }
    const client = await addClient()

    const asCoach = createClient(local.url, local.anonKey, options)
    check(await asCoach.auth.signInWithPassword(coach))

    const exercises = check(
      await admin.from("exercises").select("id, name").is("owner_coach_id", null).order("name").limit(2)
    )
    const foods = check(
      await admin
        .from("foods")
        .select("id, name, calories")
        .is("owner_coach_id", null)
        .gt("calories", 50)
        .order("name")
        .limit(2)
    )

    const saver = (kind: "workout" | "diet", build: (name: string) => object) => {
      let planId: string | null = null
      return async (name: string) => {
        const isNew = planId === null
        planId = check(
          await asCoach.rpc(`save_${kind}_plan`, {
            p_plan_id: planId,
            p_plan: build(name),
            p_publish: true,
          })
        ) as string
        if (!isNew) return
        const { error } = await asCoach.rpc(`set_${kind}_plan_clients`, {
          p_plan_id: planId,
          p_client_ids: [client.id],
        })
        if (error) throw new Error(error.message)
      }
    }

    const saveWorkoutPlan = saver("workout", (name) => ({
      name,
      goal: "Strength",
      daysPerWeek: 1,
      days: [
        {
          name: "Day 1",
          focus: "Full Body",
          exercises: exercises.map((item) => ({ exerciseId: item.id, sets: 2, reps: "8-12", restSeconds: 60 })),
        },
        { name: "Day 2", isRestDay: true },
      ],
    }))
    const saveDietPlan = saver("diet", (name) => ({
      name,
      goal: "Maintenance",
      calorieTarget: 2000,
      proteinTarget: 150,
      carbsTarget: 200,
      fatTarget: 60,
      meals: foods.map((item, index) => ({
        name: index === 0 ? "Breakfast" : "Lunch",
        foods: [{ foodId: item.id, quantity: 2 }],
      })),
    }))
    const savePortfolio = async (more = {}, publish = true) => {
      const portfolio = {
        username: `coach-${coach.id.slice(0, 8)}`,
        name: "Asha Rao",
        headline: "Strength coach for beginners",
        languages: [],
        specialities: [],
        certifications: [],
        services: [],
        faqs: [],
        gallery: [],
        ...more,
      }
      const { error } = await asCoach.rpc("save_coach_portfolio", {
        p_portfolio: portfolio,
        p_publish: publish,
      })
      if (error) throw new Error(error.message)
      return portfolio.username
    }
    await saveWorkoutPlan("Plan A")
    await saveDietPlan("Diet A")

    await provide({
      admin,
      coach,
      client,
      addClient,
      addUser,
      addCoach,
      setCoachStatus,
      savePortfolio,
      exercises: exercises.map((item) => item.name),
      foods: foods.map((item) => ({ name: item.name, calories: Math.round(Number(item.calories)) })),
      saveWorkoutPlan,
      saveDietPlan,
    })
  },
})

export async function signIn(page: Page, user: User, origin = "") {
  await page.goto(`${origin}/login`)
  await page.getByLabel("Email").fill(user.email)
  await page.getByLabel("Password").fill(user.password)
  await page.getByRole("button", { name: "Sign in" }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
}

/** The link in the only email Supabase sent someone, checking it has our design. */
export async function emailedLink(email: string) {
  const { mailUrl } = localSupabase()
  let html = ""
  await expect(async () => {
    const found = await fetch(`${mailUrl}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
    const { messages } = await found.json()
    expect(messages).toHaveLength(1)
    html = (await (await fetch(`${mailUrl}/api/v1/message/${messages[0].ID}`)).json()).HTML
  }).toPass({ timeout: 10_000 })
  expect(html).toContain("https://coachculture.in/email/logo.png")
  return html.match(/href="([^"]+)"/)![1].replaceAll("&amp;", "&")
}

/** A plain PNG, large enough that it has to be shrunk. */
export function photo(size = 2000, shade = 120) {
  const crc = (data: Buffer) => {
    let c = ~0
    for (const byte of data) {
      c ^= byte
      for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
    }
    return ~c >>> 0
  }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length)
    body.copy(out, 4)
    out.writeUInt32BE(crc(body), body.length + 4)
    return out
  }
  const header = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 2, 0, 0, 0])
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, shade)])
  return {
    name: "me.png",
    mimeType: "image/png",
    buffer: Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(Buffer.concat(Array(size).fill(row)))),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  }
}

export { check, expect }
