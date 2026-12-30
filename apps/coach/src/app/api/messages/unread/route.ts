import { chatRefused, chatResponse, getUnreadCount } from "@formfit/shared/messages-store"

import { getApiCoachId } from "@/lib/require-coach-api"

export async function GET() {
  if (!(await getApiCoachId())) return chatRefused(401)
  return chatResponse("count unread messages", async () => ({ unread: await getUnreadCount() }))
}
