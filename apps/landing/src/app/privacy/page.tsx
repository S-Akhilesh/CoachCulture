import type { Metadata } from "next"
import Link from "next/link"

import { BrandMark } from "@/components/brand-mark"
import { LEGAL } from "@/lib/legal"

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What CoachCulture stores, who can see it, and how to get it corrected or deleted.",
  alternates: { canonical: "/privacy" },
}

const summary = [
  "Your plans, logs, measurements and photos are for you and your coach.",
  "We don't sell your information, show ads or use tracking cookies.",
  "You can ask for a copy of your information, or ask us to delete it.",
]

const services = [
  ["Supabase", "Accounts, database and photos", "Singapore"],
  ["Vercel", "Runs the website and apps", "Singapore, the United States and other countries"],
  ["Resend", "Sends account emails, such as invitations and password resets", "Japan and the United States"],
  ["Sentry", "Error reports, without names, emails or health details", "United States"],
]

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="scroll-mt-6 text-xl font-semibold tracking-tight sm:text-2xl">
        {title}
      </h2>
      {children}
    </section>
  )
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc space-y-2 pl-5 marker:text-primary">{children}</ul>
}

function Email() {
  return (
    <a
      href={`mailto:${LEGAL.contactEmail}`}
      className="font-medium text-primary underline underline-offset-4"
    >
      {LEGAL.contactEmail}
    </a>
  )
}

