# CoachCulture roadmap

_Last updated: 2026-12-28_

## Where we are

**Phase 0 — Deploy & auth: done.** All three apps are live on Vercel, sign-in runs on Supabase, and coach signup and client invites work end to end in production.

| App | Live URL |
|---|---|
| Landing | https://coachculture.in (`www` redirects here) |
| Coach | https://coach.coachculture.in |
| Client | https://app.coachculture.in |

The original `*.vercel.app` addresses keep working. DNS is managed at GoDaddy.

**Phase 1 — Coach app on real data: done.** Clients, the exercise and food libraries, workout and diet plans (with revisions and assignments) and the dashboard all read and write Supabase. Migrations through `20261203150000` are applied in production.

**Phase 2 — Client portal on real data: built.** Clients log workouts, meals and progress, and coaches see all of it on each client's page. Next is Phase 3.

## Phase 1 — Coach app on real data (done)

| # | Milestone | What "done" means |
|---|---|---|
| 1.1 | Data layer | Typed server-side queries and server actions in `@formfit/shared`, built on `database.generated.ts`. Errors surface in the UI, not the console. Done in #9. |
| 1.2 | Clients | The list comes from `coach_clients` + `profiles`, and pending invitations appear alongside. Status toggle and the detail sheet persist. New columns (`fitness_goal`, `start_date`, `notes`) go on `coach_clients`. Adding a client happens only through an invite. Done in #9. |
| 1.3 | Libraries | The exercise and food pickers read the global library seeded in `20261202120000`, plus the coach's own items. Done in #10. |
| 1.4 | Workout plans | Create, edit and delete plans with days and exercises. Saving writes a revision, and assigning pins each client to a revision (`workout_assignments`). Done in #11. |
| 1.5 | Diet plans | Same as workouts, using the `diet_*` tables. Done in #12. |
| 1.6 | Dashboard | KPI cards, "needs attention", recent activity and the chart are computed from real rows, with honest empty states for a new coach. Done in #13. |
| 1.7 | Custom library | Coaches add their own exercises (with any category) and foods (macros and micronutrients) from the pickers. Items belong to the coach: only they and their clients see them, and the shared library stays read-only. Done in #23. |

## Phase 2 — Client portal on real data

