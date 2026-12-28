import { cn } from "cn"

import { LogoMark } from "@formfit/ui/logo-mark"

export function BrandMark({
  className,
  showWordmark = true,
}: {
  className?: string
  showWordmark?: boolean
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {showWordmark ? (
        <span className="text-base font-semibold tracking-tight">CoachCulture</span>
      ) : null}
    </span>
  )
}
