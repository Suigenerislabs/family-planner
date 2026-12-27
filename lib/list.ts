import { z } from "zod";
import type { Item, Often, Op } from "./types.ts";

export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;

const text = (max: number) => z.string().trim().max(max);
export const opsSchema = z.object({
  ops: z.array(z.strictObject({
    id: z.uuid(), name: text(120).min(1).optional(), qty: text(40).optional(), cat: text(20).optional(),
    done: z.boolean().optional(), gone: z.boolean().optional(),
  })).min(1).max(100),
});

export async function version(q: Query): Promise<number> {
  return Number((await q("select v from list_version")).rows[0].v);
}

export async function readList(q: Query): Promise<{ v: number; items: Item[]; often: Often[] }> {
  const v = await version(q);   // read first: a change that lands in between is simply fetched again
  const { rows: items } = await q("select id, name, qty, cat, added_by as by, done_at is not null as done from items where gone_at is null order by created_at, id limit 500");
  const { rows: often } = await q("select (array_agg(name order by created_at desc))[1] as name, (array_agg(cat order by created_at desc))[1] as cat from items group by lower(name) order by count(*) desc, max(created_at) desc limit 60");
  return { v, items, often };
}

/** Call inside a transaction. Sending the same changes twice gives the same list. */
export async function applyOps(q: Query, ops: Op[], by: string) {
  await q("update list_version set v = v + 1");   // also makes two phones take turns
  for (const o of ops) {
    if (o.name) await q("insert into items (id, name, added_by) values ($1, $2, $3) on conflict (id) do nothing", [o.id, o.name, by]);
    await q(
      `update items set name = coalesce($2, name), qty = coalesce($3, qty), cat = coalesce($4, cat),
         done_at = case when $5::boolean is null then done_at when $5 then coalesce(done_at, now()) end,
         gone_at = case when $6::boolean is null then gone_at when $6 then coalesce(gone_at, now()) end
       where id = $1`,
      [o.id, o.name ?? null, o.qty ?? null, o.cat ?? null, o.done ?? null, o.gone ?? null],
    );
  }
}
