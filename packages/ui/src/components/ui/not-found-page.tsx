import Link from "next/link"

import { LogoMark } from "./logo-mark"

/** Shown in place of the framework's plain 404 page. */
export function NotFoundPage({
  message,
  homeLabel,
}: {
  message: string
  homeLabel: string
}) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="inline-flex items-center gap-2.5">
        <LogoMark />
        <span className="text-base font-semibold tracking-tight">CoachCulture</span>
      </span>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-balance">
        This page isn&apos;t available
      </h1>
      <p className="max-w-sm text-muted-foreground">{message}</p>
      <Link href="/" className="font-medium text-primary hover:underline">
        {homeLabel}
      </Link>
    </main>
  )
}
