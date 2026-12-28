import Link from "next/link"

import { BrandMark } from "@/components/brand-mark"

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-6 text-center">
      <BrandMark />
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-balance">
        This page isn&apos;t available
      </h1>
      <p className="max-w-sm text-muted-foreground">
        The link may be misspelled, or the coach has taken their page down.
      </p>
      <Link href="/" className="font-medium text-primary hover:underline">
        Go to CoachCulture
      </Link>
    </main>
  )
}
