"use client"

import { useState, type ReactNode } from "react"
import { Apple, Check, ClipboardCheck, Dumbbell, Plus } from "lucide-react"

import { CHECK_IN_QUESTIONS, RATINGS, type CheckInRatings } from "@formfit/shared/check-ins"
import { cn } from "@formfit/ui/utils"

/** A small working copy of the product. Everything in it is made up and stays in the page. */

const CLIENT = "Rahul"

const tabs = [
  { key: "workout", label: "Workouts", icon: Dumbbell },
  { key: "meals", label: "Meals", icon: Apple },
  { key: "check-in", label: "Check-ins", icon: ClipboardCheck },
] as const

type Tab = (typeof tabs)[number]["key"]

const exercises = [
  { name: "Squat", reps: "8 reps" },
  { name: "Bench press", reps: "10 reps" },
  { name: "Lat pulldown", reps: "12 reps" },
  { name: "Shoulder press", reps: "10 reps" },
  { name: "Plank", reps: "45 sec" },
]
const SETS = 3

const foods = [
  { name: "Oats with milk", calories: 320, protein: 14 },
  { name: "3 boiled eggs", calories: 230, protein: 19 },
  { name: "Dal and rice", calories: 450, protein: 15 },
  { name: "Grilled chicken", calories: 250, protein: 45 },
  { name: "Paneer bhurji", calories: 330, protein: 20 },
]

const toggled = (list: string[], name: string) =>
  list.includes(name) ? list.filter((item) => item !== name) : [...list, name]

