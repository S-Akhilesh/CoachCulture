"use server"

import { revalidatePath } from "next/cache"

import type { CheckInAnswers } from "@formfit/shared/check-ins"
import { saveCheckIn } from "@formfit/shared/check-ins-store"

import { type LogActionResult, SESSION_EXPIRED, getClientId } from "@/lib/log-action-utils"

export async function saveMyCheckIn(answers: CheckInAnswers): Promise<LogActionResult> {
  const clientId = await getClientId()
  if (!clientId) return { ok: false, error: SESSION_EXPIRED }
  const result = await saveCheckIn(answers)
  if (result.ok) revalidatePath(`/${clientId}`, "layout")
  return result
}
