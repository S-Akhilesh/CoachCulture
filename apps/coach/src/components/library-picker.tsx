"use client"

import { useLayoutEffect, useRef } from "react"
import { Check, Search } from "lucide-react"

import { Button } from "@formfit/ui/button"
import { Input } from "@formfit/ui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@formfit/ui/sheet"

/** The panel around the exercise and food lists. It stays open until Done. */
export function LibraryPicker({
  open,
  onOpenChange,
  title,
  description,
  search,
  onSearch,
  placeholder,
  added,
  target,
  detail = false,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  search: string
  onSearch: (search: string) => void
  placeholder: string
  /** How many were added since it was opened. */
  added: number
  /** The day or meal they're added to. */
  target: string
  /** Showing one item or a form instead of the list. */
  detail?: boolean
  children: React.ReactNode
}) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const listPosition = useRef(0)

  // Back from a form or an item, the list is where the coach left it.
  useLayoutEffect(() => {
    if (!detail && scrollRef.current) scrollRef.current.scrollTop = listPosition.current
  }, [detail])

  const change = (next: boolean) => {
    listPosition.current = 0
    onOpenChange(next)
  }

  return (
    <Sheet open={open} onOpenChange={change}>
      <SheetContent
        side="right"
        className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md"
        // On a phone, focusing the search would open the keyboard over the list.
        initialFocus={() =>
          window.matchMedia("(pointer: coarse)").matches ? titleRef.current : true
        }
      >
        <SheetHeader className="border-b border-border pr-12">
          <SheetTitle
            render={<h2 ref={titleRef} tabIndex={-1} className="outline-none" />}
          >
            {title}
          </SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>

        <div
          key={detail ? "detail" : "list"}
          ref={scrollRef}
          // Not onScroll: it can come after the tap that leaves the list.
          onClickCapture={(event) => {
            if (!detail) listPosition.current = event.currentTarget.scrollTop
          }}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4"
        >
          {detail ? null : (
            <div className="sticky top-0 z-10 -mx-4 bg-popover px-4 py-3">
              <Search className="pointer-events-none absolute top-1/2 left-6.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(event) => onSearch(event.target.value)}
                placeholder={placeholder}
                aria-label={placeholder}
                className="h-9 bg-muted/40 pl-8"
              />
            </div>
          )}
          <div className={detail ? "pt-4" : "space-y-3"}>{children}</div>
        </div>

        {detail ? null : (
          <div className="flex items-center justify-between gap-3 border-t border-border px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <p aria-live="polite" className="min-w-0 truncate text-sm text-muted-foreground">
              {added > 0 ? `${added} added to ${target}` : `Adding to ${target}`}
            </p>
            <Button onClick={() => change(false)}>Done</Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

/** Marks a row that's already in the day or meal. */
export function AddedMark({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <span className="ml-2 inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-[0.7rem] font-normal text-primary">
      <Check className="size-3" />
      Added{count > 1 ? ` ×${count}` : ""}
    </span>
  )
}
