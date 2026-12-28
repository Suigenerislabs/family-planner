// A day fitted to how someone feels. Only their own private tasks ever move: not the calendar, not shared tasks, nothing with a time or a repeat.
import { onDay, plus } from "./days.ts";
import type { Event, Op, Todo } from "./types.ts";

export type Level = "low" | "half" | "full";
/** Kept on the phone. `moved` says which day each task went to, so that more energy brings it back. */
export type Mood = { day: string; level: Level; moved: Record<string, string> };
const HALF = 3;
export const prio = (d: Todo) => d.prio ?? 0;   // a copy kept on a phone may be older

export const mineToday = (todos: Todo[], today: string) => todos.filter((d) => d.mine && !d.on && d.day && d.day <= today).sort((a, b) => prio(b) - prio(a) || (a.time ?? "99").localeCompare(b.time ?? "99") || a.day!.localeCompare(b.day!));
const fixed = (d: Todo) => prio(d) > 0 || !!d.time || !!d.rep;

export function fit(level: Level, todos: Todo[], events: Event[], today: string, was: Mood | null): { ops: Op[]; mood: Mood; count: number } {
  const before = was?.day === today ? was.moved : {}, back = todos.filter((d) => d.mine && !d.on && before[d.id] && d.day === before[d.id]);   // moved by hand since then: left alone
  const all = mineToday([...todos.filter((d) => !back.includes(d)), ...back.map((d) => ({ ...d, day: today }))], today), stay = all.filter(fixed), free = all.filter((d) => !fixed(d));
  const keep = level === "full" ? free.length : level === "half" ? Math.max(0, HALF - stay.length) : 0, go = free.slice(keep), going = new Set(go.map((d) => d.id));
  const days = Array.from({ length: 6 }, (_, i) => plus(today, i + 1)), load = new Map(days.map((x) => [x, onDay(events, x).filter((e) => e.rep !== "day").length + todos.filter((d) => !d.on && d.day === x && !back.includes(d)).length]));
  const ops: Op[] = [], moved: Record<string, string> = {};
  for (const d of go) { const to = back.some((b) => b.id === d.id) ? before[d.id] : days.reduce((a, b) => (load.get(b)! < load.get(a)! ? b : a)); load.set(to, (load.get(to) ?? 0) + 1); moved[d.id] = to; if (todos.find((x) => x.id === d.id)!.day !== to) ops.push({ t: "todo", id: d.id, day: to }); }
  for (const d of back) if (!going.has(d.id)) ops.push({ t: "todo", id: d.id, day: today });
  return { ops, mood: { day: today, level, moved }, count: go.length };
}
