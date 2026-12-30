import { cn } from "cn"

import { CHECK_IN_QUESTIONS, type CheckIn, RATINGS } from "@formfit/shared/check-ins"

/** What someone answered. Low scores stand out. */
export function CheckInAnswers({ checkIn }: { checkIn: CheckIn }) {
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {CHECK_IN_QUESTIONS.map(({ key, label }) => {
          const rating = checkIn.ratings[key]
          return (
            <div
              key={key}
              className={cn(
                "rounded-lg px-3 py-2",
                rating <= 2 ? "bg-amber-50 text-amber-900" : "bg-muted/60"
              )}
            >
              <dt className={cn("text-xs", rating > 2 && "text-muted-foreground")}>{label}</dt>
              <dd className="text-sm font-medium">
                {RATINGS[rating - 1]} <span className="font-normal tabular-nums">· {rating}/5</span>
              </dd>
            </div>
          )
        })}
      </dl>
      {checkIn.weight !== null ? (
        <p className="text-sm">
          <span className="text-muted-foreground">Weight</span>{" "}
          <span className="font-medium tabular-nums">{checkIn.weight} kg</span>
        </p>
      ) : null}
      {checkIn.notes ? (
        <p className="text-sm wrap-anywhere whitespace-pre-wrap">{checkIn.notes}</p>
      ) : null}
    </div>
  )
}
