import { z } from "zod";
import { bits } from "./habits.ts";
import { makes, type Data, type Op, type State } from "./types.ts";

export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;

const text = (max: number) => z.string().trim().max(max);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(), km = z.number().min(0).max(400).multipleOf(0.1).optional();
const rep = z.enum(["", "day", "week", "month", "year"]).optional(), remind = z.number().int().min(0).max(10080).nullable().optional();
const list = z.array(z.strictObject({ item: z.uuid(), qty: text(40), made: z.boolean() })).max(80).optional();
const day = z.iso.date(), id = z.uuid(), name = text(120).min(1).optional(), gone = z.boolean().optional();
export const opsSchema = z.object({
  ops: z.array(z.discriminatedUnion("t", [
    z.strictObject({ t: z.literal("item"), id, name, gone, qty: text(40).optional(), cat: text(20).optional(), done: z.boolean().optional() }),
    z.strictObject({
      t: z.literal("event"), id, name, gone, day: day.optional(), time, mins: z.number().int().min(5).max(1440).optional(),
      who: text(40).optional(), rep, until: day.nullable().optional(), skip: z.array(day).max(400).optional(), note: text(500).optional(), place: text(200).optional(), remind,
    }),
    z.strictObject({ t: z.literal("todo"), id, name, gone, day: day.nullable().optional(), time, rep, remind, who: text(40).optional(), on: day.nullable().optional(), mine: z.boolean().optional(), prio: z.number().int().min(-1).max(1).optional(), must: z.boolean().optional() }),
    z.strictObject({ t: z.literal("goal"), id, name, gone, day: day.optional(), who: text(40).optional(), km }),
    z.strictObject({
      t: z.literal("session"), id, gone, goal: z.uuid().nullable().optional(), who: text(40).optional(), day: day.optional(), time, km, kind: z.enum(["easy", "steady", "long", "strength", "cross", "walk", "race"]).optional(),
      mins: z.number().int().min(0).max(1440).optional(), note: text(500).optional(), on: day.nullable().optional(), felt: z.number().int().min(1).max(5).nullable().optional(), said: text(500).optional(),
    }),
    z.strictObject({ t: z.literal("habit"), id, name, gone, who: text(40).optional(), day: day.optional(), mine: z.boolean().optional() }),
    z.strictObject({ t: z.literal("mark"), id, gone, habit: z.uuid().optional(), day: day.optional() }),
    z.strictObject({ t: z.literal("jar"), id, name, gone, goal: z.number().int().min(1).max(1e8).optional(), due: day.nullable().optional(), kind: z.enum(["trip", "home", "car", "child", "rainy", "other"]).optional() }),
    z.strictObject({ t: z.literal("recipe"), id, name, gone, lines: text(4000).optional(), steps: text(8000).optional(), serves: z.number().int().min(1).max(100).nullable().optional(), note: text(4000).optional(), list }),
    z.strictObject({ t: z.literal("meal"), id, name, gone, day: day.optional(), slot: z.enum(["breakfast", "lunch", "dinner"]).optional(), recipe: z.uuid().nullable().optional(), who: text(40).optional(), shopped: z.boolean().optional(), leftover: z.boolean().optional(), list }),
    z.strictObject({ t: z.literal("put"), id, gone, jar: z.uuid().optional(), amount: z.number().int().min(-1e8).max(1e8).refine((n) => n !== 0).optional(), day: day.optional() }),
  ])).min(1).max(100),
});

// The only tables and columns a change can reach. Column names never come from the request.
const TABLES = {
  item: { table: "items", cols: { name: "name", qty: "qty", cat: "cat" } },
  event: { table: "events", cols: { name: "name", day: "day", time: "at", mins: "mins", who: "who", rep: "rep", until: "until", skip: "skip", note: "note", place: "place", remind: "remind" } },
  todo: { table: "todos", cols: { name: "name", day: "day", time: "at", who: "who", rep: "rep", remind: "remind", on: "done_on", prio: "prio" } },
  goal: { table: "goals", cols: { name: "name", day: "day", who: "who", km: "km" } },
  session: { table: "sessions", cols: { goal: "goal", who: "who", day: "day", time: "at", kind: "kind", km: "km", mins: "mins", note: "note", on: "done_on", felt: "felt", said: "said" } },
  habit: { table: "habits", cols: { name: "name", who: "who", day: "day" } },
  mark: { table: "marks", cols: { habit: "habit", day: "day" } },
  jar: { table: "jars", cols: { name: "name", goal: "goal", due: "due", kind: "kind" } },
  recipe: { table: "recipes", cols: { name: "name", lines: "lines", steps: "steps", serves: "serves", note: "note", list: "list" } },
  meal: { table: "meals", cols: { name: "name", day: "day", slot: "slot", recipe: "recipe", who: "who", shopped: "shopped", leftover: "leftover", list: "list" } },
  put: { table: "puts", cols: { jar: "jar", amount: "amount", day: "day" } },
} as const;

