# CoachCulture authentication & onboarding

Auth-only implementation. Mock/localStorage business data is unchanged.

## Architecture

Both apps share one Supabase Auth project via `@formfit/shared/supabase/*`.

| Portal | Port | Role gate |
|--------|------|-----------|
| Coach (`apps/coach`) | 3000 | `profiles.role = coach` + `coach_access.status = approved` |
| Client (`apps/client`) | 3001 | `profiles.role = client` + active `coach_clients` row |
| Admin (`apps/admin`) | 3003 | `platform_admins` row + authenticator code |

Sessions use `@supabase/ssr` cookies. `proxy.ts` refreshes sessions; layouts enforce roles server-side.

**Never** set roles from browser metadata. Signup trigger always creates `client`. Coach promotion uses `admin_set_user_role` with the **service_role** key on the server only (`SUPABASE_SERVICE_ROLE_KEY`, never `NEXT_PUBLIC_`).

## Environment variables

Copy each app’s `.env.example` into `.env.local`.

| Variable | Where | Purpose |
|----------|-------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | both | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | both | Browser/server anon key |
| `NEXT_PUBLIC_COACH_APP_URL` | both | Coach origin (redirects, emails) |
| `NEXT_PUBLIC_CLIENT_APP_URL` | both | Client origin (invites, emails) |
| `SUPABASE_SERVICE_ROLE_KEY` | both (server) | Trusted provisioning + invitations + rate limits |
| `NEXT_PUBLIC_ADMIN_APP_URL` | coach | Admin origin, for the email about a new coach. Production's is in `apps/coach/.env.production` |
| `RESEND_API_KEY` | coach, admin (server) | Coach app: emails invitations, and admins about new coaches. Admin app: emails coaches when they're approved. Sending access to coachculture.in only. Without it, production refuses to invite; in development the email is printed in the terminal |
| `AUTH_REQUIRE_EMAIL_CONFIRMATION` | both (optional) | `true`/`false` override. Default: required in production, optional in development |

Never prefix secrets with `NEXT_PUBLIC_`. Never commit real secret values.

## Supabase dashboard — redirect allowlist

Inspected callback routes:

- Coach: `apps/coach/src/app/auth/callback/route.ts`
- Client: `apps/client/src/app/auth/callback/route.ts`

`next` query values are allowlisted server-side (no open redirects):

- Coach: `/`, `/auth/update-password`
- Client: `/login`, `/auth/update-password`

### Local development — add exactly these Redirect URLs

**Site URL:** `http://localhost:3000`

**Additional Redirect URLs:**

```text
http://localhost:3000/auth/callback
http://localhost:3000/auth/update-password
http://localhost:3001/auth/callback
http://localhost:3001/auth/update-password
```

The local Supabase in `supabase/config.toml` allows every path on both ports instead.

Do **not** use broad wildcards like `http://localhost:3001/invite/**` for Auth redirects. Invitation acceptance is an app route that does not rely on Supabase Auth redirect allowlisting for the invite token path.

### Production

**Site URL:** `https://coach.coachculture.in`

**Additional Redirect URLs:**

```text
https://coach.coachculture.in/auth/callback
https://coach.coachculture.in/auth/update-password
https://app.coachculture.in/auth/callback
https://app.coachculture.in/auth/update-password
```

Keep the matching `*.vercel.app` entries while those addresses are still in use.

### Auth email settings

1. Email + password provider enabled.
2. **Production:** enable “Confirm email”.
3. Optional custom SMTP for reliable delivery.

### How our emails look

All of them share one design in `packages/shared/src/email/templates.ts`. The coach app sends invitations, and tells admins about new coaches, itself. The admin app tells coaches they're approved. Supabase sends **Confirm sign up** and **Reset password**, so after changing the design:

1. Run `npm run emails`, which writes `supabase/templates/*.html`. A unit test fails if they're out of date.
2. In Supabase, open **Authentication → Emails** and paste each file into its template: `confirmation.html` into **Confirm sign up**, `recovery.html` into **Reset password**. The subjects are in `supabase/config.toml`.

The logo is `apps/landing/public/email/logo.png`, served from coachculture.in. Sent emails keep pointing at it, so don't move it.

## Email confirmation policy

