"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Dumbbell } from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@formfit/ui/card"

const CHART_GREEN = "#3f8f6b"
const CHART_HEIGHT = 288

const DAY_MS = 24 * 60 * 60 * 1000

/** Counts completions per day for the last 7 days, in the viewer's time zone. */
function bucketByDay(times: string[]) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days = Array.from({ length: 7 }, (_, index) => {
    const start = new Date(today.getTime() - (6 - index) * DAY_MS)
    return {
      start: start.getTime(),
      day: start.toLocaleDateString("en-US", { weekday: "short" }),
      completed: 0,
    }
  })
  for (const time of times) {
    const at = Date.parse(time)
    const bucket = days.findLast((day) => at >= day.start)
    if (bucket && at < today.getTime() + DAY_MS) bucket.completed += 1
  }
  return days.map(({ day, completed }) => ({ day, completed }))
}

export function WorkoutChart({ completedTimes }: { completedTimes: string[] }) {
  const data = useMemo(() => bucketByDay(completedTimes), [completedTimes])
  const isEmpty = completedTimes.length === 0
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const node = containerRef.current
    if (!node) return

    const updateWidth = () => {
      setWidth(node.getBoundingClientRect().width)
    }

    updateWidth()

    const observer = new ResizeObserver(updateWidth)
    observer.observe(node)

    return () => observer.disconnect()
  }, [])

  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle>Workout activity</CardTitle>
        <CardDescription>
          Workouts your clients completed in the last 7 days
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div ref={containerRef} className="h-72 w-full min-w-0">
          {isEmpty ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-6 text-center">
              <Dumbbell className="size-5 text-muted-foreground" />
              <p className="text-sm font-medium">No completed workouts yet</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Workouts show up here once your clients start logging sessions
                against the plans you assign.
              </p>
            </div>
          ) : width > 0 ? (
            <BarChart
              width={width}
              height={CHART_HEIGHT}
              data={data}
              margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
            >
              <CartesianGrid
                vertical={false}
                strokeDasharray="3 3"
                stroke="#e5e7eb"
              />
              <XAxis
                dataKey="day"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "#6b7280", fontSize: 12 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: "#6b7280", fontSize: 12 }}
                allowDecimals={false}
                domain={[0, "auto"]}
              />
              <Tooltip
                cursor={{ fill: "#f3f4f6" }}
                contentStyle={{
                  borderRadius: "0.5rem",
                  border: "1px solid #e5e7eb",
                  background: "#ffffff",
                  color: "#111827",
                  boxShadow: "none",
                  fontSize: "0.875rem",
                }}
                formatter={(value) => [
                  `${String(value)} workouts`,
                  "Completed",
                ]}
              />
              <Bar
                dataKey="completed"
                fill={CHART_GREEN}
                radius={[6, 6, 0, 0]}
                maxBarSize={44}
                isAnimationActive={false}
              />
            </BarChart>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}
