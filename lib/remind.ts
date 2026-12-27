// Works out what to say and when. No sending happens here, so all of it can be tested.
import { onDay, plus } from "./days.ts";
import { moment, today } from "./clock.ts";
import type { Event, Session, Todo } from "./types.ts";
import { words, type Lang } from "./words.ts";

export type Job = { kind: "event"; id: string; day: string; due: number } | { kind: "morning"; day: string; due: number } | { kind: "tick"; day: string; due: number };
export const jobKey = (j: Job) => (j.kind === "event" ? `e-${j.id}-${j.day}-${j.due}` : `${j.kind}-${j.day}`);
const DAY = 864e5, MORNING = "06:30";

/** Every reminder due between two moments. */
export function dueBetween(events: Event[], from: number, to: number): Job[] {
  const out: Job[] = [];
  for (let d = today(new Date(from)); moment(d, "00:00") <= to + 7 * DAY; d = plus(d, 1))
    for (const e of onDay(events, d)) {
      if (e.time == null || e.remind == null) continue;
      const due = moment(d, e.time) - e.remind * 60_000;
      if (due > from && due <= to) out.push({ kind: "event", id: e.id, day: d, due });
    }
  return out;
}
/** True while the event still stands as it was when the reminder was set. */
export const stillDue = (j: Job & { kind: "event" }, e?: Event) => !!e && e.time != null && e.remind != null && onDay([e], j.day).length === 1 && moment(j.day, e.time) - e.remind * 60_000 === j.due;
/** Things for one person go to that person. Everything else, children's things included, goes to everyone. */
export const isFor = (who: string, name: string, names: string[]) => !who || who.toLowerCase() === name.toLowerCase() || !names.some((n) => n.toLowerCase() === who.toLowerCase());

export function eventText(e: Event, j: { day: string }, lang: Lang, now = Date.now()) {
  const t = words[lang], away = Math.round((moment(j.day, e.time!) - now) / 60_000);
  return { title: e.name, body: [away > 1 && away < 120 ? t.inMins(away) : `${j.day === today(new Date(now)) ? "" : `${t.tomorrow}, `}${e.time}`, e.who, e.note].filter(Boolean).join(". ") };
}
export function morningText(d: { events: Event[]; todos: Todo[]; sessions: Session[] }, day: string, name: string, names: string[], lang: Lang): { title: string; body: string } | null {
  const t = words[lang], mine = <T extends { who: string }>(l: T[]) => l.filter((x) => isFor(x.who, name, names));
  const on = mine(onDay(d.events, day)).filter((e) => e.rep !== "day").map((e) => (e.time ? `${e.time} ${e.name}` : e.name));
  const run = mine(d.sessions).filter((s) => s.day === day && !s.on).map((s) => t.kindsRun[s.kind] + (s.km ? ` ${String(s.km).replace(".", ",")} km` : ""));
  const due = mine(d.todos).filter((x) => !x.on && x.day && x.day <= day).map((x) => x.name);
  const all = [...on, ...run, ...due];
  return all.length ? { title: t.tabs.today, body: all.slice(0, 6).join("\n") + (all.length > 6 ? `\n+${all.length - 6}` : "") } : null;
}
