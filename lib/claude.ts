// The tools Claude gets. Each works on the same data as the phones, and the phones show the change within seconds.
import type { McpServer } from "@modelcontextprotocol/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { today } from "./clock.ts";
import { gap, nextTime, onDay, plus } from "./days.ts";
import { guessCat, parseLines } from "./groceries.ts";
import { SLOTS, takeOff } from "./meals.ts";
import { type Me, opsSchema, type Query, readAll } from "./store.ts";
import { kept, streak } from "./habits.ts";
import type { Data, Op, Past } from "./types.ts";

export type Caller = { id: string; name: string } | { stop: string };
export type Deps = { q: Query; save: (ops: Op[], by: string, may: undefined, user: string) => Promise<unknown>; caller: (ctx: unknown) => Promise<Caller>; people: () => string[] };
type Result = { content: { type: "text"; text: string }[]; isError?: boolean };
const say = (v: unknown, isError = false): Result => ({ content: [{ type: "text", text: typeof v === "string" ? v : JSON.stringify(v) }], ...(isError ? { isError } : {}) });
class Told extends Error {}   // a message meant for Claude to read

const day = z.iso.date().describe("YYYY-MM-DD"), time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).describe("24-hour HH:MM"), who = z.string().max(40).describe("First name, exactly as in `people`. Leave out for everyone");
const name = z.string().trim().min(1).max(120), note = z.string().max(500), place = z.string().trim().max(200).describe("Where it is, as one would search for it in Maps"), remind = z.number().int().min(0).max(10080).nullable().describe("Minutes before. null for no reminder. Default 30 for a timed event");
const rep = z.enum(["day", "week", "month", "year"]), run = z.enum(["easy", "steady", "long", "strength", "cross", "walk"]), km = z.number().min(0).max(400), mins = z.number().int().min(5).max(1440);

