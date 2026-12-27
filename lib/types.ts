export type Item = { id: string; name: string; qty: string; cat: string; by: string; done: boolean };
export type Rep = "" | "day" | "week" | "month" | "year";
export type Event = { id: string; name: string; day: string; time: string | null; mins: number; who: string; rep: Rep; until: string | null; skip: string[]; note: string; by: string };
export type Todo = { id: string; name: string; day: string | null; who: string; on: string | null; by: string };   // `on` is the day it was done
export type Often = { name: string; cat: string };
export type Data = { items: Item[]; events: Event[]; todos: Todo[] };
export type State = Data & { v: number; me: { id: string; name: string }; people: string[]; often: Often[] };

/** One change to one thing. With a name (and a day, for an event) it also creates the thing if it is missing. */
type Change<T, K extends string> = { t: K; id: string; gone?: boolean } & Partial<Omit<T, "id" | "by">>;
export type Op = Change<Item, "item"> | Change<Event, "event"> | Change<Todo, "todo">;

const BLANK = {
  item: { qty: "", cat: "other", done: false },
  event: { time: null, mins: 60, who: "", rep: "", until: null, skip: [], note: "" },
  todo: { day: null, who: "", on: null },
};
const WHERE = { item: "items", event: "events", todo: "todos" } as const;

/** The same rule the server follows, so the screen can change before the server answers. */
export function applyOp(d: Data, op: Op, by: string): Data {
  const { t, id, gone, ...set } = op, key = WHERE[t], rows = d[key] as { id: string }[];
  const next = gone ? rows.filter((r) => r.id !== id)
    : rows.some((r) => r.id === id) ? rows.map((r) => (r.id === id ? { ...r, ...set } : r))
    : op.name && (t !== "event" || op.day) ? [...rows, { ...BLANK[t], ...set, id, by }] : rows;
  return { ...d, [key]: next };
}
