import { z } from "zod";
import type { Data, Often, Op } from "./types.ts";

export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;

const text = (max: number) => z.string().trim().max(max);
const day = z.iso.date(), id = z.uuid(), name = text(120).min(1).optional(), gone = z.boolean().optional();
export const opsSchema = z.object({
  ops: z.array(z.discriminatedUnion("t", [
    z.strictObject({ t: z.literal("item"), id, name, gone, qty: text(40).optional(), cat: text(20).optional(), done: z.boolean().optional() }),
    z.strictObject({
      t: z.literal("event"), id, name, gone, day: day.optional(), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(), mins: z.number().int().min(5).max(1440).optional(),
      who: text(40).optional(), rep: z.enum(["", "day", "week", "month", "year"]).optional(), until: day.nullable().optional(), skip: z.array(day).max(400).optional(), note: text(500).optional(),
    }),
    z.strictObject({ t: z.literal("todo"), id, name, gone, day: day.nullable().optional(), who: text(40).optional(), on: day.nullable().optional() }),
  ])).min(1).max(100),
});

// The only tables and columns a change can reach. Column names never come from the request.
const TABLES = {
  item: { table: "items", cols: { name: "name", qty: "qty", cat: "cat" } },
  event: { table: "events", cols: { name: "name", day: "day", time: "at", mins: "mins", who: "who", rep: "rep", until: "until", skip: "skip", note: "note" } },
  todo: { table: "todos", cols: { name: "name", day: "day", who: "who", on: "done_on" } },
} as const;

export async function version(q: Query): Promise<number> {
  return Number((await q("select v from list_version")).rows[0].v);
}

export async function readAll(q: Query): Promise<Data & { v: number; often: Often[] }> {
  const v = await version(q);   // read first: a change that lands in between is simply fetched again
  const { rows: items } = await q("select id, name, qty, cat, added_by as by, done_at is not null as done from items where gone_at is null order by created_at, id limit 500");
  const { rows: often } = await q("select (array_agg(name order by created_at desc))[1] as name, (array_agg(cat order by created_at desc))[1] as cat from items group by lower(name) order by count(*) desc, max(created_at) desc limit 60");
  const { rows: events } = await q(`select id, name, to_char(day, 'YYYY-MM-DD') as day, to_char(at, 'HH24:MI') as time, mins, who, rep, to_char(until, 'YYYY-MM-DD') as until, skip, note, added_by as by
    from events where gone_at is null and (day > current_date - 100 or (rep <> '' and (until is null or until > current_date - 100))) order by day, at nulls first, id limit 2000`);
  const { rows: todos } = await q(`select id, name, to_char(day, 'YYYY-MM-DD') as day, who, to_char(done_on, 'YYYY-MM-DD') as "on", added_by as by
    from todos where gone_at is null and (done_on is null or done_on > current_date - 7) order by created_at, id limit 500`);
  return { v, items, events, todos, often };
}

/** Call inside a transaction. Sending the same changes twice gives the same result. */
export async function applyOps(q: Query, ops: Op[], by: string) {
  await q("update list_version set v = v + 1");   // also makes two phones take turns
  for (const op of ops) {
    const { table, cols } = TABLES[op.t], set: [string, unknown][] = [];
    for (const [key, col] of Object.entries(cols)) { const val = (op as Record<string, unknown>)[key]; if (val !== undefined) set.push([col, val]); }
    if (op.name && (op.t !== "event" || op.day)) {
      const all: [string, unknown][] = [["id", op.id], ["added_by", by], ...set];
      await q(`insert into ${table} (${all.map((a) => a[0]).join(", ")}) values (${all.map((_, i) => `$${i + 1}`).join(", ")}) on conflict (id) do nothing`, all.map((a) => a[1]));
    }
    const sets = set.map(([col], i) => `${col} = $${i + 2}`);
    if (op.t === "item" && op.done !== undefined) sets.push(op.done ? "done_at = coalesce(done_at, now())" : "done_at = null");
    if (op.gone !== undefined) sets.push(op.gone ? "gone_at = coalesce(gone_at, now())" : "gone_at = null");
    if (sets.length) await q(`update ${table} set ${sets.join(", ")} where id = $1`, [op.id, ...set.map((s) => s[1])]);
  }
}