| Environment | Default | Behavior |
|-------------|---------|----------|
| Development | Confirmation **not** required | Coach signup may auto-confirm for inbox-free testing |
| Production | Confirmation **required** | Unconfirmed users cannot sign in; clear error shown |
| Override | `AUTH_REQUIRE_EMAIL_CONFIRMATION=true\|false` | Forces either mode |

**Client invitations:** new users created via a verified hashed invite are email-confirmed (only that inbox received the link). Existing unconfirmed users must confirm before accept/login when the policy requires it.

Public coach self-registration never silently bypasses confirmation in production.

## Google sign-in

Both apps have **Continue with Google** next to email and password. Someone whose Google email matches their account gets into that same account; Supabase links the two.

Supabase makes an account for anybody who picks a Google account, so `/auth/callback` decides who stays (`apps/*/src/lib/google-sign-in.ts`):

- **Coach app.** A new account becomes a coach only from the sign-up page, and then waits for approval like any other. From the sign-in page it is refused.
- **Client app.** Signing in needs an active coach. From an invitation, the Google email has to be the one the coach invited.
- **Anyone else** is signed out. If the account is under an hour old and was never used (`isUnusedAccount`), it is deleted, so strangers' details aren't kept. Admins' and existing accounts are never deleted this way.

What they were doing (signing in, signing up, or which invitation) is in an httpOnly cookie for ten minutes, not in the address, which would put invitation tokens in logs. The admin app has no Google option.

**Setup, before deploying the apps** (the button fails until this is done):

1. In Google Cloud, set up the consent screen (external, published) with `https://coachculture.in` as the home page and `https://coachculture.in/privacy` as the privacy policy. Only the basic email and profile details are needed.
2. Create an OAuth client of type **Web application**. Its only redirect URI is `https://<project-ref>.supabase.co/auth/v1/callback`.
3. In Supabase, under Authentication → Sign In / Providers → Google, enter the client ID and secret and turn it on. Leave "Allow new users to sign up" on.

The browser tests use a stand-in for Google (`tests/e2e/fake-google.ts`).

## Coach approval

Every new coach gets a `coach_access` row with status `pending`. Until an admin approves them, and while they are suspended, the database treats them as no coach at all (`is_coach()` is false), and the coach app shows `/approval`. Their clients keep their plans and history.

**Coaches get an email** when an admin approves them, but not when a suspended coach is reactivated (`tellCoachTheyAreApproved` in the admin app). Approving works even if the email fails: the admin is told to let the coach know. Nothing is sent to an address that isn't confirmed.

**Admins get an email** when a coach is waiting. It goes to everyone in `platform_admins` the first time the coach reaches `/approval`, which takes a confirmed email or a Google account (`tellAdminsAboutCoach` in the coach app). `coach_access.admins_emailed_at` makes sure it's sent once; if no email could be sent it's cleared, and the coach's next visit tries again. Apply `20270108120000_coach_request_emails.sql` before deploying this.

**New coaches are asked how they heard about us** on the same page, once, and can skip it. `save_heard_from` stores it in `coach_access`; admins see it per coach and as totals on the overview. Keep the choices in `packages/shared/src/heard-from.ts` and the migration in step. Apply `20270112120000_heard_from.sql` before deploying the coach and admin apps.

Apply `20261229120000_admin_and_coach_approval.sql` **before** deploying the apps: they read `coach_access` on every request. Coaches who exist at that point are approved by the migration.

## Admin portal

Signing in takes a password and a code from an authenticator app. The database checks both (`is_admin()` needs `aal2`), so a password alone opens nothing, in the app or through the API. The app works through `admin_*` database functions with the admin's own session; its service-role key is only for limiting sign-in attempts, removing a deleted account's pictures and emailing a coach who was just approved. Each change and its `admin_actions` log entry are saved together, and the log can't be edited.

**What admins see.** Names, emails, who coaches whom, and when someone joined or last used the app. Never notes, goals, logs or measurements.

**Moving a client.** The client keeps their goal, history and progress, and the new coach can see their progress. Their current plans are cancelled, and the old coach's private notes are deleted. A coach can only read a client's history while the client is theirs, active or not.

**Password help.** Admins send a reset link and never see or choose a password. The link carries its own session in the part after `#`, because the usual kind only opens in the browser that asked for it. `/auth/update-password` turns it into a session, replaces whoever was signed in there, and shows whose account it is. The admin app needs `NEXT_PUBLIC_COACH_APP_URL` and `NEXT_PUBLIC_CLIENT_APP_URL` for this.

