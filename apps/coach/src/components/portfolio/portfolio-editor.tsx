"use client"

import { useEffect, useState, useTransition } from "react"
import { Copy, ExternalLink, Eye } from "lucide-react"
import { toast } from "sonner"

import {
  PORTFOLIO_LIMITS as LIMITS,
  type PortfolioContent,
  SPECIALITY_IDEAS,
  TRAINING_LABELS,
  type Training,
  cleanWhatsapp,
  cleanInstagram,
  withPictureUrls,
} from "@formfit/shared/portfolio"
import { Badge } from "@formfit/ui/badge"
import { Button, buttonVariants } from "@formfit/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@formfit/ui/dialog"
import { PortfolioPage } from "@formfit/ui/portfolio-page"

import { Field, ItemList, Panel, TagField } from "@/components/portfolio/fields"
import { GalleryField, PhotoField } from "@/components/portfolio/photo-fields"
import { savePortfolio } from "@/lib/portfolio-actions"

type Form = Omit<PortfolioContent, "yearsExperience"> & { yearsExperience: string }

const EMPTY: Form = {
  username: "",
  name: "",
  headline: "",
  bio: "",
  city: "",
  training: "",
  yearsExperience: "",
  languages: [],
  specialities: [],
  whatsapp: "",
  instagram: "",
  certifications: [],
  services: [],
  faqs: [],
  photo: null,
  gallery: [],
}

function toForm(content: PortfolioContent): Form {
  return {
    ...EMPTY,
    ...Object.fromEntries(Object.keys(EMPTY).map((key) => [key, content[key as keyof Form]])),
    yearsExperience: content.yearsExperience === null ? "" : String(content.yearsExperience),
    whatsapp: content.whatsapp && `+${content.whatsapp}`,
  }
}

const NO_DRAFTS = { specialities: "", languages: "" }

/** Adds what's typed in the tag fields but not added yet. */
function withDrafts(form: Form, drafts: typeof NO_DRAFTS): Form {
  const join = (tags: string[], draft: string) => {
    const tag = draft.trim()
    const known = tags.some((other) => other.toLowerCase() === tag.toLowerCase())
    return tag && !known ? [...tags, tag] : tags
  }
  return {
    ...form,
    specialities: join(form.specialities, drafts.specialities),
    languages: join(form.languages, drafts.languages),
  }
}

const toContent = (form: Form): PortfolioContent => ({
  ...form,
  yearsExperience: form.yearsExperience.trim() === "" ? null : Number(form.yearsExperience),
})