export async function version(q: Query): Promise<number> {
  return Number((await q("select v from list_version")).rows[0].v);
}

export type Me = { id: string; name: string };
const NONE = "?";   // before an account was known, a first name stood in for it
const owners = (me: Me) => ["", me.id || NONE + me.name.toLowerCase(), NONE + me.name.toLowerCase()];
/** Whether a person may see a thing. The one rule for what is private. */
export const canSee = (owner: string | undefined, me: Me) => owners(me).includes(owner ?? "");

/** Everything one person may see. "everyone" is for the server's own work, and must never be sent to a phone. */
export async function readAll(q: Query, me: Me | "everyone"): Promise<Data & Pick<State, "v" | "picture" | "past" | "often" | "onWatch" | "watch">> {
  const own = me === "everyone" ? [] : [owners(me)], mine = (col: string) => (me === "everyone" ? "true" : `${col} = any($1::text[])`);
  const marked = me === "everyone" ? "true" : "not exists (select 1 from habits h where h.id = marks.habit and not (h.owner = any($1::text[])))";
  const v = await version(q);   // read first: a change that lands in between is simply fetched again
  const { rows: items } = await q("select id, name, qty, cat, added_by as by, done_at is not null as done from items where gone_at is null order by created_at, id limit 500");
  const { rows: often } = await q("select (array_agg(name order by created_at desc))[1] as name, (array_agg(cat order by created_at desc))[1] as cat from items group by lower(name) order by count(*) desc, max(created_at) desc limit 60");
  const { rows: events } = await q(`select id, name, to_char(day, 'YYYY-MM-DD') as day, to_char(at, 'HH24:MI') as time, mins, who, rep, to_char(until, 'YYYY-MM-DD') as until, skip, note, place, remind, added_by as by
    from events where gone_at is null and (day > current_date - 100 or (rep <> '' and (until is null or until > current_date - 100))) order by day, at nulls first, id limit 2000`);
  const { rows: todos } = await q(`select id, name, to_char(day, 'YYYY-MM-DD') as day, to_char(at, 'HH24:MI') as time, who, rep, remind, to_char(done_on, 'YYYY-MM-DD') as "on", owner <> '' as mine, prio${me === "everyone" ? ", owner" : ""}, added_by as by
    from todos where gone_at is null and (done_on is null or done_on > current_date - 7) and ${mine("owner")} order by created_at, id limit 500`, own);
  const { rows: goals } = await q("select id, who, name, to_char(day, 'YYYY-MM-DD') as day, km::float8 as km, added_by as by from goals where gone_at is null and day > current_date - 30 order by day, id limit 20");
  const { rows: sessions } = await q(`select id, goal, who, to_char(day, 'YYYY-MM-DD') as day, to_char(at, 'HH24:MI') as time, kind, km::float8 as km, mins, note, to_char(done_on, 'YYYY-MM-DD') as "on", felt, said, ran::float8 as ran, added_by as by
    from sessions where gone_at is null and day > current_date - 200 order by day, id limit 1500`);
  const { rows: habits } = await q(`select id, name, who, to_char(day, 'YYYY-MM-DD') as day, owner <> '' as mine, added_by as by from habits where gone_at is null and ${mine("owner")} order by created_at, id limit 60`, own);
  const { rows: marks } = await q(`select id, habit, to_char(day, 'YYYY-MM-DD') as day, added_by as by from marks where gone_at is null and day >= current_date - 60 and ${marked} order by day, id limit 4000`, own);
  const { rows: jars } = await q("select id, name, goal, to_char(due, 'YYYY-MM-DD') as due, kind, added_by as by from jars where gone_at is null order by created_at, id limit 20");
  const { rows: puts } = await q("select p.id, p.jar, p.amount, to_char(p.day, 'YYYY-MM-DD') as day, p.added_by as by from puts p where p.gone_at is null order by p.day, p.created_at, p.id limit 5000");
  const { rows: recipes } = await q("select id, name, lines, steps, serves, note, list, added_by as by from recipes where gone_at is null order by created_at, id limit 400");
  const { rows: meals } = await q("select id, name, to_char(day, 'YYYY-MM-DD') as day, slot, recipe, who, shopped, leftover, list, added_by as by from meals where gone_at is null and day > current_date - 60 order by day, created_at, id limit 1000");
  // Older days travel as one short string each, so a year of ticks stays small.
  const [{ from }] = (await q("select to_char(current_date - 370, 'YYYY-MM-DD') as from")).rows;
  const { rows: old } = await q(`select 'h:' || habit as key, array_agg(distinct to_char(day, 'YYYY-MM-DD')) as days from marks where gone_at is null and day < current_date - 60 and day >= current_date - 370 and ${marked} group by habit
    union all select 'r:' || who, array_agg(distinct to_char(day, 'YYYY-MM-DD')) from sessions where gone_at is null and done_on is not null and day <= current_date - 200 and day >= current_date - 370 group by who`, own);
  const past = { from, of: Object.fromEntries(old.map((o) => [o.key, bits(o.days, from, 370)])) };
  const picture = (await q("select (extract(epoch from at) * 1000)::bigint::text as at from pictures where name = 'family'")).rows[0]?.at ?? null;
  const { rows: sent } = await q("select session from watch_sent");
  const { rows: watch } = await q("select who, error from watch_state order by who");
  return { v, items, events, todos, goals, sessions, habits, marks, jars, puts, recipes, meals, picture, past, often, onWatch: sent.map((r) => r.session), watch };
}