Apply `20261230120000_admin_clients_and_invitations.sql` **before** deploying the admin app.

**Add an admin.** There is no sign-up page. The person needs an account with a confirmed email; then run this in the Supabase SQL editor:

```sql
INSERT INTO public.platform_admins (user_id)
SELECT id FROM auth.users WHERE email = 'person@example.com';
```

They should sign in and link their authenticator app straight away: until they do, the password is enough to link one.

**Remove an admin.** `DELETE FROM public.platform_admins WHERE user_id = '…'`.

**Lost phone.** Delete the person's row in `auth.mfa_factors`. Their next sign-in sets up a new app.

**Password changes.** Once an authenticator app is linked, Supabase won't change that account's password without a code, so the reset link in the coach app stops working for admins.

## Coach portfolios

A published portfolio is public at `<landing site>/<username>`. The tables have no direct access: coaches save through `save_coach_portfolio`, and visitors get only what `get_public_portfolio` returns, which is nothing if the page is unpublished, hidden by an admin, or its coach isn't approved.

- The landing site has no database access. It reads `GET /api/portfolio/<username>` on the coach app, which is public on purpose.
- Admins choose up to 6 coaches for the landing home page (`admin_set_portfolio_featured`), after asking the coach: the terms promise that. `get_featured_portfolios`, read through `GET /api/portfolio`, returns only what the cards show, and leaves out any page that isn't public at that moment. Apply `20270111120000_featured_coaches.sql` before deploying the apps.
- Once a page has been public, its old usernames keep leading to it. A coach can have 5. Reserved names are listed in both the migration and `packages/shared/src/portfolio.ts`; add new top-level pages to both.
- Photos are in the public `portfolio` storage bucket. Browsers shrink them first, which also removes their location, and only the coach app's server can upload.
- `NEXT_PUBLIC_LANDING_APP_URL` for the coach and admin apps is in their `.env.production`. Change it with the domain.

Apply `20261231120000_coach_portfolios.sql` **before** deploying the coach, landing and admin apps.

## Progress photos

Clients add dated front, side and back photos under Progress, one per angle and day. The client and their coach can see them, by the same rule as weight entries (`coach_can_view_client_history`): a new coach gains access after a move and the old one loses it. Admins can't see them.