const rank = z.enum(["important", "normal", "can wait"]), RANK = { important: 1, normal: 0, "can wait": -1 } as const;
export const addShape = z.object({
  shopping: z.array(z.object({ name: name.describe("One thing, such as \"Milk\""), qty: z.string().max(40).optional().describe("Such as \"2\" or \"1 kg\"") })).max(50).optional(),
  events: z.array(z.object({ name, day, time: time.optional().describe("Leave out for all day"), mins: mins.optional(), who: who.optional(), repeat: rep.optional(), place: place.optional(), note: note.optional(), remind: remind.optional() })).max(30).optional(),
  todos: z.array(z.object({ name, day: day.optional(), time: time.optional().describe("When to be reminded"), who: who.optional(), repeat: rep.optional(), remind: remind.optional().describe("Minutes before `time`. Default 0, null for none"), importance: rank.optional(), private: z.boolean().optional().describe("Only the person asking can see it. Use it for something personal") })).max(30).optional(),
  habits: z.array(z.object({ name, who: who.optional().describe("Only for a shared habit of one person, such as a child"), together: z.boolean().optional().describe("Kept by the family together. Without `who` or this, only the person asking sees the habit") })).max(10).optional().describe("A new habit to tick every day"),
  recipes: z.array(z.object({ name, ingredients: z.array(z.string().trim().min(1).max(120)).max(60).describe("One each, amount first: \"500 g mince\""), method: z.array(z.string().trim().min(1).max(1000)).max(40).optional().describe("The steps in order, without numbers"), serves: z.number().int().min(1).max(100).optional(), note: z.string().max(2000).optional().describe("Link") })).max(20).optional().describe("Meals the family can cook. Add before planning them. An existing name is updated"),
  meals: z.array(z.object({ name: name.describe("Same as a recipe's name where there is one"), day, slot: z.enum(["breakfast", "lunch", "dinner"]).optional(), who: who.optional() })).max(30).optional().describe("The meal plan. Default dinner"),
  training: z.array(z.object({ kind: run, day, time: time.optional(), km: km.optional(), mins: mins.optional(), who, note: note.optional() })).max(30).optional(),
});
export const changeShape = z.object({
  changes: z.array(z.object({
    id: z.uuid().describe("From see_planner"), remove: z.boolean().optional(), done: z.boolean().optional().describe("Shopping, to-dos, training and habits. A habit is ticked for `day`, or today"),
    name: name.optional(), day: day.optional(), time: time.nullable().optional(), mins: mins.optional(), who: z.string().max(40).optional(), note: note.optional(), place: place.optional(), qty: z.string().max(40).optional(), remind: remind.optional(), km: km.optional(), kind: run.optional(), importance: rank.optional().describe("To-dos"),
    felt: z.number().int().min(1).max(5).optional().describe("Training: 1 easy to 5 too hard"),
  })).min(1).max(30),
});

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const person = (w: string | undefined, people: string[]) => {
  if (!w) return "";
  const hit = people.find((p) => same(p, w));
  if (!hit && people.length) throw new Told(`Nobody called ${w}. The names are: ${people.join(", ")}.`);
  return hit ?? w;
};
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Asking twice adds once: what is already there is reported instead. */
export function toAdd(a: z.infer<typeof addShape>, d: Data & { often: { name: string; cat: string }[] }, people: string[], now = today()) {
  const ops: Op[] = [], there: string[] = [], id = () => randomUUID(), had = (n: string) => { there.push(n); return true; };
  const asked = new Set<string>(), twice = (k: string) => asked.has(k.toLowerCase()) || !asked.add(k.toLowerCase());
  for (const s of a.shopping ?? []) {
    const p = s.qty ? { name: s.name[0].toUpperCase() + s.name.slice(1), qty: s.qty } : parseLines(s.name.replace(/,/g, " "))[0];
    if (!p || twice(`i${p.name}`) || (d.items.some((i) => !i.done && same(i.name, p.name)) && had(p.name))) continue;
    ops.push({ t: "item", id: id(), ...p, cat: guessCat(p.name, d.often) });
  }
  for (const e of a.events ?? []) {
    if (twice(`e${e.name}${e.day}${e.time}`) || (onDay(d.events, e.day).some((x) => same(x.name, e.name) && x.time === (e.time ?? null)) && had(e.name))) continue;
    ops.push({ t: "event", id: id(), name: e.name, day: e.day, time: e.time ?? null, mins: e.mins ?? 60, who: person(e.who, people), rep: e.repeat ?? "", note: e.note ?? "", place: e.place ?? "", remind: !e.time ? null : e.remind !== undefined ? e.remind : e.repeat === "day" ? null : 30 });
  }
  for (const x of a.todos ?? []) {
    if (twice(`t${x.name}`) || (d.todos.some((y) => !y.on && same(y.name, x.name)) && had(x.name))) continue;
    ops.push({ t: "todo", id: id(), name: x.name, day: x.day ?? (x.time || x.repeat ? now : null), time: x.time ?? null, rep: x.repeat ?? "", remind: !x.time ? null : x.remind !== undefined ? x.remind : 0, who: person(x.who, people), mine: !!x.private, prio: RANK[x.importance ?? "normal"] });
  }
  for (const h of a.habits ?? []) {
    const w = person(h.who, people);
    if (twice(`h${w}${h.name}`) || (d.habits.some((x) => same(x.name, h.name) && same(x.who, w)) && had(h.name))) continue;
    ops.push({ t: "habit", id: id(), name: h.name, who: w, day: now, mine: !h.who && !h.together });
  }
  const books = [...d.recipes];
  for (const r of a.recipes ?? []) {
    if (twice(`r${r.name}`)) continue;
    const old = d.recipes.find((x) => same(x.name, r.name)), one = { id: old?.id ?? id(), name: old?.name ?? r.name, lines: r.ingredients.join("\n").slice(0, 4000), steps: r.method?.join("\n").slice(0, 8000) ?? old?.steps ?? "", serves: r.serves ?? old?.serves ?? null, note: r.note ?? old?.note ?? "" };
    if (!old) books.push({ ...one, list: [], by: "" });
    ops.push({ t: "recipe", ...one });
  }
  for (const m of a.meals ?? []) {
    const slot = m.slot ?? "dinner", w = person(m.who, people);
    if (twice(`m${m.name}${m.day}${slot}${w}`) || (d.meals.some((x) => x.day === m.day && x.slot === slot && same(x.name, m.name) && same(x.who, w)) && had(`${m.name} on ${m.day}`))) continue;
    ops.push({ t: "meal", id: id(), name: m.name, day: m.day, slot, who: w, recipe: books.find((x) => same(x.name, m.name))?.id ?? null });
  }
  for (const s of a.training ?? []) {
    const w = person(s.who, people);
    if (twice(`s${w}${s.day}${s.kind}`) || (d.sessions.some((y) => y.day === s.day && y.kind === s.kind && same(y.who, w)) && had(`${s.kind} on ${s.day}`))) continue;
    ops.push({ t: "session", id: id(), goal: d.goals.find((g) => same(g.who, w))?.id ?? null, kind: s.kind, day: s.day, time: s.time ?? null, km: r1(s.km ?? 0), mins: s.mins ?? 0, who: w, note: s.note ?? "" });
  }
  return { ops, there };
}

