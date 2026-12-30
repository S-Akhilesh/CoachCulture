"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react"
import { usePathname } from "next/navigation"

/** The signed-in coach, from their profile (see app/(app)/layout.tsx). */
export type CoachIdentity = {
  name: string
  firstName: string
  email: string
  initials: string
}

type PageHeaderContextValue = {
  coach: CoachIdentity
  title: string
  description: string
  actions: React.ReactNode
  setActions: (actions: React.ReactNode) => void
}

const PageHeaderContext = createContext<PageHeaderContextValue | null>(null)

function getHeaderCopy(pathname: string, firstName: string) {
  if (pathname.startsWith("/clients")) {
    return {
      title: "Clients",
      description: "Manage your coaching clients",
    }
  }

  if (pathname.startsWith("/messages")) {
    return {
      title: "Messages",
      description: "Private chats with your clients",
    }
  }

  if (pathname.startsWith("/check-ins")) {
    return {
      title: "Check-ins",
      description: "How your clients' week went",
    }
  }

  if (pathname.startsWith("/workouts")) {
    const isBuilder =
      pathname.includes("/new") || pathname.includes("/edit")
    return {
      title: isBuilder ? "Workout Builder" : "Workouts",
      description: isBuilder
        ? "Design training days and exercises for your clients"
        : "Create and manage workout plans for your clients",
    }
  }

  if (pathname.startsWith("/diet-plans")) {
    const isBuilder =
      pathname.includes("/new") || pathname.includes("/edit")
    return {
      title: isBuilder ? "Diet Plan Builder" : "Diet Plans",
      description: isBuilder
        ? "Build meals and track nutrition targets for your clients"
        : "Create and manage nutrition plans for your clients",
    }
  }

  if (pathname.startsWith("/portfolio")) {
    return {
      title: "Portfolio",
      description: "Your own page to share with people looking for a coach",
    }
  }

  return {
    title: "Dashboard",
    description: `Welcome back, ${firstName}`,
  }
}

export function PageHeaderProvider({
  coach,
  children,
}: {
  coach: CoachIdentity
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const [actions, setActionsState] = useState<React.ReactNode>(null)
  const copy = useMemo(
    () => getHeaderCopy(pathname, coach.firstName),
    [pathname, coach.firstName]
  )

  const setActions = useCallback((next: React.ReactNode) => {
    setActionsState(next)
  }, [])

  const value = useMemo(
    () => ({
      coach,
      title: copy.title,
      description: copy.description,
      actions,
      setActions,
    }),
    [actions, coach, copy.description, copy.title, setActions]
  )

  return (
    <PageHeaderContext.Provider value={value}>
      {children}
    </PageHeaderContext.Provider>
  )
}

export function usePageHeader() {
  const context = useContext(PageHeaderContext)
  if (!context) {
    throw new Error("usePageHeader must be used within PageHeaderProvider")
  }
  return context
}

export function usePageHeaderActions(actions: React.ReactNode) {
  const { setActions } = usePageHeader()

  useEffect(() => {
    setActions(actions)
    return () => setActions(null)
  }, [actions, setActions])
}