- Files are in the private `progress-photos` bucket, which has no storage policies. `GET /api/progress-photos/<id>` in the client and coach apps checks the `progress_photos` row with the reader's own session, then fetches the file with the service role. There are no public or signed links to leak.
- Only the client app's server writes. Clients can delete a day's photos, which removes the files too. Browsers shrink photos first, which also removes their location.
- Deleting an account from the admin app removes the files too. See [Deleting an account](#deleting-an-account).

Apply `20270101120000_progress_photos.sql` **before** deploying the client and coach apps.

## Messages

Each client has one chat with their coach, in `messages` (`20270105120000_messages.sql`). Apply it **before** deploying the client and coach apps.

- People write only through `send_message`, which works out who is writing and to whom from who is signed in. Up to 30 a minute each. Nobody can edit or delete a message in the app.
- A client can read all their own messages. A coach can read a chat while the client is on their roster, and write while the client is active.
- After a move, the old coach can't open the chat and the new coach never sees it. It is deleted with either person's account.
- The apps ask for new messages: every 4 seconds in an open chat, 15 once it has been quiet for two minutes, and every minute for the badge. Nothing is asked while the page is hidden.

## Notifications

Each new message notifies the other person's devices, if they turned it on there (`push_devices`, `20270106120000_notifications.sql`). Apply it **before** deploying the client and coach apps.

- The browser gives us an address at Google, Apple, Mozilla or Microsoft and a key. The database takes no other address, because our server sends to it. Nobody can read the table from an app.
- `send_message` stores the message, then the server asks `claim_message_alert` who to tell. It answers once per message, so sending the same one again can't notify twice, and never for a message already read.
- A notification has the sender's name and the page to open, never the message. It is encrypted for that one device.
- A device belongs to a sign-in session. Signing out or deleting the account stops its notifications. Signing in again on a device that allowed them turns them back on. Up to ten devices each.
- Signed with a key pair: `NEXT_PUBLIC_PUSH_PUBLIC_KEY` is in `.env.production` of both apps, and `PUSH_PRIVATE_KEY` is a secret in both Vercel projects. **Changing the pair turns notifications off for everyone** until they turn them on again.

## Weekly check-ins

`check_ins` (`20270107120000_check_ins.sql`) has one row per client and week. Apply it **before** deploying the client and coach apps.

- A check-in is for a week ending on a Sunday and is open from that Friday to the Thursday after, by the clock in India. `check_in_week()` is the only place that decides this. A client is first asked about a week if they joined by its Thursday.
- People write only through `save_check_in`, for the open week. A weight goes into `progress_entries`, so it is on the Progress page too.
- Like progress, check-ins follow a client to a new coach. The old one can't open them.
- **Reminder:** Vercel calls `/api/reminders` in the client app once a day (`apps/client/vercel.json`), some time from 10:00 to 11:00 in India. `claim_check_in_reminders` answers only from Sunday 9:00 to Monday 21:00 and once per client a week, so a missed Sunday is made up on Monday, and calling the address by hand does nothing extra. That is why it needs no secret.

## Deleting an account

The privacy policy (`apps/landing/src/app/privacy/page.tsx`) promises this within 30 days of a request. Check that the request came from the account's own email address, then use **Delete** under Clients or Coaches in the admin app. It asks for the account's email and a reason, and can't be undone.

**A client.** Their sign-in, logs, measurements, photos, plan assignments, coach link (with the coach's private notes) and every invitation to their address go.

**A coach.** All their clients, inactive ones too, have to be moved to another coach first: a client without a coach can't open the app. Then their sign-in, public page, pictures, videos, plans, and own exercises and foods go. What a past client logged stays, so the plan versions, exercises and foods those logs need stay too. They keep the coach's id, which leads to nobody, and only the clients who used them can read them. Text the coach wrote in them, such as a plan's name, isn't changed. They go when the last client who needs them is deleted.

**An admin.** Refused, for yourself as well. Remove them as an admin first (see [Admin portal](#admin-portal)).

- `admin_delete_account` deletes the account and writes the log entry together. The log keeps ids and reasons, not names, so leave names out of the reason.
- The cleaning up is a trigger on `profiles` (`clean_up_account`), so deleting a user in the Supabase dashboard does the same, except for pictures: delete the folder named after their id in the `progress-photos` and `portfolio` buckets.
- Portfolio pictures were public, so copies can stay in browsers and Supabase's CDN for a while after the files are gone.
- Database backups and Supabase's own auth logs keep their copies until they expire.
- `workout_plans.coach_id`, `exercises.owner_coach_id` and the similar columns have no foreign key, because of the plan versions that stay. A new table that points at a coach or client needs `ON DELETE CASCADE`, or a line in `clean_up_account`.

Apply `20270103120000_delete_accounts.sql` **before** deploying the admin app.

## Exercise videos

`exercise_videos` holds one YouTube video per coach and exercise, so each coach can have their own for a shared exercise. A coach reads and changes only their own; their clients can read them. Only the video's id is stored, never an address.

Videos aren't part of a plan version: adding one shows it in plans that are already assigned. The player loads from `youtube-nocookie.com`, and only after someone opens a demo.

Apply `20270102120000_exercise_videos.sql` **before** deploying the client and coach apps.

## Demo / mock portal isolation

| Route | Development (`NODE_ENV !== production`) | Production |
|-------|----------------------------------------|------------|
| `/demo` | Allowed (localStorage mock picker) | Redirects to `/login` |
| `/c1`, `/c2`, … mock IDs | Allowed without auth | Redirects to `/login` |
| Authenticated client | Always forced to `/{auth.uid}` — never mock IDs | Same |

Demo mode cannot satisfy RLS or create coach–client ownership. It only serves prototype localStorage UI.

## Migration: `client_invitations`

File: `supabase/migrations/20261110140000_client_invitations.sql`

**Status (CoachConnect `tnbwxcguzhibqtegkiqa`):** applied. Do not recreate or push again.

## Migration: `auth_rate_limits`

**Status (CoachConnect `tnbwxcguzhibqtegkiqa`):** applied 2026-12-02.

File: `supabase/migrations/20261110150000_auth_rate_limits.sql`

Durable counters for multi-instance rate limiting (login, signup, reset, invite create/accept). Service-role only; no anon/authenticated grants.

**Not auto-pushed.** After review:

```bash
npx supabase db push --remote --dry-run
# After explicit confirmation:
npx supabase db push --remote --yes
npm run supabase:types
```

Until applied: development allows requests with a warning; production fails closed on auth actions that need the table.

## Coach sign-up

Open to anyone at `/signup` on the coach app (`signUpCoach` in `apps/coach/src/lib/auth-actions.ts`). In production a new coach has to confirm their email before signing in, and sign-ups are limited (see Rate limits). `checkForBot` stops simple bots: they fill in a hidden field, or send the form at once or without running the page. What it stops is logged as `[sign-up] stopped`. Admins see a new coach under **Waiting** once they've signed in, and under **Not finished** until then. Clients can't use it: they join through an invitation.

The plan is to replace this with Google login or another safer check before a public launch.

## Client invitation flow

1. Authenticated coach: **Clients → Invite Client**.
2. Server verifies coach session; `coach_id` from session only.
3. Insert `client_invitations` (hashed token, 7-day expiry).
4. Email `{CLIENT_APP}/invite/{token}` to the client through Resend (`sendInvitation` in the coach app). The coach never sees the link: whoever opens it can set that address's password, so having it has to prove the address is theirs. If the email isn't accepted, the invitation is removed.
5. Client accepts; server verifies hash; creates/links user; inserts `coach_clients`; marks accepted.
6. **Resend** makes a new link and stops the last one working.
7. Replay / expiry rejected; one client → one coach (`UNIQUE client_id`).

## Routes

### Coach

- `/login`, `/signup`, `/forgot-password`
- `/auth/callback`, `/auth/update-password`
- `(app)/*` requires coach role

### Client

- `/login`, `/forgot-password`
- `/invite/[token]`
- `/auth/callback`, `/auth/update-password`
- `/[clientId]` requires matching client + active coach (or demo mock ID in development only)
- `/demo` — development only

## What the database allows directly

Anyone signed in can call the database without going through the apps, so these rules live there (`20270104120000_tighten_access.sql`):

- Coaches can't link clients or make invitations. Server code does both. They can edit a linked client's goal, start date and status, and cancel a pending invitation.
- An account without an active coach can't store progress, workouts or meals.
- Visitors who aren't signed in can't use any table, and only two functions: `get_public_portfolio` and `get_featured_portfolios`. New tables and functions start closed to them, so grant access on purpose if a public page needs it.

## Rate limits

| Bucket | Default | Overall |
|--------|---------|---------|
| `login` | 20 / 15 min | 60 / hour per email |
| `coach_signup` | 5 / hour | 10 / hour per IP, 40 / hour for everyone |
| `password_reset` | 5 / hour | 10 / hour per email |
| `invite_create` (and resend) | 5 / hour | 50 / day per coach |
| `invite_accept` | 20 / hour | |
| `admin_login` | 10 / 15 min | 30 / hour per email |
| `admin_code` | 10 / 15 min per account | |

The default counts each pair (email + IP, or coach + email). The overall limit counts the email or coach alone, so spreading attempts over many networks doesn't get around it.

Subjects are hashed (email + IP or user id). No secrets logged.

Also rely on Supabase Auth’s built-in abuse protections.

## Testing checklist

1. Coach signup → coach role → dashboard (or verify-email message in production mode)
2. Coach sign-in before confirming the email → rejected in production mode
3. Email verification / callback
4. Coach login success; client account rejected on coach portal
5. Invite create → accept → client dashboard
6. Reuse invite → rejected
7. Expired invite → rejected
8. Second coach inviting linked email → rejected
9. Client login; coach rejected on client portal
10. Unauthenticated `/` or `/clients` → login
11. Password reset → update → login with new password
12. Logout → direct URL → login
13. Cross-portal wrong role → rejected
14. Production build: `/demo` and `/c1` → login

## Remaining security concerns

- Apply `auth_rate_limits` before production traffic.
- Coach sign-up is open to anyone who can confirm an email address.
- Invite URLs are bearer tokens — HTTPS only in production.
- Configure Auth redirect allowlist for every deployed origin.
- End-to-end email delivery must be verified with a real inbox before claiming production readiness.