const FITS = { recipe: ["name", "note"], meal: ["name", "day", "who"], item: ["done", "name", "qty"], event: ["name", "day", "time", "mins", "who", "note", "place", "remind"], todo: ["done", "name", "day", "time", "remind", "who", "importance"], session: ["done", "day", "time", "mins", "who", "note", "km", "kind", "felt"] } as const;
export function toChange(a: z.infer<typeof changeShape>, d: Data, people: string[], now: string): Op[] {
  return a.changes.flatMap(({ id, remove, done, ...set }): Op | Op[] => {
    const h = d.habits.find((x) => x.id === id);
    if (h && !remove) {
      const day = set.day ?? now, on = d.marks.filter((m) => m.habit === id && m.day === day);
      if (Object.keys(set).some((k) => k !== "day" && k !== "name" && k !== "who" && (set as Record<string, unknown>)[k] !== undefined)) throw new Told("A habit has a name, a person, and days that are done or not. Nothing was changed.");
      if (day > now || gap(day, now) > 60) throw new Told("A habit can be ticked for today or the past 60 days. Nothing was changed.");
      return [...(set.name || set.who !== undefined ? [{ t: "habit", id, ...(set.name ? { name: set.name } : {}), ...(set.who !== undefined ? { who: person(set.who, people) } : {}) } as Op] : []), ...(done === undefined ? [] : !done ? on.map((m): Op => ({ t: "mark", id: m.id, gone: true })) : on.length ? [] : [{ t: "mark", id: randomUUID(), habit: id, day } as Op])];
    }
    const t = d.items.some((x) => x.id === id) ? "item" : d.events.some((x) => x.id === id) ? "event" : d.todos.some((x) => x.id === id) ? "todo" : d.sessions.some((x) => x.id === id) ? "session" : h ? "habit" : d.meals.some((x) => x.id === id) ? "meal" : d.recipes.some((x) => x.id === id) ? "recipe" : null;
    if (!t) throw new Told(`Nothing has the id ${id}. Look again with see_planner. Nothing was changed.`);
    if (remove) return [...(t === "meal" || t === "recipe" ? takeOff([{ t, id }], d).ops : []), { t, id, gone: true } as Op];   // its ingredients leave the shopping list too
    const asked = Object.entries({ ...set, done }).filter(([, v]) => v !== undefined), odd = t === "habit" ? undefined : asked.find(([k]) => !(FITS[t] as readonly string[]).includes(k));
    if (t === "habit") throw new Told("Say what to change. Nothing was changed.");
    if (odd) throw new Told(`${odd[0]} does not apply to this ${t}. Nothing was changed.`);
    if (!asked.length) throw new Told("Say what to change. Nothing was changed.");
    const old = d.sessions.find((x) => x.id === id);
    if (old?.kind === "race") throw new Told("Race day is changed in the app, with its plan.");
    const { importance, ...rest } = set, op = { t, id, ...rest, ...(importance ? { prio: RANK[importance] } : {}), ...(set.who !== undefined ? { who: person(set.who, people) } : {}), ...(set.km !== undefined ? { km: r1(set.km) } : {}), ...(set.time === null && t === "event" ? { remind: null } : {}) } as Record<string, unknown>;
    const task = d.todos.find((x) => x.id === id);
    if (task && set.time && set.remind === undefined && task.remind == null) op.remind = 0;
    if (task && set.time === null) op.remind = null;
    if (task && set.time && !(set.day ?? task.day)) op.day = now;
    if (task?.rep && done) { op.day = nextTime(task, now); return op as Op; }
    if (done !== undefined) t === "item" ? (op.done = done) : (op.on = done ? (old && old.day < now ? old.day : now) : null);
    return op as Op;
  });
}

