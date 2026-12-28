export type ResetLink =
  | { kind: "none" }
  | { kind: "expired" }
  | { kind: "session"; accessToken: string; refreshToken: string }

/** Reads the part after # that Supabase adds to a link sent by an admin. */
export function readResetLink(hash: string): ResetLink {
  const params = new URLSearchParams(hash.replace(/^#/, ""))
  if (params.has("error") || params.has("error_code")) return { kind: "expired" }

  const accessToken = params.get("access_token")
  const refreshToken = params.get("refresh_token")
  return accessToken && refreshToken
    ? { kind: "session", accessToken, refreshToken }
    : { kind: "none" }
}