| # | Milestone | What "done" means |
|---|---|---|
| 2.1 | My plan | The client sees the workout and diet revisions they're assigned to. Done in #14. |
| 2.2 | Workout logging | Starting or finishing a session writes `workout_sessions` and `exercise_set_logs`. Sets save as the client goes; an unfinished workout can be continued or discarded, and survives the coach editing the plan. Done in #17. |
| 2.3 | Meal logging | `meal_logs` and `meal_log_items` against the assigned diet, one log per meal per day in the client's own time zone. Done in #19. |
| 2.4 | Progress | Weight and measurements go in `progress_entries`, with a chart. Entries made earlier on a device can be moved into the account. Done in #20. |
| 2.5 | Coach sees it | Each client has a page with their logged sets, meals against the calorie target, and weight chart. Weight entries also show in the dashboard's activity. Built. |
| 2.6 | Progress photos | Clients add dated front, side and back photos. They and their coach compare any two days side by side, with the weight at each. See [AUTH.md](AUTH.md#progress-photos). |
| 2.7 | Exercise demos | Coaches add a YouTube video to any exercise, shared or their own. Clients watch it from their plan or mid-workout, with the written steps. Uploaded videos can follow on a paid storage plan. See [AUTH.md](AUTH.md#exercise-videos). |
| 2.8 | Messages | A private chat between each client and their coach, with unread badges. The apps check for new messages every few seconds while a chat is open. Not yet: pictures. See [AUTH.md](AUTH.md#messages). |
| 2.9 | App and notifications | Both apps can be installed on a phone or computer, and notify people of each new message on the devices where they turn it on. An iPhone needs the app on its home screen first. Needs a connection: nothing is kept for offline use. See [AUTH.md](AUTH.md#notifications). |
| 2.10 | Weekly check-ins | Once a week a client rates training, food, sleep and energy, with an optional weight and note. The coach sees who has answered and who hasn't, and replies in the chat. Clients with notifications on get one reminder. See [AUTH.md](AUTH.md#weekly-check-ins). |

## Phase 3 — Launch hardening

- **Email:** custom SMTP is set up: Supabase sends through Resend as no-reply@coachculture.in. Still to do: rewrite the default email templates (the first reset email landed in spam) and limit the Resend key to sending. Invites aren't emailed; coaches share the link.
- **Admin portal, part 1:** built. New coaches wait for an admin to approve them, admins can suspend and reactivate coaches, and every action is logged. See [AUTH.md](AUTH.md#admin-portal). Live at admin.coachculture.in.
- **Admin portal, part 2:** built. An overview, clients (including moving one to another coach), invitations, and sending password resets.
- **Deleting accounts:** built. Admins delete a client's or coach's account and pictures. See [AUTH.md](AUTH.md#deleting-an-account).
- **Google sign-in:** built, for coaches and clients. See [AUTH.md](AUTH.md#google-sign-in). Phone sign-in is for later: it needs a paid SMS service and sender registration in India, and accounts and invitations are built around an email address.
- **Coach portfolios:** built. Coaches fill in a Portfolio section and publish a page at `<site>/<username>`; admins can hide one, or show it on the landing home page once the coach agrees. Later: testimonials and before-and-after photos with the client's consent, themes, visit counts. See [AUTH.md](AUTH.md#coach-portfolios).
- **Security:** run a review of the row-level security policies, including the Supabase security advisor.
- **Sample data:** remove the mock data from production bundles. The demo portal stays development-only.
- **Tests:** workout, meal and progress logging are covered by unit, database and Playwright tests. Still to do: signup → invite → accept, and the coach's plan builders.
- **CI:** GitHub Actions builds both apps and runs every test on each PR. Still to do: add lint, once the demo portal's `set-state-in-effect` error is fixed.
- **Error tracking:** both apps report failures to Sentry once `NEXT_PUBLIC_SENTRY_DSN` is set in Vercel; without it nothing is sent. The code is in `packages/shared/src/monitoring`. A report holds only the error, where it happened and the release: no names, emails, health data, cookies, IP addresses or locations, and `tests/e2e/error-reports.spec.ts` checks that. In a server action that catches an error to show a friendly message, call `reportError`, or no one will hear about it. Still to do: source maps, so browser errors point at our own code.
- **Analytics:** Vercel analytics.
- **Domains:** done. All four apps run on coachculture.in. When an origin changes, update the Supabase site URL and redirect list, the `NEXT_PUBLIC_*_APP_URL` variables in the Vercel coach, client and admin projects, the `.env.production` files, and the sending domain in Resend and Supabase.
- **Legal:** the privacy policy is at `/privacy` and the terms are at `/terms` on the landing site; who runs CoachCulture and the contact address are in `apps/landing/src/lib/legal.ts`. Update the privacy policy whenever the apps store something new or use another service, and the terms before charging anyone. Still to do: a legal review, and a named grievance officer.

## Phase 4 — After launch

Payments (Stripe), reminders and notifications, an installable mobile app (PWA), and multi-coach studios.

## Decisions

| Date | Decision |
|---|---|
| 2026-12-02 | **Clients are invite-only.** The manual "Add client" form goes away; every client has a login. |
| 2026-12-02 | **Plan edits move everyone.** Saving an assigned plan creates a new revision and moves all its active assignments to it. Old revisions stay for history and past logs. |
| 2026-12-03 | **One active plan per client.** A client follows one workout plan and one diet plan at a time; assigning a new one replaces the old. Published plans are archived, not deleted, so client history keeps working. |
| 2026-12-14 | **No fake data on the dashboard.** "Today's schedule" became "Needs attention" because the app has no scheduling; cards show honest empty states until clients log activity. |
| 2026-12-22 | **No logging until it's stored.** Signed-in clients get read-only plans until 2.2 and 2.3 write to Supabase, so no workout or meal log is kept only in one browser. |
| 2026-12-28 | **Logs stay on the plan version they were made for.** After a coach edits a plan, an unfinished workout can still be finished and meals already eaten that day still count. |
| 2026-12-28 | **Coaches need approval.** Anyone can sign up, but an admin approves each coach. Admins see counts and dates, never private notes, logs or measurements, and there is no "log in as". |
| 2026-12-29 | **A client's history follows them.** After a move, the new coach sees the client's progress and the old coach no longer can. The old coach's plans stop and their private notes are deleted. |
| 2026-12-29 | **Move clients before deleting their coach.** A coach's account can't be deleted while they have clients. Past clients keep what they logged, without the coach's name. |
| 2026-12-30 | **Portfolios are public only when a coach publishes.** Contact goes to WhatsApp and Instagram, not a form. No client photos or testimonials until clients can agree to them in the app. |
| 2026-12-29 | **Progress photos stay private.** Only the client and their current coach can open them, every request is checked, and they never appear on a portfolio. |
| 2026-12-30 | **Invitations go only to the client's inbox.** Coaches can resend or cancel one but never see the link, because whoever has it can set the password for that email. |
| 2026-12-29 | **YouTube links first, uploads later.** Links are free and need no storage. Uploads wait for a paid storage plan. |
| 2026-12-30 | **A chat stays between the two people in it.** After a move the old coach can't open it and the new coach never sees it. It is kept, not deleted, so a client who reports a coach still has it. Admins have no page that shows messages. |
| 2026-12-30 | **Notifications say who, not what.** Every message sends one, but its words stay in the app: a chat can be about someone's health, and notifications show on locked phones. |
| 2026-12-02 | **One PR per milestone**, each reviewed on its Vercel preview before the next starts. |

## Working agreement

- One branch and one PR per milestone, each deployable on its own. `main` always stays live.
- Each PR passes `npm run lint` and `npm run build` and gets checked on a Vercel preview before merge.
- Tests: `npm run test:unit` needs nothing else. With Docker running and `npm run supabase:start` done, `npm run supabase:test` checks the database rules and `npm run test:e2e` drives both apps in Chrome. The browser tests refuse to run against anything but a local Supabase.
- Schema changes go in as new migrations in `supabase/migrations/`, never edits to applied ones, followed by regenerating `database.generated.ts`.
