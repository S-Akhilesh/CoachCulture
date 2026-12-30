import {
  beforeParam,
  chatRefused,
  chatResponse,
  getChatPage,
} from "@formfit/shared/messages-store"

import { UUID_RE } from "@/lib/plan-action-utils"
import { getApiCoachId } from "@/lib/require-coach-api"

export async function GET(request: Request, { params }: { params: Promise<{ clientId: string }> }) {
  const coachId = await getApiCoachId()
  if (!coachId) return chatRefused(401)

  const { clientId } = await params
  const before = beforeParam(request.url)
  if (!UUID_RE.test(clientId) || before === null) return chatRefused(400)
  // Someone else's client has no messages here: the database leaves them out.
  return chatResponse("load chat", () => getChatPage({ coachId, clientId, viewer: "coach" }, before))
}
