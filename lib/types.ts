import type { Kind } from "./plan.ts";

export type Item = { id: string; name: string; qty: string; cat: string; by: string; done: boolean };
export type Rep = "" | "day" | "week" | "month" | "year";
export type Event = { id: string; name: string; day: string; time: string | null; mins: number; who: string; rep: Rep; until: string | null; skip: string[]; note: string; place: string; remind: number | null; by: string };
export type Todo = { id: string; name: string; day: string | null; time: string | null; who: string; rep: Rep; remind: number | null; on: string | null; mine: boolean; prio: number; owner?: string; by: string };   // `prio`: 1 important, 0 normal, -1 can wait. `mine`: only this person ever gets it. `owner` never leaves the server. `on` is the day it was done. A repeating one moves to its next day instead
export type Goal = { id: string; who: string; name: string; day: string; km: number; by: string };
export type Session = { id: string; goal: string | null; who: string; day: string; time: string | null; kind: Kind; km: number; mins: number; note: string; on: string | null; felt: number | null; said: string; ran: number | null; by: string };   // `ran` comes from the watch
export type Habit = { id: string; name: string; who: string; day: string; mine: boolean; by: string };   // `day` is the first one
export type Mark = { id: string; habit: string; day: string; by: string };
export type JarKind = "trip" | "home" | "car" | "child" | "rainy" | "other";
export type Jar = { id: string; name: string; goal: number; due: string | null; kind: JarKind; by: string };
/** One thing a meal put on the shopping list. `made`: it was not on the list before, so taking it off removes it. */
export type Listed = { item: string; qty: string; made: boolean };
export type Recipe = { id: string; name: string; lines: string; steps: string; serves: number | null; note: string; list: Listed[]; by: string };   // one ingredient, and one step, on each line. The note is the link
export type Slot = "breakfast" | "lunch" | "dinner";
export type Meal = { id: string; name: string; day: string; slot: Slot; recipe: string | null; who: string; shopped: boolean; leftover: boolean; list: Listed[]; by: string };   // leftover: cooked the day before, so nothing to buy
export type Put = { id: string; jar: string; amount: number; day: string; by: string };
export type Past = { from: string; of: Record<string, string> };
export type Often = { name: string; cat: string };
export type Data = { items: Item[]; events: Event[]; todos: Todo[]; goals: Goal[]; sessions: Session[]; habits: Habit[]; marks: Mark[]; jars: Jar[]; puts: Put[]; recipes: Recipe[]; meals: Meal[] };
export type State = Data & { v: number; me: { id: string; name: string }; people: string[]; helper?: boolean; picture: string | null; past: Past; often: Often[]; onWatch: string[]; watch: { who: string; error: string }[] };

type Change<T, K extends string> = { t: K; id: string; gone?: boolean } & Partial<Omit<T, "id" | "by" | "ran" | "owner">>;
/** One change to one thing. With everything in NEED it also creates the thing if it is missing. */
export type Op = Change<Item, "item"> | Change<Event, "event"> | Change<Todo, "todo"> | Change<Goal, "goal"> | Change<Session, "session"> | Change<Habit, "habit"> | Change<Mark, "mark"> | Change<Jar, "jar"> | Change<Put, "put"> | Change<Recipe, "recipe"> | Change<Meal, "meal">;

export const NEED = { item: ["name"], event: ["name", "day"], todo: ["name"], goal: ["name", "day"], session: ["kind", "day"], habit: ["name", "day"], mark: ["habit", "day"], jar: ["name", "goal"], put: ["jar", "amount", "day"], recipe: ["name"], meal: ["name", "day"] } as const;
export const makes = (op: Op) => NEED[op.t].every((k) => (op as Record<string, unknown>)[k]);
const BLANK = {
  item: { qty: "", cat: "other", done: false },
  event: { time: null, mins: 60, who: "", rep: "", until: null, skip: [], note: "", place: "", remind: null },
  todo: { day: null, time: null, who: "", rep: "", remind: null, on: null, mine: false, prio: 0 },
  goal: { who: "", km: 0 },
  session: { goal: null, who: "", time: null, km: 0, mins: 0, note: "", on: null, felt: null, said: "", ran: null },
  habit: { who: "", mine: false }, mark: {}, jar: { due: null, kind: "other" }, put: {}, recipe: { lines: "", steps: "", serves: null, note: "", list: [] }, meal: { slot: "dinner", recipe: null, who: "", shopped: false, leftover: false, list: [] },
};
const WHERE = { item: "items", event: "events", todo: "todos", goal: "goals", session: "sessions", habit: "habits", mark: "marks", jar: "jars", put: "puts", recipe: "recipes", meal: "meals" } as const;
export const EMPTY: Data = { items: [], events: [], todos: [], goals: [], sessions: [], habits: [], marks: [], jars: [], puts: [], recipes: [], meals: [] };

/** The same rule the server follows, so the screen can change before the server answers. */
export function applyOp(d: Data, op: Op, by: string): Data {
  const { t, id, gone, ...set } = op, key = WHERE[t], rows = (d[key] ?? []) as { id: string }[];
  const next = gone ? rows.filter((r) => r.id !== id)
    : rows.some((r) => r.id === id) ? rows.map((r) => (r.id === id ? { ...r, ...set } : r))
    : makes(op) ? [...rows, { ...BLANK[t], ...set, id, by }] : rows;
  return { ...d, [key]: next };
}
