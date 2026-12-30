export function getClientAppUrl() {
  return (
    process.env.NEXT_PUBLIC_CLIENT_APP_URL?.replace(/\/$/, "") ||
    "http://localhost:3001"
  )
}

export function getClientPortalUrl(clientId: string) {
  return `${getClientAppUrl()}/${clientId}`
}

export function getAdminAppUrl() {
  return (
    process.env.NEXT_PUBLIC_ADMIN_APP_URL?.replace(/\/$/, "") ||
    "http://localhost:3003"
  )
}

/** Where coaches' public pages are: <site>/<username>. */
export function getLandingUrl() {
  return (
    process.env.NEXT_PUBLIC_LANDING_APP_URL?.replace(/\/$/, "") ||
    "http://localhost:3002"
  )
}
