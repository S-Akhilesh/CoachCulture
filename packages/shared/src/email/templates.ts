/**
 * Every email we send, in one shared design. Supabase sends the account ones, so
 * those are written to supabase/templates by `npm run emails` and pasted into its
 * dashboard (docs/AUTH.md).
 *
 * Mail apps are old browsers: tables, inline styles, no SVG and no web fonts.
 * It has to read well with images turned off.
 */

export type Email = { subject: string; text: string; html: string }

const SITE = "https://coachculture.in"
const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const GREEN = "#00713e"
const INK = "#131d17"
const MUTED = "#5b675e"
const BORDER = "#dce3de"
const TINT = "#f0f7f2"

const escape = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")

type Content = {
  subject: string
  /** Shown after the subject in the inbox list. */
  preview: string
  heading: string
  paragraphs: string[]
  person?: { name: string; role: string }
  button: { label: string; url: string }
  list?: { title: string; items: [title: string, text: string][] }
  /** What to know about the link. */
  note: string
  /** What to do if they didn't expect this. */
  unexpected: string
}

const table = (style: string, inside: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${style}">${inside}</table>`

function personRow({ name, role }: { name: string; role: string }) {
  const initials = name
    .split(" ")
    .map((word) => [...word][0])
    .filter((letter) => /\p{L}/u.test(letter))
  const shown = [initials[0], ...initials.slice(1).slice(-1)].join("").toUpperCase()
  return `
${table(
  `margin:0 0 24px;background:${TINT};border-radius:12px`,
  `<tr>
<td width="44" style="padding:14px 0 14px 16px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="44" height="44" align="center" valign="middle" bgcolor="${GREEN}" style="${FONT};width:44px;height:44px;border-radius:22px;background:${GREEN};color:#ffffff;font-size:16px;font-weight:600">${escape(shown)}</td></tr></table></td>
<td style="${FONT};padding:14px 16px;color:${INK};font-size:16px;line-height:22px;font-weight:600">${escape(name)}<br><span style="color:${MUTED};font-size:14px;font-weight:400">${escape(role)}</span></td>
</tr>`
)}`
}

function listRows({ title, items }: NonNullable<Content["list"]>) {
  const rows = items.map(
    ([name, text]) => `<tr>
<td width="22" valign="top" style="${FONT};padding:0 0 12px;color:${GREEN};font-size:16px;line-height:22px;font-weight:700">&#10003;</td>
<td valign="top" style="${FONT};padding:0 0 12px;color:${MUTED};font-size:15px;line-height:22px"><strong style="color:${INK};font-weight:600">${escape(name)}</strong><br>${escape(text)}</td>
</tr>`
  )
  return `
<p style="margin:0 0 14px;color:${INK};font-size:15px;line-height:22px;font-weight:600">${escape(title)}</p>
${table("margin:0 0 12px", rows.join("\n"))}`
}

function build(content: Content): Email {
  const { subject, preview, heading, paragraphs, person, button, list, note, unexpected } = content
  // Already an address or a Supabase placeholder; escaped for safety either way.
  const url = escape(button.url)

  const text = [
    heading,
    ...paragraphs,
    `${button.label}:\n${button.url}`,
    ...(list ? [`${list.title}\n${list.items.map(([a, b]) => `- ${a}: ${b}`).join("\n")}`] : []),
    note,
    unexpected,
    `CoachCulture\n${SITE}`,
  ].join("\n\n")

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escape(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${TINT}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escape(preview)}</div>
${table(
  `background:${TINT}`,
  `<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td style="padding:0 4px 20px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle" style="padding:0 10px 0 0"><img src="${SITE}/email/logo.png" width="36" height="36" alt="" style="display:block;border:0"></td>
<td valign="middle" style="${FONT};color:${INK};font-size:19px;font-weight:700;letter-spacing:-0.3px">CoachCulture</td>
</tr></table></td></tr>
<tr><td height="5" bgcolor="${GREEN}" style="height:5px;line-height:5px;font-size:0;background:${GREEN};border-radius:16px 16px 0 0">&nbsp;</td></tr>
<tr><td bgcolor="#ffffff" style="${FONT};background:#ffffff;border:1px solid ${BORDER};border-top:0;border-radius:0 0 16px 16px;padding:32px 28px;color:${INK}">
<h1 style="margin:0 0 16px;color:${INK};font-size:25px;line-height:32px;font-weight:700;letter-spacing:-0.4px">${escape(heading)}</h1>
${paragraphs
  .map((p) => `<p style="margin:0 0 24px;color:${INK};font-size:16px;line-height:25px">${escape(p)}</p>`)
  .join("\n")}${person ? personRow(person) : ""}
${table(
  "margin:0 0 28px",
  `<tr><td align="center" bgcolor="${GREEN}" style="background:${GREEN};border-radius:10px"><a href="${url}" style="${FONT};display:block;padding:15px 24px;color:#ffffff;font-size:16px;line-height:22px;font-weight:600;text-decoration:none">${escape(button.label)}</a></td></tr>`
)}${list ? listRows(list) : ""}
<p style="margin:0;padding:20px 0 0;border-top:1px solid ${BORDER};color:${MUTED};font-size:14px;line-height:21px">${escape(note)}</p>
<p style="margin:14px 0 0;color:${MUTED};font-size:13px;line-height:20px">Button not working? Copy this link into your browser:<br><a href="${url}" style="color:${GREEN};word-break:break-all">${url}</a></p>
</td></tr>
<tr><td align="center" style="${FONT};padding:24px 20px 0;color:${MUTED};font-size:13px;line-height:20px">${escape(unexpected)}<br><br><a href="${SITE}" style="color:${MUTED};text-decoration:underline">coachculture.in</a> &nbsp;&middot;&nbsp; <a href="${SITE}/privacy" style="color:${MUTED};text-decoration:underline">Privacy policy</a></td></tr>
</table>
</td></tr>`
)}
</body>
</html>
`
  return { subject, text, html }
}

/**
 * Names are typed by people: one line, a sensible length, and nothing a mail app
 * turns into a link. "S.Kumar" becomes "S. Kumar", and "site.com" isn't a link.
 */
export function emailName(name: string, fallback: string) {
  const clean = name
    .replace(/[@/\\:<>]/g, " ")
    .replace(/\.(?=\S)/g, ". ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
  return clean || fallback
}

/** What a client gets when a coach invites them. */
export function invitationEmail(input: {
  coachName: string
  clientName: string
  url: string
  /** How long the link works. */
  days: number
}): Email {
  const coach = emailName(input.coachName, "")
  const name = emailName(input.clientName, "")
  const who = coach || "Your coach"

  return build({
    subject: `${who} invited you to CoachCulture`,
    preview: "Accept to see your workouts and meal plans in one place.",
    heading: name ? `Hi ${name}, your coach has invited you` : "Your coach has invited you",
    paragraphs: [
      `${who} uses CoachCulture to share your workouts and meal plans and follow your progress.`,
    ],
    person: coach ? { name: coach, role: "Your coach" } : undefined,
    button: { label: "Accept invitation", url: input.url },
    list: {
      title: "What you'll get",
      items: [
        ["Workouts", "Your plan for each day, and a log for every set."],
        ["Meals", "What to eat, with calories and protein worked out."],
        ["Progress", "Your weight, measurements and photos over time."],
      ],
    },
    note: `This link works once, for ${input.days} days, and is only for you. Please don't forward it.`,
    unexpected: "Weren't expecting this? You can ignore it. No account is made unless you accept.",
  })
}

