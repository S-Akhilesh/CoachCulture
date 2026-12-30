"use server"

import { markCheckInsSeen } from "@formfit/shared/check-ins-store"

import { getCoachId } from "@/lib/plan-action-utils"

export async function markSeen(clientIds: string[]): Promise<void> {
  if (await getCoachId()) await markCheckInsSeen(clientIds)
}
