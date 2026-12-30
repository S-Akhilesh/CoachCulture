import Link from "next/link"

import { BrandMark } from "@/components/brand-mark"
import { LEGAL } from "@/lib/legal"

/** The layout of the privacy policy and the terms. */
export function LegalPage({
  title,
  updated,
  summary,
  children,
}: {
  title: string
  updated: string
  summary: string[]
  children: React.ReactNode
}) {
  return (
    <div className="min-h-svh bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-4 sm:px-6">
          <Link href="/" aria-label="CoachCulture home">
            <BrandMark />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-3 text-muted-foreground">Last updated {updated}</p>

        <div className="mt-8 rounded-2xl bg-primary/8 p-5 sm:p-6">
          <h2 className="font-semibold">In short</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 marker:text-primary">
            {summary.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>

        <div className="mt-12 space-y-12 leading-relaxed text-foreground/90">
          {children}
        </div>
      </main>

      <footer className="border-t border-border">
        <p className="mx-auto max-w-3xl px-4 py-6 text-sm text-muted-foreground sm:px-6">
          <Link href="/" className="underline underline-offset-4 hover:text-foreground">
            Back to CoachCulture
          </Link>
        </p>
      </footer>
    </div>
  )
}

export function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="scroll-mt-6 text-xl font-semibold tracking-tight sm:text-2xl">
        {title}
      </h2>
      {children}
    </section>
  )
}

export function List({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc space-y-2 pl-5 marker:text-primary">{children}</ul>
}

/** Where to write to us. */
export function ContactEmail() {
  return (
    <a
      href={`mailto:${LEGAL.contactEmail}`}
      className="font-medium text-primary underline underline-offset-4"
    >
      {LEGAL.contactEmail}
    </a>
  )
}