/** What admins get when a new coach is waiting for approval. */
export function coachRequestEmail(input: { name: string; email: string; url: string }): Email {
  const name = emailName(input.name, "")
  const who = name || "A new coach"

  return build({
    subject: `${who} is waiting for approval`,
    preview: "Review their coach account in the admin portal.",
    heading: "A new coach is waiting for approval",
    paragraphs: [
      `${who} (${input.email}) signed up and confirmed their email. They can't invite clients or make plans until you approve them.`,
    ],
    person: { name: who, role: input.email },
    button: { label: "Review request", url: input.url },
    note: "You'll need your password and authenticator code to sign in.",
    unexpected: "You're getting this because you're a CoachCulture admin.",
  })
}

/** What a coach gets when an admin approves them. */
export function coachApprovedEmail(input: { name: string; url: string }): Email {
  const name = emailName(input.name, "")

  return build({
    subject: "Your CoachCulture account is approved",
    preview: "Your studio is open. Here's how to get started.",
    heading: name ? `Welcome, ${name}. Your studio is open` : "Welcome. Your studio is open",
    paragraphs: ["We've approved your coach account, so you can start working with your clients."],
    button: { label: "Open your studio", url: input.url },
    list: {
      title: "Good first steps",
      items: [
        ["Make a plan", "Build a workout or diet plan you can give to several clients."],
        ["Invite a client", "They get an email with a link to join you."],
        ["Set up your portfolio", "A public page to share with people looking for a coach."],
      ],
    },
    note: "Sign in the same way you signed up: with your email and password, or with Google.",
    unexpected: "You're getting this because you signed up as a coach on CoachCulture.",
  })
}

/** Supabase fills this in when it sends the email. */
const SUPABASE_LINK = "{{ .ConfirmationURL }}"

/** The account emails Supabase sends, by the name of its template. */
export const accountEmails = {
  confirmation: build({
    subject: "Confirm your email for CoachCulture",
    preview: "One quick step to finish setting up your account.",
    heading: "Confirm your email",
    paragraphs: [
      "Welcome to CoachCulture. Confirm that this is your email address to finish setting up your account.",
    ],
    button: { label: "Confirm email", url: SUPABASE_LINK },
    note: "This link works once and expires soon, so use it now.",
    unexpected: "Didn't create an account? You can ignore this email.",
  }),
  recovery: build({
    subject: "Reset your CoachCulture password",
    preview: "Choose a new password for your account.",
    heading: "Choose a new password",
    paragraphs: ["Someone asked to reset the password for your CoachCulture account."],
    button: { label: "Choose a new password", url: SUPABASE_LINK },
    note: "This link works once and expires soon. If it has expired, ask for another from the sign-in page.",
    unexpected: "Didn't ask for this? You can ignore it. Your password stays the same.",
  }),
}
