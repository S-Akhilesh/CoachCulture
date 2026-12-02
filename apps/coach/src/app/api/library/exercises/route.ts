import { listExerciseLibrary } from "@formfit/shared/coach/libraries"

import {
  PRIVATE_CACHE,
  getApiCoachId,
  serverError,
  unauthorized,
} from "@/lib/require-coach-api"

export async function GET() {
  const coachId = await getApiCoachId()
  if (!coachId) return unauthorized()

  try {
    const items = await listExerciseLibrary(coachId)
    return Response.json({ items }, { headers: PRIVATE_CACHE })
  } catch (error) {
    return serverError(error instanceof Error ? error.message : String(error))
  }
}
