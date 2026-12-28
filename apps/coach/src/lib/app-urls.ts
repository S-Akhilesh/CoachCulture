export function getClientAppUrl() {
  return (
    process.env.NEXT_PUBLIC_CLIENT_APP_URL?.replace(/\/$/, "") ||
    "http://localhost:3001"
  )
}

export function getClientPortalUrl(clientId: string) {
  return `${getClientAppUrl()}/${clientId}`
}

/** Where coaches' public pages are: <site>/<username>. */
export function getLandingUrl() {
  return (
    process.env.NEXT_PUBLIC_LANDING_APP_URL?.replace(/\/$/, "") ||
    "http://localhost:3002"
  )
}
