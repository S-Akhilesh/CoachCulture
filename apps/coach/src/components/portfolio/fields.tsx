"use client"

import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react"

import { Button } from "@formfit/ui/button"
import { Input } from "@formfit/ui/input"
import { Label } from "@formfit/ui/label"
import { Textarea } from "@formfit/ui/textarea"
import { PORTFOLIO_LIMITS } from "@formfit/shared/portfolio"

export function Panel({
  title,
  description,
  children,
}: {
  title: React.ReactNode
  description?: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  )
}

export function Field({
  id,
  label,
  value,
  onChange,
  hint,
  prefix,
  multiline = false,
  ...props
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  hint?: string
  prefix?: string
  multiline?: boolean
} & Omit<React.ComponentProps<typeof Input>, "id" | "value" | "onChange" | "prefix">) {
  const hintId = hint ? `${id}-hint` : undefined

  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {multiline ? (
        <Textarea
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={props.maxLength}
          placeholder={props.placeholder}
          aria-describedby={hintId}
          className="min-h-24"
        />
      ) : (
        <div className="flex min-w-0 items-center">
          {prefix ? (
            <span className="flex h-8 max-w-[55%] shrink-0 items-center truncate rounded-l-lg border border-r-0 border-input bg-muted px-2.5 text-sm text-muted-foreground">
              {prefix}
            </span>
          ) : null}
          <Input
            id={id}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            autoComplete="off"
            aria-describedby={hintId}
            className={prefix ? "rounded-l-none" : undefined}
            {...props}
          />
        </div>
      )}
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

/**
 * Short words added one at a time, by typing or from a few ideas. The editor
 * holds what's typed but not added, and includes it when saving. Adding it when
 * the field loses focus would move the page under the button being clicked.
 */
export function TagField({
  id,
  label,
  noun,
  value,
  onChange,
  draft,
  onDraft,
  max,
  ideas,
}: {
  id: string
  label: string
  noun: string
  value: string[]
  onChange: (value: string[]) => void
  draft: string
  onDraft: (draft: string) => void
  max: number
  ideas: string[]
}) {
  const has = (tag: string) => value.some((item) => item.toLowerCase() === tag.toLowerCase())
  const full = value.length >= max
  const unused = ideas.filter((idea) => !has(idea))

  function add(text: string) {
    const tag = text.trim()
    if (tag && !has(tag)) onChange([...value, tag])
    onDraft("")
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {value.map((tag) => (
            <li
              key={tag}
              className="flex max-w-full items-center gap-1 rounded-full bg-primary/10 py-1 pr-1 pl-3 text-sm text-primary"
            >
              <span className="truncate">{tag}</span>
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                className="rounded-full p-1 hover:bg-primary/15"
                onClick={() => onChange(value.filter((item) => item !== tag))}
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {full ? (
        <p className="text-xs text-muted-foreground">That&apos;s the most you can add.</p>
      ) : (
        <>
          <div className="flex gap-2">
            <Input
              id={id}
              value={draft}
              onChange={(event) => onDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== ",") return
                event.preventDefault()
                add(draft)
              }}
              maxLength={PORTFOLIO_LIMITS.tag}
              placeholder="Type your own"
              autoComplete="off"
            />
            <Button
              type="button"
              variant="outline"
              aria-label={`Add ${noun}`}
              disabled={!draft.trim()}
              onClick={() => add(draft)}
            >
              Add
            </Button>
          </div>
          {unused.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {unused.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  aria-label={`Add ${idea}`}
                  className="rounded-full border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary"
                  onClick={() => onChange([...value, idea])}
                >
                  + {idea}
                </button>
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}

/** A list the coach adds to, reorders and removes from. */
export function ItemList<T extends Record<string, string>>({
  title,
  description,
  noun,
  items,
  onChange,
  max,
  blank,
  fields,
}: {
  title: string
  description: string
  noun: string
  items: T[]
  onChange: (items: T[]) => void
  max: number
  blank: T
  fields: {
    key: keyof T & string
    label: string
    placeholder?: string
    maxLength: number
    multiline?: boolean
  }[]
}) {
  function move(index: number, by: number) {
    const next = [...items]
    const [item] = next.splice(index, 1)
    next.splice(index + by, 0, item)
    onChange(next)
  }

  return (
    <Panel title={title} description={description}>
      {items.map((item, index) => {
        const label = `${noun} ${index + 1}`
        return (
          <fieldset key={index} className="space-y-3 rounded-lg border border-border p-3 sm:p-4">
            <legend className="sr-only">{label}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.map((field) => (
                <div key={field.key} className={field.multiline ? "sm:col-span-2" : undefined}>
                  <Field
                    id={`${noun}-${index}-${field.key}`}
                    label={field.label}
                    value={item[field.key]}
                    onChange={(value) =>
                      onChange(items.map((other, at) => (at === index ? { ...other, [field.key]: value } : other)))
                    }
                    maxLength={field.maxLength}
                    placeholder={field.placeholder}
                    multiline={field.multiline}
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Move ${label} up`}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                <ArrowUp />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Move ${label} down`}
                disabled={index === items.length - 1}
                onClick={() => move(index, 1)}
              >
                <ArrowDown />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove ${label}`}
                onClick={() => onChange(items.filter((_, at) => at !== index))}
              >
                <Trash2 />
              </Button>
            </div>
          </fieldset>
        )
      })}
      {items.length < max ? (
        <Button type="button" variant="outline" onClick={() => onChange([...items, { ...blank }])}>
          <Plus /> Add {noun}
        </Button>
      ) : null}
    </Panel>
  )
}
