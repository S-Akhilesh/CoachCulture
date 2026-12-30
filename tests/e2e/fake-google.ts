import type { Page } from "@playwright/test"

export const FAKE_GOOGLE_PORT = 3998

export type GoogleAccount = { email: string; name?: string }

/**
 * Stands in for Google's account chooser: the next time the page goes there, it
 * comes straight back signed in as this account, or cancelled if null.
 *
 * Supabase does everything else for real, using its Keycloak provider in place
 * of its Google one, which always talks to Google. fake-google-server.ts gives
 * it the account.
 */
export async function chooseGoogleAccount(page: Page, account: GoogleAccount | null) {
  await page.unrouteAll()
  await page.route(/\/auth\/v1\/authorize\?/, async (route) => {
    const url = new URL(route.request().url())
    if (url.searchParams.get("provider") !== "google") {
      throw new Error("The app should ask for Google.")
    }
    url.searchParams.set("provider", "keycloak")
    const response = await fetch(url, { redirect: "manual" })
    const chooser = new URL(response.headers.get("location")!)

    const back = new URL(chooser.searchParams.get("redirect_uri")!)
    back.searchParams.set("state", chooser.searchParams.get("state")!)
    if (account) {
      // The whole account is in the code, so the server has nothing to remember.
      back.searchParams.set("code", Buffer.from(JSON.stringify(account)).toString("base64url"))
    } else {
      back.searchParams.set("error", "access_denied")
      back.searchParams.set("error_description", "The user denied the request")
    }
    await route.fulfill({
      contentType: "text/html",
      body: `<script>location.replace(${JSON.stringify(back.href)})</script>`,
    })
  })
}
