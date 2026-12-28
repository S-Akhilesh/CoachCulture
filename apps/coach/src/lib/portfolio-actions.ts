"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"

import { reportError } from "@formfit/shared/monitoring/server"
import { type PortfolioContent, parsePortfolio } from "@formfit/shared/portfolio"
import { createAdminClient } from "@formfit/shared/supabase/admin"
import { createClient } from "@formfit/shared/supabase/server"

import { type PlanActionResult, SESSION_EXPIRED, getCoachId } from "@/lib/plan-action-utils"

/** More than a full page needs, so swapping pictures works but hoarding doesn't. */
const MAX_FILES = 40
const DAY = 24 * 60 * 60 * 1000

const FAILED = { ok: false as const, error: "Something went wrong. Try again." }

export async function savePortfolio(
  input: PortfolioContent,
  publish: boolean
): Promise<PlanActionResult> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }

  const parsed = parsePortfolio(input, publish === true)
  if (!parsed.ok) return parsed

  const supabase = await createClient()
  const { error } = await supabase.rpc("save_coach_portfolio", {
    p_portfolio: parsed.value,
    p_publish: publish === true,
  })
  if (error?.code === "23505") {
    return { ok: false, error: "That username is taken. Try another." }
  }
  if (error?.code === "55000") {
    return {
      ok: false,
      error: "You've used 5 usernames, which is the most allowed. Go back to one of those.",
    }
  }
  if (error) {
    reportError("save portfolio", error)
    return FAILED
  }

  await removeUnusedPictures(coachId, parsed.value)
  revalidatePath("/portfolio")
  return { ok: true }
}

/** Takes a JPEG the browser has already shrunk. Returns its path. */
export async function uploadPortfolioPicture(
  form: FormData
): Promise<PlanActionResult<{ path: string }>> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }

  const file = form.get("file")
  if (!(file instanceof File) || file.size === 0 || file.size > 1_000_000) {
    return { ok: false, error: "That photo is too large. Try another." }
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return { ok: false, error: "That file isn't a photo we can use." }
  }

  const bucket = createAdminClient().storage.from("portfolio")
  const { data: files, error: listError } = await bucket.list(coachId, { limit: MAX_FILES })
  if (listError) {
    reportError("list portfolio pictures", listError)
    return FAILED
  }
  if (files.length >= MAX_FILES) {
    return {
      ok: false,
      error: "You've uploaded a lot of photos today. Save your page and add more tomorrow.",
    }
  }

  const path = `${coachId}/${randomUUID()}.jpg`
  const { error } = await bucket.upload(path, bytes, {
    contentType: "image/jpeg",
    cacheControl: "31536000",
  })
  if (error) {
    reportError("upload portfolio picture", error)
    return FAILED
  }
  return { ok: true, data: { path } }
}

/** Leaves the last day's alone: they may be on an edit that isn't saved yet. */
async function removeUnusedPictures(coachId: string, content: PortfolioContent) {
  const bucket = createAdminClient().storage.from("portfolio")
  const { data, error } = await bucket.list(coachId, { limit: MAX_FILES })
  if (error) return reportError("list portfolio pictures", error)

  const used = new Set([content.photo, ...content.gallery])
  const unused = data
    .filter((file) => file.created_at && Date.now() - Date.parse(file.created_at) > DAY)
    .map((file) => `${coachId}/${file.name}`)
    .filter((path) => !used.has(path))
  if (unused.length === 0) return

  const { error: removeError } = await bucket.remove(unused)
  if (removeError) reportError("remove portfolio pictures", removeError)
}
