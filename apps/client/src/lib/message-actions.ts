"use server"

import { type SendResult, markRead, sendMessage } from "@formfit/shared/messages-store"

import { SESSION_EXPIRED, getClientId } from "@/lib/log-action-utils"

export async function sendToCoach(id: string, body: string): Promise<SendResult> {
  const clientId = await getClientId()
  if (!clientId) return { ok: false, error: SESSION_EXPIRED }
  return sendMessage(clientId, clientId, id, body)
}

export async function markChatRead(upTo: number): Promise<void> {
  const clientId = await getClientId()
  if (clientId) await markRead(clientId, upTo)
}