export function seen(d: Data & { past: Past }, from: string, days: number, people: string[], now: string) {
  const range = Array.from({ length: days }, (_, i) => plus(from, i)), drop = (o: object) => Object.fromEntries(Object.entries(o).filter(([k, v]) => k !== "by" && v !== false && v !== null && v !== "" && v !== 0));
  return {
    today: now, people,
    calendar: range.map((day) => ({ day, events: onDay(d.events, day).map(({ skip, until, day: _, ...e }) => drop(e)), training: d.sessions.filter((s) => s.day === day).map(({ goal, day: _, ...s }) => drop({ ...s, felt: s.felt })) })).filter((x) => x.events.length || x.training.length),
    todos: d.todos.filter((x) => !x.on).map(({ prio, ...x }) => drop({ ...x, importance: prio ? (prio > 0 ? "important" : "can wait") : "" })), shopping: d.items.filter((i) => !i.done).map(({ done, cat, ...i }) => ({ ...drop(i), aisle: cat })), races: d.goals.map((g) => ({ ...drop(g), daysToGo: gap(now, g.day) })),
    habits: d.habits.map((h) => { const days = kept(h.id, d, d.past), s = streak(days, now); return { id: h.id, name: h.name, who: h.mine ? "only you" : h.who || "together", doneToday: days.has(now), daysInRow: s.n, restDaysSaved: s.rest }; }),
    meals: d.meals.filter((m) => m.day >= from && m.day < plus(from, days)).sort((a, b) => a.day.localeCompare(b.day) || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot)).map((m) => ({ id: m.id, day: m.day, slot: m.slot, name: m.name, ...(m.who ? { who: m.who } : {}), onShoppingList: m.shopped })),
    recipes: d.recipes.map((r) => ({ id: r.id, name: r.name, ingredients: r.lines.split("\n").filter(Boolean).join(", ") })),
    savings: d.jars.map((j) => ({ name: j.name, ...(j.due ? { by: j.due } : {}), savedRand: d.puts.filter((p) => p.jar === j.id).reduce((n, p) => n + p.amount, 0), goalRand: j.goal })),
  };
}

export function tools(server: McpServer, { q, save, caller, people }: Deps) {
  const guard = async (ctx: unknown, work: (me: Me) => Promise<unknown>): Promise<Result> => {
    try {
      const me = await caller(ctx);
      return "stop" in me ? say(me.stop, true) : say(await work(me));
    } catch (e) {
      if (e instanceof Told) return say(e.message, true);
      console.error("tool failed", (e as Error)?.name);
      return say("The planner could not do that just now. Nothing was changed.", true);
    }
  };
  const store = async (ops: Op[], me: Me) => { const ok = opsSchema.safeParse({ ops }); if (!ok.success) throw new Told("Something in that does not fit the planner. Nothing was changed."); await save(ok.data.ops as Op[], me.name, undefined, me.id); };

  server.registerTool("see_planner", {
    title: "See the family planner", description: "The family's calendar, training, to-dos, shopping list, meals, recipes, habits and savings jars, with this person's own private to-dos and habits (`mine`, which nobody else sees). Use it for any question about their days, and to find the id of something before changing it.",
    inputSchema: z.object({ from: day.optional().describe("First day, YYYY-MM-DD. Default today"), days: z.number().int().min(1).max(62).optional().describe("Default 14") }), annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ from, days }, ctx) => guard(ctx, async (me) => seen(await readAll(q, me), from ?? today(), days ?? 14, people(), today())));

  server.registerTool("add_to_planner", {
    title: "Add to the family planner", description: "Adds shopping, calendar events, to-dos, meals, recipes, habits or training sessions, any mix in one call. Both phones show them within seconds, timed events remind by themselves, and runs go to the watch. Use one entry per thing. Things already there are not added twice.",
    inputSchema: addShape, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async (a, ctx) => guard(ctx, async (me) => {
    const { ops, there } = toAdd(a, await readAll(q, me), people());
    if (!ops.length && !there.length) throw new Told("Nothing to add.");
    if (ops.length) await store(ops, me);
    return { added: ops.map((o) => ({ id: o.id, what: "name" in o ? o.name : `${(o as { kind?: string }).kind} on ${(o as { day?: string }).day}` })), alreadyThere: there };
  }));

  server.registerTool("change_planner", {
    title: "Change the family planner", description: "Ticks off, moves, edits or removes things by id. Get ids from see_planner first. Changing or removing a repeating event affects every repeat. If more than one thing could be meant, ask first.",
    inputSchema: changeShape, annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, async (a, ctx) => guard(ctx, async (me) => { const ops = toChange(a, await readAll(q, me), people(), today()); if (ops.length) await store(ops, me); return { changed: a.changes.length }; }));
}
