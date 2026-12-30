"use server"

import { type SendResult, markRead, sendMessage } from "@formfit/shared/messages-store"

import { SESSION_EXPIRED, getCoachId } from "@/lib/plan-action-utils"

export async function sendToClient(clientId: string, id: string, body: string): Promise<SendResult> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  return sendMessage(coachId, clientId, id, body)
}

export async function markChatRead(clientId: string, upTo: number): Promise<void> {
  if (await getCoachId()) await markRead(clientId, upTo)
}