/** Call inside a transaction. Sending the same changes twice gives the same result. `user` is the account behind the name. Someone else's private things cannot be changed. */
export async function applyOps(q: Query, ops: Op[], by: string, user = "") {
  const sees = owners({ id: user, name: by }), self = sees[1];
  await q("update list_version set v = v + 1");   // also makes two phones take turns
  for (const op of ops) {
    if (op.t === "mark" && (await q("select 1 from habits h where h.id = coalesce($1::uuid, (select habit from marks where id = $2)) and not (h.owner = any($3::text[]))", [op.habit ?? null, op.id, sees])).rows.length) continue;
    const { table, cols } = TABLES[op.t], set: [string, unknown][] = [];
    for (const [key, col] of Object.entries(cols)) { const val = (op as Record<string, unknown>)[key]; if (val !== undefined) set.push([col, key === "list" ? JSON.stringify(val) : val]); }
    if (op.t === "todo" && "must" in op && op.prio === undefined) set.push(["prio", op.must ? 1 : 0]);   // from a phone that has not been opened since 28 December 2026
    if (makes(op)) {
      const all: [string, unknown][] = [["id", op.id], ["added_by", by], ...set, ...("mine" in op && op.mine ? [["owner", self] as [string, unknown]] : [])];
      await q(`insert into ${table} (${all.map((a) => a[0]).join(", ")}) values (${all.map((_, i) => `$${i + 1}`).join(", ")}) on conflict (id) do nothing`, all.map((a) => a[1]));
    }
    const sets = set.map(([col], i) => `${col} = $${i + 2}`);
    if (op.t === "item" && op.done !== undefined) sets.push(op.done ? "done_at = coalesce(done_at, now())" : "done_at = null");
    if (op.gone !== undefined) sets.push(op.gone ? "gone_at = coalesce(gone_at, now())" : "gone_at = null");
    const args: unknown[] = [op.id, ...set.map((s) => s[1])], $ = (v: unknown) => `$${args.push(v)}`;
    if (op.t !== "todo" && op.t !== "habit") { if (sets.length) await q(`update ${table} set ${sets.join(", ")} where id = $1`, args); continue; }
    if (op.mine === false) sets.push("owner = ''"); else if (op.mine) sets.push(`owner = case when owner = '' and added_by <> ${$(by)} then '' else ${$(self)} end`);   // nobody can hide what someone else shared
    if (sets.length) await q(`update ${table} set ${sets.join(", ")} where id = $1 and owner = any(${$(sees)}::text[])`, args);
  }
}

/** All a helper gets: the shopping list, and what is often bought. Nothing else is even read. */
export async function readList(q: Query): Promise<Pick<State, "v" | "items" | "often">> {
  const v = await version(q);
  const { rows: items } = await q("select id, name, qty, cat, added_by as by, done_at is not null as done from items where gone_at is null and done_at is null order by created_at, id limit 500");
  const { rows: often } = await q("select (array_agg(name order by created_at desc))[1] as name, (array_agg(cat order by created_at desc))[1] as cat from items group by lower(name) order by count(*) desc, max(created_at) desc limit 60");
  return { v, items, often };
}
/** A helper may add things, and change or take off what they added themselves. Call inside the same transaction as applyOps. */
export async function helperMay(q: Query, ops: Op[], by: string): Promise<boolean> {
  if (ops.some((o) => o.t !== "item" || o.done)) return false;
  const { rows } = await q("select added_by from items where id = any($1::uuid[]) for update", [ops.map((o) => o.id)]);
  return rows.every((r) => r.added_by === by);
}
