"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"

import { MAX_PHOTOS, PHOTO_BUCKET, photoPath } from "@formfit/shared/client/progress-photos"
import { reportError } from "@formfit/shared/monitoring/server"
import { PHOTO_ANGLES, photoDateProblem } from "@formfit/shared/progress-photos"
import { createAdminClient } from "@formfit/shared/supabase/admin"

import {
  type LogActionResult,
  SESSION_EXPIRED,
  getClientId,
} from "@/lib/log-action-utils"

const DAY_MS = 24 * 60 * 60 * 1000

const failed = (what: string, error: unknown): LogActionResult => {
  reportError(what, error)
  return { ok: false, error: "Something went wrong. Try again." }
}

/**
 * Takes a JPEG the browser has already shrunk. A photo already there for that
 * day and angle is replaced, so sending one again is harmless.
 */
export async function saveProgressPhoto(form: FormData): Promise<LogActionResult> {
  const clientId = await getClientId()
  if (!clientId) return { ok: false, error: SESSION_EXPIRED }

  const date = form.get("date")
  const angle = PHOTO_ANGLES.find((item) => item === form.get("angle"))
  const file = form.get("file")
  // The client's own day can be one ahead of UTC's.
  const lastDay = new Date(Date.now() + DAY_MS).toISOString().slice(0, 10)
  const problem = photoDateProblem(date, lastDay)
  if (problem) return { ok: false, error: problem }
  if (typeof date !== "string" || !angle) return { ok: false, error: "That photo isn't valid." }
  if (!(file instanceof File) || file.size === 0 || file.size > 1_000_000) {
    return { ok: false, error: "That photo is too large. Try another." }
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return { ok: false, error: "That file isn't a photo we can use." }
  }

  const admin = createAdminClient()
  const { data: photos, error: listError } = await admin
    .from("progress_photos")
    .select("id, taken_on, angle")
    .eq("client_id", clientId)
  if (listError) return failed("list progress photos", listError)

  const old = photos.find((photo) => photo.taken_on === date && photo.angle === angle)
  if (!old && photos.length >= MAX_PHOTOS) {
    return {
      ok: false,
      error: `You've reached ${MAX_PHOTOS} photos. Delete some older ones to add more.`,
    }
  }

  const id = randomUUID()
  const bucket = admin.storage.from(PHOTO_BUCKET)
  const { error: uploadError } = await bucket.upload(photoPath(clientId, id), bytes, {
    contentType: "image/jpeg",
  })
  if (uploadError) return failed("upload progress photo", uploadError)

  const { error } = await admin
    .from("progress_photos")
    .upsert(
      { id, client_id: clientId, taken_on: date, angle },
      { onConflict: "client_id,taken_on,angle" }
    )
  // Whichever picture no longer has a row goes.
  const unused = error ? id : old?.id
  if (unused) {
    const { error: removeError } = await bucket.remove([photoPath(clientId, unused)])
    if (removeError) reportError("remove progress photo", removeError)
  }
  if (error) return failed("save progress photo", error)

  revalidatePath(`/${clientId}`, "layout")
  return { ok: true }
}

/** Deletes a day's photos for good. */
export async function deleteProgressPhotos(date: string): Promise<LogActionResult> {
  const clientId = await getClientId()
  if (!clientId) return { ok: false, error: SESSION_EXPIRED }
  if (photoDateProblem(date, "9999-12-31")) {
    return { ok: false, error: "Those photos aren't there any more." }
  }

  const admin = createAdminClient()
  const { data: photos, error: listError } = await admin
    .from("progress_photos")
    .select("id")
    .eq("client_id", clientId)
    .eq("taken_on", date)
  if (listError) return failed("list progress photos", listError)

  if (photos.length > 0) {
    const ids = photos.map((photo) => photo.id)
    // Pictures first: if this stops halfway, the rows are still there to retry.
    const { error: removeError } = await admin.storage
      .from(PHOTO_BUCKET)
      .remove(ids.map((id) => photoPath(clientId, id)))
    if (removeError) return failed("remove progress photos", removeError)

    const { error } = await admin.from("progress_photos").delete().in("id", ids)
    if (error) return failed("delete progress photos", error)
  }

  revalidatePath(`/${clientId}`, "layout")
  return { ok: true }
}
