import { Button } from "@formfit/ui/button"

import { BrandMark } from "@/components/brand-mark"

export function SiteHeader({ signupUrl, loginUrl }: { signupUrl: string; loginUrl: string }) {
  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <a href="#top" className="flex shrink-0" aria-label="CoachCulture home">
          <BrandMark />
        </a>
        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Primary">
          <Button
            nativeButton={false}
            variant="ghost"
            className="h-10 px-3 max-[359px]:hidden"
            render={<a href={loginUrl} />}
          >
            Sign in
          </Button>
          <Button nativeButton={false} className="h-10 px-4" render={<a href={signupUrl} />}>
            Start free
          </Button>
        </nav>
      </div>
    </header>
  )
}
