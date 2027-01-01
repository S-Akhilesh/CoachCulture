/** People never see this field, so only a program fills it in. */
export const TRAP_FIELD = "companyPage"
/** How long the form was open, in seconds. Added by the browser when it's sent. */
export const OPEN_SECONDS_FIELD = "openSeconds"

const MIN_SECONDS = 2

/**
 * Stops simple sign-up bots, which fill in every field, or send the form at
 * once or without running the page. Returns why, and what to tell a person who
 * was stopped by mistake.
 */
export function checkForBot(formData: FormData): { reason: string; error: string } | null {
  if (String(formData.get(TRAP_FIELD) ?? "") !== "") {
    return {
      reason: "filled the hidden field",
      error: "We couldn't create this account. Reload the page and type your details in yourself.",
    }
  }
  const seconds = Number(formData.get(OPEN_SECONDS_FIELD) || Number.NaN)
  if (!(seconds >= MIN_SECONDS)) {
    return {
      reason: Number.isNaN(seconds) ? "didn't run the page" : "too fast",
      error: "That was very quick. Please wait a moment and try again.",
    }
  }
  return null
}
