export function getCoachAppUrl() {
  return (
    process.env.NEXT_PUBLIC_COACH_APP_URL?.replace(/\/$/, "") ||
    "http://localhost:3000"
  )
}

/** The public website, where the privacy policy is. */
export function getLandingUrl() {
  return (
    process.env.NEXT_PUBLIC_LANDING_APP_URL?.replace(/\/$/, "") ||
    "http://localhost:3002"
  )
}
