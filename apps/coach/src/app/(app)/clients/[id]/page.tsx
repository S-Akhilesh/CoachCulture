import { Suspense } from "react"
import Link from "next/link"

import { getClientActivity } from "@formfit/shared/coach/client-activity"
import { Button } from "@formfit/ui/button"

import { ClientDetailView } from "@/components/clients/client-detail-view"
import { getPageCoachId } from "@/lib/coach-session"
import { UUID_RE } from "@/lib/plan-action-utils"

export const instant = false

export default function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  return (
    <Suspense fallback={<ClientSkeleton />}>
      <ClientDetailData params={params} />
    </Suspense>
  )
}

async function ClientDetailData({ params }: { params: Promise<{ id: string }> }) {
  const coachId = await getPageCoachId()
  const { id } = await params
  const activity = UUID_RE.test(id) ? await getClientActivity(coachId, id) : null
  if (!activity) return <ClientNotFound />
  return <ClientDetailView {...activity} />
}

function ClientNotFound() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-start gap-4 py-16">
      <h2 className="text-xl font-semibold">Client not found</h2>
      <p className="text-sm text-muted-foreground">
        They may not be on your roster, or the link is invalid.
      </p>
      <Button nativeButton={false} render={<Link href="/clients" />}>
        Back to clients
      </Button>
    </div>
  )
}

function ClientSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-5xl flex-col gap-6"
      aria-busy="true"
      aria-label="Loading client"
    >
      <div className="h-24 animate-pulse rounded-xl bg-muted" />
      <div className="h-40 animate-pulse rounded-xl bg-muted" />
      <div className="h-96 animate-pulse rounded-xl bg-muted" />
    </div>
  )
}
