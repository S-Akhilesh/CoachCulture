import Link from "next/link"

import { PAGE_SIZE } from "@/lib/coaches"

export function pageNumber(value?: string): number {
  const page = Number(value)
  return Number.isInteger(page) && page > 0 && page < 10_000 ? page : 1
}

export function Pager({
  page,
  total,
  href,
}: {
  page: number
  total: number
  href: (page: number) => string
}) {
  const pages = Math.ceil(total / PAGE_SIZE)
  if (pages <= 1) return null
  const link = "font-medium text-primary hover:underline"

  return (
    <div className="flex items-center justify-between text-sm text-muted-foreground">
      <span>
        Page {page} of {pages}
      </span>
      <span className="flex gap-4">
        {page > 1 ? (
          <Link href={href(page - 1)} className={link}>
            Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link href={href(page + 1)} className={link}>
            Next
          </Link>
        ) : null}
      </span>
    </div>
  )
}
