import type { Metadata } from "next"

import { NotFoundPage } from "@formfit/ui/not-found-page"

export const metadata: Metadata = { title: "Page not found | CoachCulture" }

export default function NotFound() {
  return (
    <NotFoundPage
      message="The link may be misspelled, or the page may have moved."
      homeLabel="Go to your dashboard"
    />
  )
}
