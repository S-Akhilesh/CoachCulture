import { cn } from "cn"

/**
 * The CoachCulture mark: the coach's C around the client's. The name always
 * sits next to it, so it's hidden from screen readers. Files for use outside
 * the apps are in /brand.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 512 512"
      fill="none"
      strokeWidth={62}
      strokeLinecap="round"
      aria-hidden
      className={cn("size-8 shrink-0 text-primary", className)}
    >
      <path stroke="currentColor" d="M400.2 380.5A186 186 0 1 1 400.2 131.5" />
      <path stroke="#5ac663" d="M324.4 312.2A84 84 0 1 1 324.4 199.8" />
    </svg>
  )
}
