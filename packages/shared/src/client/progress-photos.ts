import "server-only"

import { reportError } from "../monitoring/server"
import type { PhotoAngle, ProgressPhoto } from "../progress-photos"
import { createAdminClient } from "../supabase/admin"
import { getAuthenticatedProfile } from "../supabase/auth"
import { createClient } from "../supabase/server"

export const PHOTO_BUCKET = "progress-photos"
/** More than three angles a week for nearly two years. */
export const MAX_PHOTOS = 300

export const photoPath = (clientId: string, id: string) => `${clientId}/${id}.jpg`

/** Newest first. Row-level security leaves out what the reader may not see. */
export async function getProgressPhotos(clientId: string): Promise<ProgressPhoto[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("progress_photos")
    .select("id, taken_on, angle")
    .eq("client_id", clientId)
    .order("taken_on", { ascending: false })
    .limit(MAX_PHOTOS)
  if (error) throw new Error(error.message)

  return data.map((row) => ({
    id: row.id,
    date: row.taken_on,
    angle: row.angle as PhotoAngle,
  }))
}

/**
 * The picture itself, for the signed-in client or their coach. Checked on every
 * request, so a copied address is no use to anyone else.
 */
export async function progressPhotoResponse(id: string): Promise<Response> {
  const notFound = () =>
    new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } })

  if (!/^[0-9a-f-]{36}$/i.test(id) || !(await getAuthenticatedProfile())) return notFound()

  const supabase = await createClient()
  const { data: photo, error } = await supabase
    .from("progress_photos")
    .select("id, client_id")
    .eq("id", id)
    .maybeSingle()
  if (error) reportError("find progress photo", error)
  if (!photo) return notFound()

  const { data: file, error: downloadError } = await createAdminClient()
    .storage.from(PHOTO_BUCKET)
    .download(photoPath(photo.client_id, photo.id))
  if (downloadError) {
    reportError("load progress photo", downloadError)
    return notFound()
  }

  return new Response(file, {
    headers: {
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      // Kept by this browser for a while, and only for this session.
      "Cache-Control": "private, max-age=3600",
      Vary: "Cookie",
    },
  })
}
