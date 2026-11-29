import type { Locale } from "../../domain/models";

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];

export function formatStudyDate(
  date: Date,
  locale: Locale,
  kind: "date" | "day" | "time" | "scheduled",
): string {
  if (locale === "zh") {
    const day = `${date.getMonth() + 1}月${date.getDate()}日`;
    if (kind === "date") return day;
    const hour = String(date.getHours()).padStart(2, "0");
    const minute = String(date.getMinutes()).padStart(2, "0");
    const time = `${hour}:${minute}`;
    if (kind === "time") return time;
    return kind === "scheduled"
      ? `${day} ${time}`
      : `${day} · 周${weekdays[date.getDay()]}`;
  }
  const clock = { hour: "numeric", minute: "2-digit" } as const;
  if (kind === "time") return date.toLocaleTimeString("en-US", clock);
  const short = { month: "short", day: "numeric" } as const;
  return date.toLocaleString(
    "en-US",
    kind === "date"
      ? short
      : kind === "scheduled"
        ? { ...short, ...clock }
        : { ...short, weekday: "short" },
  );
}
