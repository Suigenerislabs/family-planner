import type { Event, Rep, Todo } from "./types.ts";

// Days are "2027-01-05" strings. Noon keeps them clear of clock changes.
const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const date = (s: string) => new Date(`${s}T12:00:00`);
export const plus = (s: string, n: number) => { const d = date(s); d.setDate(d.getDate() + n); return iso(d); };
export const gap = (a: string, b: string) => Math.round((+date(b) - +date(a)) / 864e5);
export const monday = (s: string) => plus(s, -((date(s).getDay() + 6) % 7));
export const minutes = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
export const clock = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
export const ends = (e: Event) => (e.time ? clock(minutes(e.time) + e.mins) : "");

function falls(e: { day: string; rep: Rep; until?: string | null; skip?: string[] }, d: string): boolean {
  if (d < e.day || (e.until && d > e.until) || e.skip?.includes(d)) return false;
  if (e.day === d || e.rep === "day") return true;
  if (e.rep === "week") return gap(e.day, d) % 7 === 0;
  if (!e.rep || (e.rep === "year" && e.day.slice(5, 7) !== d.slice(5, 7))) return false;
  const last = new Date(+d.slice(0, 4), +d.slice(5, 7), 0).getDate();   // the 31st falls on the 30th in a short month
  return +d.slice(8) === Math.min(+e.day.slice(8), last);
}
/** What is on for one day: all-day first, then by time. */
export const onDay = (events: Event[], d: string) => events.filter((e) => falls(e, d)).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? "") || a.name.localeCompare(b.name));
/** To-dos for one day. A repeating one also shows on the days it will come round to. */
export const todosOn = (todos: Todo[], d: string) => todos.filter((x) => x.day && (x.day === d || (!x.on && x.rep && falls({ day: x.day, rep: x.rep }, d)))).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
/** Where a repeating to-do goes once it is done: the first of its days after today. */
export function nextTime(x: Pick<Todo, "day" | "rep">, today: string): string {
  const day = x.day ?? today;
  let d = plus(day > today ? day : today, 1);
  while (!falls({ day, rep: x.rep || "day" }, d)) d = plus(d, 1);
  return d;
}