export function Demo() {
  const [tab, setTab] = useState<Tab>("workout")

  return (
    <div>
      <div className="flex justify-center">
        <div
          role="group"
          aria-label="Choose what to try"
          className="inline-flex rounded-full border border-border bg-card p-1 shadow-sm"
        >
          {tabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                "flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-5",
                tab === key
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-4 max-[359px]:hidden" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "workout" ? <WorkoutDemo /> : null}
      {tab === "meals" ? <MealsDemo /> : null}
      {tab === "check-in" ? <CheckInDemo /> : null}

      <p className="mt-5 text-center text-xs text-muted-foreground">
        A demo with a made-up client. Nothing you tap is saved.
      </p>
    </div>
  )
}

function WorkoutDemo() {
  const [plan, setPlan] = useState(["Squat", "Bench press", "Lat pulldown"])
  const [sets, setSets] = useState<Record<string, number>>({ Squat: 1 })
  const chosen = exercises.filter(({ name }) => plan.includes(name))
  const done = chosen.reduce((sum, { name }) => sum + (sets[name] ?? 0), 0)

  return (
    <Panels
      coachHint="Tap to add or remove an exercise"
      clientHint="Now tick off sets as your client"
      coach={
        <>
          <PanelTitle title="Full body" detail={`${CLIENT}'s plan`} />
          <Choices items={exercises} chosen={plan} onToggle={(name) => setPlan(toggled(plan, name))} />
          <Breakdown
            rows={chosen.map(({ name }) => ({
              name,
              status: `${sets[name] ?? 0} of ${SETS} sets`,
              done: sets[name] === SETS,
            }))}
          />
          <Result
            value={done}
            total={chosen.length * SETS}
            label={`${done} of ${chosen.length * SETS} sets done`}
          />
        </>
      }
      client={
        <>
          <PanelTitle title="Full body" detail="Today's workout" />
          <Items empty="Your coach hasn't added anything yet.">
            {chosen.map(({ name, reps }) => (
              <Item key={name} title={name} detail={`${SETS} × ${reps}`}>
                <div className="flex gap-1.5">
                  {Array.from({ length: SETS }, (_, index) => {
                    const on = (sets[name] ?? 0) > index
                    return (
                      <button
                        key={index}
                        type="button"
                        aria-pressed={on}
                        aria-label={`${name}, set ${index + 1}`}
                        // Tapping the last ticked set takes it back.
                        onClick={() =>
                          setSets({ ...sets, [name]: sets[name] === index + 1 ? index : index + 1 })
                        }
                        className={tick(on)}
                      >
                        {on ? <Check className="size-4" aria-hidden /> : index + 1}
                      </button>
                    )
                  })}
                </div>
              </Item>
            ))}
          </Items>
        </>
      }
    />
  )
}

function MealsDemo() {
  const [plan, setPlan] = useState(["Oats with milk", "Dal and rice"])
  const [eaten, setEaten] = useState<string[]>(["Oats with milk"])
  const chosen = foods.filter(({ name }) => plan.includes(name))
  const sum = (key: "calories" | "protein", items = chosen) =>
    items.reduce((total, item) => total + item[key], 0)
  const calories = sum("calories", chosen.filter(({ name }) => eaten.includes(name)))

  return (
    <Panels
      coachHint="Tap to add or remove a food"
      clientHint="Now tick off what your client ate"
      coach={
        <>
          <PanelTitle
            title={`${sum("calories")} kcal · ${sum("protein")} g protein`}
            detail="Worked out as you build"
          />
          <Choices items={foods} chosen={plan} onToggle={(name) => setPlan(toggled(plan, name))} />
          <Breakdown
            rows={chosen.map(({ name }) => ({
              name,
              status: eaten.includes(name) ? "Eaten" : "Not yet",
              done: eaten.includes(name),
            }))}
          />
          <Result
            value={calories}
            total={sum("calories")}
            label={`${calories} of ${sum("calories")} kcal eaten`}
          />
        </>
      }
      client={
        <>
          <PanelTitle title="Diet plan" detail="Today's meals" />
          <Items empty="Your coach hasn't added anything yet.">
            {chosen.map(({ name, calories, protein }) => {
              const on = eaten.includes(name)
              return (
                <Item key={name} title={name} detail={`${calories} kcal · ${protein} g protein`}>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={`Ate ${name}`}
                    onClick={() => setEaten(toggled(eaten, name))}
                    className={tick(on)}
                  >
                    {on ? <Check className="size-4" aria-hidden /> : null}
                  </button>
                </Item>
              )
            })}
          </Items>
        </>
      }
    />
  )
}

function CheckInDemo() {
  const [ratings, setRatings] = useState<Partial<CheckInRatings>>({ training: 5, food: 4, sleep: 2 })
  const low = CHECK_IN_QUESTIONS.filter(({ key }) => (ratings[key] ?? 5) <= 2)

  return (
    <Panels
      coachHint="Spot who needs help"
      clientHint="Tap a score as your client"
      clientFirst
      coach={
        <>
          <PanelTitle title={`${CLIENT}'s week`} detail="Weekly check-in" />
          <div className="grid grid-cols-2 gap-2">
            {CHECK_IN_QUESTIONS.map(({ key, label }) => {
              const rating = ratings[key]
              const isLow = rating !== undefined && rating <= 2
              return (
                <div
                  key={key}
                  className={cn(
                    "rounded-xl px-3.5 py-3 transition-colors md:px-5 md:py-6",
                    isLow ? "bg-amber-50 text-amber-900" : "bg-muted"
                  )}
                >
                  <p className={cn("text-xs", !isLow && "text-muted-foreground")}>{label}</p>
                  <p className="mt-0.5 text-sm font-medium">
                    {rating ? `${RATINGS[rating - 1]} · ${rating}/5` : "Not answered"}
                  </p>
                </div>
              )
            })}
          </div>
          <p className="mt-auto pt-4 text-sm font-medium" aria-live="polite">
            {low.length > 0
              ? `Ask ${CLIENT} about ${low.map(({ label }) => label.toLowerCase()).join(" and ")}.`
              : `${CLIENT} is having a good week.`}
          </p>
        </>
      }
      client={
        <>
          <PanelTitle title="How was your week?" detail="Takes a minute" />
          <div className="space-y-3">
            {CHECK_IN_QUESTIONS.map(({ key, label }) => (
              <div key={key} role="group" aria-label={label}>
                <p className="mb-1.5 text-xs font-medium">{label}</p>
                <div className="grid grid-cols-5 gap-1.5">
                  {RATINGS.map((name, index) => (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={ratings[key] === index + 1}
                      aria-label={`${label}: ${name}`}
                      onClick={() => setRatings({ ...ratings, [key]: index + 1 })}
                      className={cn(tick(ratings[key] === index + 1), "w-full rounded-lg")}
                    >
                      {index + 1}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      }
    />
  )
}

const tick = (on: boolean) =>
  cn(
    "flex size-9 items-center justify-center rounded-full border text-xs font-medium outline-none transition-all focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-90",
    on
      ? "border-primary bg-primary text-primary-foreground"
      : "border-border bg-background text-muted-foreground hover:border-primary hover:text-primary"
  )

function Panels({
  coach,
  client,
  coachHint,
  clientHint,
  clientFirst = false,
}: {
  coach: ReactNode
  client: ReactNode
  coachHint: string
  clientHint: string
  /** On a phone, whichever side starts goes on top. */
  clientFirst?: boolean
}) {
  return (
    <div className="landing-fade-up mx-auto mt-6 grid max-w-4xl gap-5 md:grid-cols-[1fr_19rem] md:gap-8">
      <section className="flex flex-col" aria-label="What the coach sees">
        <Hint who="You" text={coachHint} />
        <div className="flex flex-1 flex-col rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6">
          {coach}
        </div>
      </section>
      <section
        className={cn("flex flex-col", clientFirst && "max-md:order-first")}
        aria-label="What the client sees"
      >
        <Hint who="Your client" text={clientHint} />
        <div className="flex-1 rounded-[2rem] border-[6px] border-foreground bg-card p-4 shadow-lg md:min-h-[25rem]">
          {client}
        </div>
      </section>
    </div>
  )
}

function Hint({ who, text }: { who: string; text: string }) {
  return (
    <p className="mb-2.5 flex items-baseline gap-2 px-1 text-sm">
      <span className="font-semibold text-primary">{who}</span>
      <span className="text-muted-foreground">{text}</span>
    </p>
  )
}

function PanelTitle({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="mb-4">
      <p className="text-xs text-muted-foreground">{detail}</p>
      <p className="mt-0.5 text-lg font-semibold tracking-tight">{title}</p>
    </div>
  )
}

function Choices({
  items,
  chosen,
  onToggle,
}: {
  items: { name: string }[]
  chosen: string[]
  onToggle: (name: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map(({ name }) => {
        const on = chosen.includes(name)
        const Icon = on ? Check : Plus
        return (
          <button
            key={name}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(name)}
            className={cn(
              "flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium outline-none transition-all focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95",
              on
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-border bg-background hover:border-primary"
            )}
          >
            <Icon className="size-4" aria-hidden />
            {name}
          </button>
        )
      })}
    </div>
  )
}

/** What the client has done, line by line. On a phone the client's side is right below. */
function Breakdown({ rows }: { rows: { name: string; status: string; done: boolean }[] }) {
  return (
    <ul className="mt-5 divide-y divide-border border-t border-border text-sm max-md:hidden">
      {rows.map(({ name, status, done }) => (
        <li key={name} className="flex justify-between gap-4 py-2">
          {name}
          <span className={done ? "font-medium text-primary" : "text-muted-foreground"}>{status}</span>
        </li>
      ))}
    </ul>
  )
}

function Result({ value, total, label }: { value: number; total: number; label: string }) {
  return (
    <div className="mt-auto pt-6">
      <p className="text-sm">
        <span className="text-muted-foreground">{CLIENT} today: </span>
        <span className="font-medium" aria-live="polite">
          {label}
        </span>
      </p>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none"
          style={{ width: `${total > 0 ? (value / total) * 100 : 0}%` }}
        />
      </div>
    </div>
  )
}

function Items({ children, empty }: { children: ReactNode[]; empty: string }) {
  if (children.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>
  return <ul className="space-y-2">{children}</ul>
}

function Item({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return (
    <li className="landing-pop flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
      {children}
    </li>
  )
}
