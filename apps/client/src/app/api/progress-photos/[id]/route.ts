import { progressPhotoResponse } from "@formfit/shared/client/progress-photos"

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return progressPhotoResponse((await params).id)
}