export default function PrivacyPage() {
  return (
    <div className="min-h-svh bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-4 sm:px-6">
          <Link href="/" aria-label="CoachCulture home">
            <BrandMark />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Privacy policy</h1>
        <p className="mt-3 text-muted-foreground">Last updated {LEGAL.updated}</p>

        <div className="mt-8 rounded-2xl bg-primary/8 p-5 sm:p-6">
          <h2 className="font-semibold">In short</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 marker:text-primary">
            {summary.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>

        <div className="mt-12 space-y-12 leading-relaxed text-foreground/90">
          <Section id="who" title="Who we are">
            <p>
              CoachCulture is an app that fitness coaches use to plan training and meals for their
              clients. It is run from India, and &ldquo;we&rdquo; in this policy means {LEGAL.operator}.
              The policy covers coachculture.in and the coach, client and admin apps on it.
            </p>
            <p>
              Your coach is not our employee. They decide what to ask you for and how they use it in
              their coaching. This policy covers what CoachCulture does with it.
            </p>
          </Section>

          <Section id="collect" title="What we store">
            <h3 className="font-semibold">If you are a client</h3>
            <List>
              <li>Your name and email address. Your password is stored only in scrambled form.</li>
              <li>Your fitness goal, and the workout and diet plans your coach gives you.</li>
              <li>The workouts and meals you log, with any notes you add.</li>
              <li>Weight, waist, chest and hip measurements you enter, and your notes on them.</li>
              <li>
                Progress photos you choose to add. Your browser shrinks each photo before sending
                it, which also removes any location saved in it.
              </li>
              <li>
                Private notes your coach writes about you. The app doesn&apos;t show you these, but
                you can ask us about them.
              </li>
            </List>

            <h3 className="font-semibold">If you are a coach</h3>
            <List>
              <li>Your name and email address. Your password is stored only in scrambled form.</li>
              <li>
                Your client list, invitations, plans, notes, and the exercises, foods and video
                links you add.
              </li>
              <li>
                What you put in your portfolio, such as your photos, bio, city, qualifications,
                prices, WhatsApp number and Instagram name.{" "}
                <strong className="font-semibold">A published portfolio is public</strong>: anyone
                can see it, and search engines can list it.
              </li>
            </List>

            <h3 className="font-semibold">For everyone</h3>
            <List>
              <li>When you joined and when you last signed in.</li>
              <li>
                If you sign in with Google: your name, your email address and a link to your Google
                profile picture. We never see your Google password or anything else in your Google
                account.
              </li>
              <li>
                A scrambled record of sign-in attempts, made from your email and internet address,
                to stop people guessing passwords.
              </li>
              <li>
                Reports when something breaks. These say what failed and on which page, and leave
                out names, emails and health details.
              </li>
            </List>
            <p>
              If a coach invites you, we get your name and email address from them before you have an
              account. Everything about your health and body is optional. If you leave something out,
              the parts of the app that use it will have less to show.
            </p>
          </Section>

          <Section id="use" title="What we use it for">
            <List>
              <li>To run your account and show you and your coach your plans and progress.</li>
              <li>To send account emails, such as confirming your address or a new password.</li>
              <li>To review new coaches and keep accounts safe.</li>
              <li>To find and fix problems.</li>
            </List>
            <p>
              We rely on your consent, which you give when you create an account and when you add
              information. We don&apos;t sell your information, use it for ads, or use it to train
              AI.
            </p>
          </Section>

          <Section id="see" title="Who can see it">
            <List>
              <li>
                <strong className="font-semibold">Your coach</strong> can see your plans, logs,
                measurements and photos while you are their client. If you move to another coach on
                CoachCulture, the old coach can no longer see any of it. The new coach can see your
                measurements and photos, but the app doesn&apos;t show them the workouts and meals
                you logged before.
              </li>
              <li>
                <strong className="font-semibold">Other coaches and clients</strong> can&apos;t see
                any of it.
              </li>
              <li>
                <strong className="font-semibold">Us.</strong> Our admin pages show names, email
                addresses, who coaches whom and when people last signed in, but not logs,
                measurements, photos or notes. We could reach those in the database, and do so only
                to fix a problem, answer a request from you, or follow the law.
              </li>
              <li>
                <strong className="font-semibold">Authorities</strong>, if the law requires it.
              </li>
            </List>
            <p>These companies process information for us so that CoachCulture can work:</p>
            <dl className="divide-y divide-border rounded-2xl border border-border">
              {services.map(([name, purpose, place]) => (
                <div key={name} className="grid gap-1 px-5 py-4 sm:grid-cols-[8rem_1fr] sm:gap-4">
                  <dt className="font-semibold">{name}</dt>
                  <dd>
                    {purpose}
                    <span className="block text-sm text-muted-foreground">{place}</span>
                  </dd>
                </div>
              ))}
            </dl>
            <p>
              This means your information is stored outside India, mainly in Singapore.
            </p>
          </Section>

          <Section id="others" title="Google, YouTube, WhatsApp and Instagram">
            <p>
              If you choose to sign in with Google, Google knows that you use CoachCulture. You can
              use your email and a password instead.
            </p>
            <p>
              Exercise demos are YouTube videos. Nothing loads from YouTube until you open one, and
              we use its privacy-enhanced player. Once you do, YouTube receives details such as your
              internet address. Coach portfolios can link to WhatsApp and Instagram. Those services
              follow their own privacy policies.
            </p>
          </Section>

          <Section id="cookies" title="Cookies">
            <p>
              We only use cookies that keep you signed in. We don&apos;t use advertising or
              analytics cookies.
            </p>
          </Section>

          <Section id="keep" title="How long we keep it">
            <p>
              We keep your information while you have an account, including when your coaching ends,
              so your history is there if you come back. When you ask us to delete your account, we
              delete it, along with your logs, measurements and photos, within 30 days. We may keep
              something longer only if the law requires it. Our providers&apos; technical records are
              cleared on their own schedules.
            </p>
            <p>
              If you are a coach, we move your clients to another coach before deleting your account.
              Plans that past clients logged workouts or meals against stay in their history, without
              your name on them unless you wrote it in the plan.
            </p>
          </Section>

          <Section id="rights" title="Your choices and rights">
            <List>
              <li>See the information we hold about you, or get a copy.</li>
              <li>Correct or complete it.</li>
              <li>
                Delete a weight entry or progress photo yourself in the app, or ask us to delete your
                whole account.
              </li>
              <li>
                Withdraw your consent at any time. We&apos;ll stop using your information and delete
                it, which means closing your account.
              </li>
              <li>Name someone to act for you if you die or can&apos;t act for yourself.</li>
            </List>
            <p>
              Email <Email /> from the address on your account and we&apos;ll reply within 30 days.
              If you aren&apos;t happy with our answer, you can complain to the Data Protection Board
              of India.
            </p>
          </Section>

          <Section id="safe" title="How we protect it">
            <p>
              Connections to CoachCulture are encrypted. The database checks who is asking before it
              shows anything, and progress photos have no public links. Our admin pages need a code
              from an authenticator app as well as a password. No service can promise perfect
              security. If a breach affects your information, we&apos;ll tell you and the Data
              Protection Board of India.
            </p>
          </Section>

          <Section id="age" title="Age">
            <p>
              CoachCulture is for people aged 18 and over. If you think someone younger has an
              account, email us and we&apos;ll delete it.
            </p>
          </Section>

          <Section id="changes" title="Changes to this policy">
            <p>
              We&apos;ll update this page when something changes, along with the date at the top. If
              a change affects how we use your information in an important way, we&apos;ll email you
              first.
            </p>
          </Section>

          <Section id="contact" title="Contact">
            <p>
              For any question or complaint about your information, write to {LEGAL.operator} at{" "}
              <Email />.
            </p>
          </Section>
        </div>
      </main>

      <footer className="border-t border-border">
        <p className="mx-auto max-w-3xl px-4 py-6 text-sm text-muted-foreground sm:px-6">
          <Link href="/" className="underline underline-offset-4 hover:text-foreground">
            Back to CoachCulture
          </Link>
        </p>
      </footer>
    </div>
  )
}
