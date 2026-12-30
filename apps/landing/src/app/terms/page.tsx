import type { Metadata } from "next"
import Link from "next/link"

import { ContactEmail, LegalPage, List, Section } from "@/components/legal-page"
import { LEGAL } from "@/lib/legal"

export const metadata: Metadata = {
  title: "Terms of service",
  description: "What coaches and clients can expect from CoachCulture, and what we ask of them.",
  alternates: { canonical: "/terms" },
}

const summary = [
  "CoachCulture is a tool for coaches and their clients. It doesn't give medical advice.",
  "Coaches are responsible for their coaching. Clients should check with a doctor when unsure.",
  "It's free for now. We'll tell you before that changes, and never charge you without asking.",
]

function PrivacyLink() {
  return (
    <Link href="/privacy" className="font-medium text-primary underline underline-offset-4">
      privacy policy
    </Link>
  )
}

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service" updated={LEGAL.termsUpdated} summary={summary}>
      <Section id="agreement" title="About these terms">
        <p>
          These terms are an agreement between you and {LEGAL.operator} (&ldquo;we&rdquo;), run from
          India. They cover coachculture.in and the coach and client apps on it. By creating an
          account or using CoachCulture, you agree to them. If you don&apos;t agree, please
          don&apos;t use it.
        </p>
        <p>
          Our <PrivacyLink /> explains what we store and who can see it.
        </p>
      </Section>

      <Section id="service" title="What CoachCulture does">
        <p>
          Coaches use CoachCulture to build workout and diet plans, share them with clients and
          follow their progress. Clients use it to see their plans and log what they do. Coaches can
          also publish a portfolio page.
        </p>
        <p>
          We provide the tool, not the coaching. Coaches are independent. They aren&apos;t our
          employees or agents, and any coaching agreement is between the coach and the client.
        </p>
      </Section>

      <Section id="health" title="Your health comes first">
        <List>
          <li>
            <strong className="font-semibold">CoachCulture isn&apos;t medical advice.</strong> Plans,
            calorie and protein figures and progress charts are general fitness information. They
            don&apos;t diagnose or treat anything.
          </li>
          <li>
            Talk to a doctor before starting a plan if you are pregnant, injured, taking medicine, or
            have a health condition or an eating disorder.
          </li>
          <li>Tell your coach about injuries, conditions and food allergies before you start.</li>
          <li>
            Stop and get medical help if you feel pain, dizziness or shortness of breath that
            isn&apos;t normal for you. Don&apos;t use CoachCulture in an emergency.
          </li>
          <li>Food figures are estimates. Check labels yourself if you have an allergy.</li>
        </List>
      </Section>

      <Section id="account" title="Your account">
        <List>
          <li>You must be 18 or over.</li>
          <li>Give your real name and an email address you can use, and keep them up to date.</li>
          <li>Your account is for you alone. Keep your password private and don&apos;t share it.</li>
          <li>Clients join through an invitation from their coach.</li>
          <li>
            Email us straight away if you think someone else has used your account.
          </li>
        </List>
      </Section>

      <Section id="coaches" title="If you are a coach">
        <p>
          We review each new coach account and may turn one down. That review{" "}
          <strong className="font-semibold">
            isn&apos;t a check of your qualifications or a recommendation
          </strong>
          , so please don&apos;t present it as one. You agree to:
        </p>
        <List>
          <li>Coach only within your training, and hold any licence or insurance you need.</li>
          <li>Make plans that suit each client, and send them to a doctor when they need one.</li>
          <li>Invite only people who have agreed to hear from you.</li>
          <li>
            Use clients&apos; information only to coach them, keep it private, and follow data
            protection law, including for anything you copy out of CoachCulture.
          </li>
          <li>
            Keep your portfolio true: your qualifications, prices, results and reviews. Get a
            client&apos;s written permission before you publish their name, words or photos.
          </li>
          <li>
            Settle prices, payments, refunds and taxes with your clients yourself. CoachCulture
            doesn&apos;t handle those payments.
          </li>
        </List>
      </Section>

      <Section id="clients" title="If you are a client">
        <List>
          <li>
            Choose your coach with care. We don&apos;t check coaches&apos; qualifications, so ask
            about them.
          </li>
          <li>
            Your coach can see your plans, logs, check-ins, measurements, photos and messages. Add only what you are happy
            for them to see.
          </li>
          <li>Follow a plan only as far as it feels safe for you.</li>
          <li>
            Take questions about coaching, prices or refunds to your coach. If a coach behaves badly
            on CoachCulture, tell us.
          </li>
        </List>
      </Section>

      <Section id="rules" title="What isn't allowed">
        <p>Don&apos;t use CoachCulture to add, share or do anything that:</p>
        <List>
          <li>breaks the law, or helps someone else break it</li>
          <li>
            harasses, threatens, defames or discriminates against anyone, or invades their privacy
          </li>
          <li>is sexual, or harms or exploits children</li>
          <li>
            is false or misleading, pretends to be someone else, or passes off edited or AI-made
            pictures as real results
          </li>
          <li>belongs to someone else, such as their photos, videos or plans, without permission</li>
          <li>promotes illegal steroids or other drugs, or dangerous ways to lose weight</li>
          <li>
            spreads viruses, tries to get into other people&apos;s accounts, overloads the service, or
            copies information from it in bulk
          </li>
        </List>
        <p>We may remove anything that breaks these rules.</p>
      </Section>

      <Section id="content" title="What you add stays yours">
        <p>
          You keep the rights to your plans, photos, notes and everything else you add. You allow us
          to store, resize and show it only as needed to run CoachCulture, such as showing a plan to
          your client or a portfolio to its visitors. We don&apos;t use it in our own advertising
          unless you say yes.
        </p>
        <p>
          The CoachCulture name, logo, design and software are ours. You may use them as part of the
          service, but not copy or resell them.
        </p>
      </Section>

      <Section id="price" title="Price">
        <p>
          CoachCulture is free for now. We may charge for some or all of it later. If we do,
          we&apos;ll email you at least 30 days before, and you won&apos;t pay anything unless you
          choose a paid plan. If you don&apos;t, you can ask for a copy of your information and close
          your account.
        </p>
      </Section>

      <Section id="ending" title="Closing or pausing an account">
        <List>
          <li>
            <strong className="font-semibold">You</strong> can stop at any time. Email us from the
            address on your account and we&apos;ll delete it, as our <PrivacyLink /> explains.
          </li>
          <li>
            <strong className="font-semibold">We</strong> may pause or close an account that breaks
            these terms, puts someone at risk, or must be closed by law. We&apos;ll tell you why, and
            warn you first when we safely can. You can ask us to look again.
          </li>
          <li>
            If a coach&apos;s account is paused, their clients keep their plans and history.
          </li>
          <li>
            If we ever shut CoachCulture down, we&apos;ll give you at least 30 days&apos; notice so
            you can ask for a copy of your information.
          </li>
        </List>
      </Section>

      <Section id="promise" title="What we can and can't promise">
        <p>
          We work to keep CoachCulture running, accurate and safe, but it is provided as it is. It
          may change, have mistakes or be unavailable at times. Keep your own copy of anything you
          can&apos;t afford to lose. YouTube, WhatsApp, Instagram and Google have their own terms, and
          we don&apos;t control them.
        </p>
        <p>As far as the law allows, we aren&apos;t responsible for:</p>
        <List>
          <li>the advice, plans or behaviour of a coach, or the behaviour of a client</li>
          <li>injury or illness from following a plan</li>
          <li>agreements, payments or disputes between a coach and a client</li>
          <li>lost income or business because the service was unavailable</li>
        </List>
        <p>
          Nothing in these terms removes rights the law gives you, including as a consumer, or our
          responsibility for harm that the law says we can&apos;t exclude.
        </p>
      </Section>

      <Section id="complaints" title="Complaints and reporting content">
        <p>
          Email <ContactEmail /> to report content, a coach, a client or a problem with our service.
          Include a link or a screenshot, and say what is wrong. We&apos;ll confirm we have it within
          24 hours and resolve it within 7 days. We act faster on intimate images shared without
          consent and on orders from a court or the government.
        </p>
      </Section>

      <Section id="changes" title="Changes to these terms">
        <p>
          We&apos;ll update this page when something changes, along with the date at the top. If a
          change matters to you, we&apos;ll email you at least 14 days before it starts. If you keep
          using CoachCulture after that, you accept the new terms.
        </p>
      </Section>

      <Section id="law" title="The law that applies">
        <p>
          The laws of India apply to these terms, and Indian courts decide any dispute. Please write
          to us first, so we can try to put it right. If one part of these terms turns out not to be
          valid, the rest still applies.
        </p>
      </Section>

      <Section id="contact" title="Contact">
        <p>
          For any question about these terms, write to {LEGAL.operator} at <ContactEmail />.
        </p>
      </Section>
    </LegalPage>
  )
}
