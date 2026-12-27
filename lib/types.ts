import type { Kind } from "./plan.ts";

export type Item = { id: string; name: string; qty: string; cat: string; by: string; done: boolean };
export type Rep = "" | "day" | "week" | "month" | "year";
export type Event = { id: string; name: string; day: string; time: string | null; mins: number; who: string; rep: Rep; until: string | null; skip: string[]; note: string; remind: number | null; by: string };
export type Todo = { id: string; name: string; day: string | null; who: string; on: string | null; by: string };   // `on` is the day it was done
export type Goal = { id: string; who: string; name: string; day: string; km: number; by: string };
export type Session = { id: string; goal: string | null; who: string; day: string; time: string | null; kind: Kind; km: number; mins: number; note: string; on: string | null; felt: number | null; said: string; ran: number | null; by: string };   // `ran` comes from the watch
export type Often = { name: string; cat: string };
export type Data = { items: Item[]; events: Event[]; todos: Todo[]; goals: Goal[]; sessions: Session[] };
export type State = Data & { v: number; me: { id: string; name: string }; people: string[]; often: Often[]; onWatch: string[]; watch: { who: string; error: string }[] };

type Change<T, K extends string> = { t: K; id: string; gone?: boolean } & Partial<Omit<T, "id" | "by" | "ran">>;
/** One change to one thing. With everything in NEED it also creates the thing if it is missing. */
export type Op = Change<Item, "item"> | Change<Event, "event"> | Change<Todo, "todo"> | Change<Goal, "goal"> | Change<Session, "session">;

export const NEED = { item: ["name"], event: ["name", "day"], todo: ["name"], goal: ["name", "day"], session: ["kind", "day"] } as const;
export const makes = (op: Op) => NEED[op.t].every((k) => (op as Record<string, unknown>)[k]);
const BLANK = {
  item: { qty: "", cat: "other", done: false },
  event: { time: null, mins: 60, who: "", rep: "", until: null, skip: [], note: "", remind: null },
  todo: { day: null, who: "", on: null },
  goal: { who: "", km: 0 },
  session: { goal: null, who: "", time: null, km: 0, mins: 0, note: "", on: null, felt: null, said: "", ran: null },
};
const WHERE = { item: "items", event: "events", todo: "todos", goal: "goals", session: "sessions" } as const;
export const EMPTY: Data = { items: [], events: [], todos: [], goals: [], sessions: [] };

/** The same rule the server follows, so the screen can change before the server answers. */
export function applyOp(d: Data, op: Op, by: string): Data {
  const { t, id, gone, ...set } = op, key = WHERE[t], rows = (d[key] ?? []) as { id: string }[];
  const next = gone ? rows.filter((r) => r.id !== id)
    : rows.some((r) => r.id === id) ? rows.map((r) => (r.id === id ? { ...r, ...set } : r))
    : makes(op) ? [...rows, { ...BLANK[t], ...set, id, by }] : rows;
  return { ...d, [key]: next };
}
