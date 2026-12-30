/** The email a client gets when a coach invites them. Kept plain: fancy ones look like spam. */

export type InvitationEmail = {
  coachName: string
  clientName: string
  url: string
  /** How long the link works. */
  days: number
}

const escape = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")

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

export function invitationEmail({ coachName, clientName, url, days }: InvitationEmail) {
  const coach = emailName(coachName, "Your coach")
  const name = emailName(clientName, "")
  const hello = name ? `Hi ${name},` : "Hi,"
  const intro = `${coach} has invited you to CoachCulture, where you'll find your workouts and meal plans and can log your progress.`
  const limits = `The link works once, for ${days} days, and is only for you. Please don't forward it.`
  const unexpected = `If you weren't expecting this, you can ignore it. No account is made unless you accept.`

  return {
    subject: `${coach} invited you to CoachCulture`,
    text: [hello, intro, `Accept the invitation:\n${url}`, limits, unexpected].join("\n\n"),
    html: `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#f6f8f6;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#1c2420">
<div style="max-width:480px;margin:0 auto;padding:32px 16px">
<div style="background:#ffffff;border:1px solid #e1e7e2;border-radius:12px;padding:28px 24px;font-size:16px;line-height:1.5">
<p style="margin:0 0 20px;font-weight:600;color:#246b42">CoachCulture</p>
<p style="margin:0 0 12px">${escape(hello)}</p>
<p style="margin:0 0 24px">${escape(intro)}</p>
<p style="margin:0 0 24px"><a href="${escape(url)}" style="display:inline-block;background:#246b42;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">Accept invitation</a></p>
<p style="margin:0 0 12px;font-size:14px;color:#55625a">${escape(limits)}</p>
<p style="margin:0;font-size:14px;color:#55625a">Button not working? Copy this into your browser:<br><a href="${escape(url)}" style="color:#246b42;word-break:break-all">${escape(url)}</a></p>
</div>
<p style="margin:16px 8px 0;font-size:13px;color:#55625a">${escape(unexpected)}</p>
</div>
</body>
</html>
`,
  }
}
