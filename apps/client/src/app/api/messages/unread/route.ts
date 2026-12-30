import { chatRefused, chatResponse, getUnreadCount } from "@formfit/shared/messages-store"
import { getAuthenticatedProfile } from "@formfit/shared/supabase/auth"

export async function GET() {
  const session = await getAuthenticatedProfile()
  if (session?.profile.role !== "client") return chatRefused(401)
  return chatResponse("count unread messages", async () => ({ unread: await getUnreadCount() }))
}
