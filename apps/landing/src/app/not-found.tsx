import type { Metadata } from "next"

import { NotFoundPage } from "@formfit/ui/not-found-page"

export const metadata: Metadata = { title: "Page not found" }

export default function NotFound() {
  return (
    <NotFoundPage
      message="The link may be misspelled, or the coach has taken their page down."
      homeLabel="Go to CoachCulture"
    />
  )
}