export function PortfolioEditor({
  saved,
  suggestion,
  siteUrl,
  supabaseUrl,
}: {
  saved: (PortfolioContent & { isPublished: boolean; isHidden: boolean }) | null
  suggestion: { name: string; username: string }
  siteUrl: string
  supabaseUrl: string
}) {
  const [form, setForm] = useState<Form>(() =>
    saved ? toForm(saved) : { ...EMPTY, ...suggestion }
  )
  const [drafts, setDrafts] = useState(NO_DRAFTS)
  const [changed, setChanged] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [uploads, setUploads] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const published = saved?.isPublished ?? false
  const live = published && !saved?.isHidden
  const link = saved ? `${siteUrl}/${saved.username}` : null
  const siteName = siteUrl.replace(/^https?:\/\//, "")

  function set<K extends keyof Form>(key: K, value: Form[K] | ((now: Form[K]) => Form[K])) {
    setForm((now) => ({
      ...now,
      [key]: typeof value === "function" ? (value as (now: Form[K]) => Form[K])(now[key]) : value,
    }))
    setChanged(true)
  }

  function setDraft(key: keyof typeof NO_DRAFTS, value: string) {
    setDrafts((now) => ({ ...now, [key]: value }))
    if (value) setChanged(true)
  }

  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [changed])

  function save(publish: boolean) {
    const sent = withDrafts(form, drafts)
    setForm(sent)
    setDrafts(NO_DRAFTS)
    startTransition(async () => {
      setError(null)
      const result = await savePortfolio(toContent(sent), publish).catch(() => ({
        ok: false as const,
        error: "Couldn't save. Check your connection and try again.",
      }))
      if (!result.ok) return setError(result.error)
      setForm((now) => {
        // Keep anything typed while it was saving.
        if (now === sent) setChanged(false)
        return now
      })
      toast.success(
        publish === published
          ? "Portfolio saved"
          : publish
            ? "Your portfolio is live"
            : "Your portfolio is no longer public"
      )
    })
  }

  const busy = pending || uploads > 0
  const trackUpload = (started: boolean) => setUploads((count) => count + (started ? 1 : -1))

  const preview = withPictureUrls(
    {
      ...toContent(withDrafts(form, drafts)),
      name: form.name.trim() || "Your name",
      whatsapp: cleanWhatsapp(form.whatsapp),
      instagram: cleanInstagram(form.instagram),
      certifications: form.certifications.filter((item) => item.name.trim()),
      services: form.services.filter((item) => item.name.trim()),
      faqs: form.faqs.filter((item) => item.question.trim()),
    },
    supabaseUrl
  )

  return (
    <form
      className="mx-auto w-full max-w-3xl space-y-6"
      onSubmit={(event) => {
        event.preventDefault()
        save(published)
      }}
    >
      <Panel
        title={
          <span className="flex items-center gap-2">
            Your page
            {saved?.isHidden ? (
              <Badge variant="destructive">Hidden by CoachCulture</Badge>
            ) : (
              <Badge variant={live ? "default" : "secondary"}>{live ? "Live" : "Not public"}</Badge>
            )}
          </span>
        }
        description={
          saved?.isHidden
            ? "Visitors can't see your page right now. Contact CoachCulture support to have it reviewed."
            : live
              ? "Anyone with the link can see it."
              : "Fill in what you like, preview it, then publish when you're ready."
        }
      >
        <Field
          id="username"
          label="Your link"
          prefix={`${siteName}/`}
          value={form.username}
          onChange={(value) => set("username", value.toLowerCase().replace(/\s/g, ""))}
          maxLength={LIMITS.username}
          placeholder="yourname"
          autoCapitalize="none"
          spellCheck={false}
          hint={
            published
              ? "If you change it, your old link still brings people here."
              : "Letters, numbers, - and _."
          }
          required
        />
        {live && link ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                navigator.clipboard.writeText(link).then(
                  () => toast.success("Link copied"),
                  () => toast.error(`Couldn't copy. Your link is ${link}`)
                )
              }
            >
              <Copy /> Copy link
            </Button>
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline" })}
            >
              <ExternalLink /> Open page
            </a>
          </div>
        ) : null}
      </Panel>

      <Panel title="Introduction" description="The first thing people see.">
        <PhotoField
          path={form.photo}
          supabaseUrl={supabaseUrl}
          onChange={(path) => set("photo", path)}
          onUploading={trackUpload}
        />
        <Field
          id="name"
          label="Name"
          value={form.name}
          onChange={(value) => set("name", value)}
          maxLength={LIMITS.name}
          required
        />
        <Field
          id="headline"
          label="Headline"
          value={form.headline}
          onChange={(value) => set("headline", value)}
          maxLength={LIMITS.headline}
          placeholder="Strength coach for busy professionals"
          hint="One line on who you help. Needed to publish."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="city"
            label="City"
            value={form.city}
            onChange={(value) => set("city", value)}
            maxLength={LIMITS.city}
            placeholder="Bengaluru"
          />
          <Field
            id="years"
            label="Years of experience"
            value={form.yearsExperience}
            onChange={(value) => set("yearsExperience", value)}
            type="number"
            inputMode="numeric"
            min={0}
            max={LIMITS.years}
            step={1}
          />
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">How you train people</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries({ ...TRAINING_LABELS, "": "Don't show" }).map(([value, label]) => (
              <label
                key={value}
                className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-sm has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
              >
                <input
                  type="radio"
                  name="training"
                  className="sr-only"
                  checked={form.training === value}
                  onChange={() => set("training", value as Training)}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      </Panel>

      <Panel
        title="Contact"
        description="Shown to everyone who visits. Leave out anything you don't want public."
      >
        <Field
          id="whatsapp"
          label="WhatsApp number"
          type="tel"
          value={form.whatsapp}
          onChange={(value) => set("whatsapp", value)}
          maxLength={25}
          placeholder="+91 98765 43210"
          hint="Include the country code. Visitors get a button that opens a chat with you."
        />
        <Field
          id="instagram"
          label="Instagram"
          value={form.instagram}
          onChange={(value) => set("instagram", value)}
          maxLength={120}
          placeholder="coach.asha"
          autoCapitalize="none"
          spellCheck={false}
        />
      </Panel>

      <Panel title="About you" description="Your story, and what you're best at.">
        <Field
          id="bio"
          label="Bio"
          multiline
          value={form.bio}
          onChange={(value) => set("bio", value)}
          maxLength={LIMITS.bio}
          placeholder="How you got into coaching, who you work with and what training with you is like."
        />
        <TagField
          id="specialities"
          label="Specialities"
          noun="speciality"
          draft={drafts.specialities}
          onDraft={(value) => setDraft("specialities", value)}
          value={form.specialities}
          onChange={(value) => set("specialities", value)}
          max={LIMITS.specialities}
          ideas={SPECIALITY_IDEAS}
        />
        <TagField
          id="languages"
          label="Languages"
          noun="language"
          draft={drafts.languages}
          onDraft={(value) => setDraft("languages", value)}
          value={form.languages}
          onChange={(value) => set("languages", value)}
          max={LIMITS.languages}
          ideas={["English", "Hindi", "Kannada", "Tamil", "Telugu", "Malayalam", "Marathi", "Bengali"]}
        />
      </Panel>

      <ItemList
        title="Services"
        description="What people can sign up for. The price is optional."
        noun="service"
        items={form.services}
        onChange={(value) => set("services", value)}
        max={LIMITS.services}
        blank={{ name: "", description: "", price: "" }}
        fields={[
          { key: "name", label: "Service", placeholder: "3-month online coaching", maxLength: LIMITS.itemTitle },
          { key: "price", label: "Price", placeholder: "₹5,000 a month", maxLength: LIMITS.price },
          { key: "description", label: "What's included", multiline: true, maxLength: LIMITS.itemText },
        ]}
      />

      <ItemList
        title="Certifications"
        description="Courses and qualifications that build trust."
        noun="certification"
        items={form.certifications}
        onChange={(value) => set("certifications", value)}
        max={LIMITS.certifications}
        blank={{ name: "", issuer: "", year: "" }}
        fields={[
          { key: "name", label: "Certification", placeholder: "Certified Personal Trainer", maxLength: LIMITS.itemTitle },
          { key: "issuer", label: "Issued by", placeholder: "ACE", maxLength: LIMITS.itemTitle },
          { key: "year", label: "Year", placeholder: "2021", maxLength: 4 },
        ]}
      />

      <Panel
        title="Photos"
        description={`Up to ${LIMITS.gallery}. Only use photos of people who have agreed to be shown.`}
      >
        <GalleryField
          paths={form.gallery}
          supabaseUrl={supabaseUrl}
          max={LIMITS.gallery}
          onChange={(change) => set("gallery", change)}
          onUploading={trackUpload}
        />
      </Panel>

      <ItemList
        title="Common questions"
        description="Answer what people usually ask before they join."
        noun="question"
        items={form.faqs}
        onChange={(value) => set("faqs", value)}
        max={LIMITS.faqs}
        blank={{ question: "", answer: "" }}
        fields={[
          { key: "question", label: "Question", placeholder: "Do I need a gym?", maxLength: LIMITS.itemTitle },
          { key: "answer", label: "Answer", multiline: true, maxLength: LIMITS.answer },
        ]}
      />

      <div className="sticky -bottom-6 z-10 -mx-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-t-xl sm:border-x">
        {error ? (
          <p role="alert" className="mb-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <p className="mr-auto text-sm text-muted-foreground" role="status">
            {uploads > 0 ? "Uploading photo…" : pending ? "Saving…" : changed ? "Unsaved changes" : ""}
          </p>
          <Button type="button" variant="outline" onClick={() => setPreviewing(true)}>
            <Eye /> Preview
          </Button>
          <Button
            type="button"
            variant={published ? "outline" : "default"}
            className={published ? undefined : "order-last"}
            disabled={busy}
            onClick={() => save(!published)}
          >
            {published ? "Unpublish" : "Publish"}
          </Button>
          <Button
            type="submit"
            variant={published ? "default" : "outline"}
            disabled={busy || (!changed && saved !== null)}
          >
            {published ? "Save changes" : "Save draft"}
          </Button>
        </div>
      </div>

      <Dialog open={previewing} onOpenChange={setPreviewing}>
        <DialogContent className="block h-[90svh] max-w-[calc(100%-1rem)] overflow-hidden p-0 sm:max-w-5xl [&>[data-slot=dialog-close]]:bg-background [&>[data-slot=dialog-close]]:hover:bg-muted">
          <DialogTitle className="sr-only">Preview</DialogTitle>
          <DialogDescription className="sr-only">
            How your page will look to visitors.
          </DialogDescription>
          <div className="h-full overflow-y-auto">
            <PortfolioPage portfolio={preview} homeUrl={siteUrl} />
          </div>
        </DialogContent>
      </Dialog>
    </form>
  )
}
