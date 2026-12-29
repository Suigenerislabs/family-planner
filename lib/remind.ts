// Works out what to say and when. No sending happens here, so all of it can be tested.
import { monday, onDay, plus, todosOn } from "./days.ts";
import { moment, today } from "./clock.ts";
import type { Event, Meal, Session, Todo } from "./types.ts";
import { words, type Lang } from "./words.ts";

export type Job = { kind: "todo"; id: string; day: string; due: number } | { kind: "event"; id: string; day: string; due: number } | { kind: "morning"; day: string; due: number } | { kind: "week"; day: string; due: number } | { kind: "tick"; day: string; due: number } | { kind: "news"; id: string; by: string; day: string; due: number };
export const jobKey = (j: Job) => (j.kind === "event" || j.kind === "todo" || j.kind === "news" ? `${j.kind[0]}-${j.id}-${j.day}-${j.due}` : `${j.kind}-${j.day}`);
const DAY = 864e5, MORNING = "06:30";

/** Every reminder due between two moments. */
export function dueBetween(events: Event[], from: number, to: number, todos: Todo[] = []): Job[] {
  const out: Job[] = [];
  for (const x of todos) {
    if (x.on || !x.day || x.time == null || x.remind == null) continue;
    const due = moment(x.day, x.time) - x.remind * 60_000;
    if (due > from && due <= to) out.push({ kind: "todo", id: x.id, day: x.day, due });
  }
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
export const todoDue = (j: Job & { kind: "todo" }, x?: Todo) => !!x && !x.on && x.day === j.day && x.time != null && x.remind != null && moment(x.day, x.time) - x.remind * 60_000 === j.due;
/** Things for one person go to that person. Everything else, children's things included, goes to everyone. */
export const isFor = (who: string, name: string, names: string[]) => !who || who.toLowerCase() === name.toLowerCase() || !names.some((n) => n.toLowerCase() === who.toLowerCase());

export function eventText(e: { name: string; time: string | null; who: string; note?: string; place?: string }, j: { day: string }, lang: Lang, now = Date.now()) {
  const t = words[lang], away = Math.round((moment(j.day, e.time!) - now) / 60_000);
  return { title: e.name, body: [away > 1 && away < 120 ? t.inMins(away) : `${j.day === today(new Date(now)) ? "" : `${t.tomorrow}, `}${e.time}`, e.place, e.who, e.note].filter(Boolean).join(". ") };
}
/** One thing a day from the standing list. Important things take every second turn, so that the rest comes up too. */
export function oneOf(todos: Todo[], day: string): Todo | undefined {
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / DAY), first = todos.filter((x) => (x.prio ?? 0) > 0), rest = todos.filter((x) => (x.prio ?? 0) <= 0);
  return first.length && rest.length ? (n % 2 ? rest : first)[Math.floor(n / 2) % (n % 2 ? rest : first).length] : todos[n % todos.length];
}
export function morningText(d: { events: Event[]; todos: Todo[]; sessions: Session[]; meals?: Meal[] }, day: string, name: string, names: string[], lang: Lang): { title: string; body: string } | null {
  const t = words[lang], mine = <T extends { who: string }>(l: T[]) => l.filter((x) => isFor(x.who, name, names));
  const on = mine(onDay(d.events, day)).filter((e) => e.rep !== "day").map((e) => (e.time ? `${e.time} ${e.name}` : e.name) + (e.place ? ` (${e.place})` : ""));
  const run = mine(d.sessions).filter((s) => s.day === day && !s.on).map((s) => t.kindsRun[s.kind] + (s.km ? ` ${String(s.km).replace(".", ",")} km` : ""));
  const due = mine(d.todos).filter((x) => !x.on && x.day && x.day <= day).map((x) => (x.time && x.day === day ? `${x.time} ${x.name}` : x.name));
  const all = [...on, ...run, ...due], supper = mine(d.meals ?? []).filter((m) => m.day === day && m.slot === "dinner").map((m) => `${t.slots.dinner}: ${m.name}`);
  const list = d.todos.filter((x) => !x.on && !x.day), ours = mine(list.filter((x) => !x.mine)), own = list.filter((x) => x.mine), one = oneOf(ours.length ? ours : own, day);
  const nudge = one ? [ours.length ? t.nudge(ours.length, one.name) : t.nudgeOwn(own.length, one.name)] : [];
  return all.length + supper.length + nudge.length ? { title: t.tabs.today, body: [...all.slice(0, 6), ...(all.length > 6 ? [`+${all.length - 6}`] : []), ...supper, ...nudge].join("\n") } : null;
}
/** Sunday evening: how the week went, and what the next one holds. */
export function weekText(d: { events: Event[]; todos: Todo[]; sessions: Session[] }, day: string, name: string, names: string[], lang: Lang): { title: string; body: string } | null {
  const t = words[lang], from = monday(day), next = plus(from, 7), k = (n: number) => String(Math.round(n * 10) / 10).replace(".", ","), lines: string[] = [];
  for (const who of new Set(d.sessions.map((s) => s.who))) {
    const w = d.sessions.filter((s) => s.who === who && s.day >= from && s.day <= day && s.km > 0), ran = w.filter((s) => s.on).reduce((n, s) => n + (s.ran ?? s.km), 0);
    if (w.length) lines.push(`${who ? `${who}: ` : ""}${t.ofKm(k(ran), k(w.reduce((n, s) => n + s.km, 0)))}`);
  }
  const done = d.todos.filter((x) => x.on && x.on >= from && x.on <= day).length;
  if (done) lines.push(t.weekDone(done));
  const ahead: string[] = [];
  for (let i = 0; i < 7; i++) {
    const at = plus(next, i), wd = new Date(`${at}T12:00:00Z`).toLocaleDateString(lang === "af" ? "af-ZA" : "en-ZA", { weekday: "short", timeZone: "UTC" }).replace(".", "");
    for (const e of onDay(d.events, at)) if (e.rep !== "day" && isFor(e.who, name, names)) ahead.push(`${wd} ${e.time ? `${e.time} ` : ""}${e.name}`);
    for (const x of todosOn(d.todos, at)) if (!x.on && x.rep !== "day" && isFor(x.who, name, names)) ahead.push(`${wd} ${x.time ? `${x.time} ` : ""}${x.name}`);
    for (const s of d.sessions) if (s.day === at && !s.on && (s.kind === "long" || s.kind === "race") && isFor(s.who, name, names)) ahead.push(`${wd} ${t.kindsRun[s.kind]} ${k(s.km)} km`);
  }
  if (ahead.length) lines.push(`${t.nextWeek}:`, ...ahead.slice(0, 6), ...(ahead.length > 6 ? [`+${ahead.length - 6}`] : []));
  return lines.length ? { title: t.week, body: lines.join("\n") } : null;
}
