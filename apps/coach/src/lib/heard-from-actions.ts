"use server"

import { HEARD_FROM_DETAIL_MAX, isHeardFrom } from "@formfit/shared/heard-from"
import { reportError } from "@formfit/shared/monitoring/server"
import { createClient } from "@formfit/shared/supabase/server"

/** Saves how the signed-in coach heard about us. They may not be approved yet. */
export async function saveHeardFrom(source: string, detail: string): Promise<{ ok: boolean }> {
  if (!isHeardFrom(source)) return { ok: false }

  const supabase = await createClient()
  const { error } = await supabase.rpc("save_heard_from", {
    p_source: source,
    p_detail: String(detail ?? "").trim().slice(0, HEARD_FROM_DETAIL_MAX),
  })
  if (error) {
    reportError("save how a coach heard about us", error)
    return { ok: false }
  }
  return { ok: true }
}
