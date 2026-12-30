import {
  beforeParam,
  chatRefused,
  chatResponse,
  getChatPage,
  getMyCoach,
} from "@formfit/shared/messages-store"
import { getAuthenticatedProfile } from "@formfit/shared/supabase/auth"

export async function GET(request: Request) {
  const session = await getAuthenticatedProfile()
  if (session?.profile.role !== "client") return chatRefused(401)

  const before = beforeParam(request.url)
  if (before === null) return chatRefused(400)
  const clientId = session.user.id
  return chatResponse("load chat", async () => {
    const coach = await getMyCoach(clientId)
    if (!coach) return { messages: [], more: false }
    return getChatPage({ coachId: coach.id, clientId, viewer: "client" }, before)
  })
}
