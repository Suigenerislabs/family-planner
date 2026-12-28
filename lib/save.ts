import "server-only";
import { after } from "next/server";
import { db } from "./db.ts";
import { plan, tell, watches } from "./jobs.ts";
import { watchFor } from "./news.ts";
import { applyOps, type Query } from "./store.ts";
import type { Op } from "./types.ts";

/** Work that must not keep anyone waiting, or fail their request. */
export const then = (...jobs: (() => Promise<unknown>)[]) => after(async () => { for (const j of jobs) await j().catch((e) => console.error("after", (e as Error).message)); });

/** Saves changes together or not at all, then sees to reminders and watches, and tells the others. `user` is the account of whoever did it. */
export async function save(ops: Op[], by: string, may?: (q: Query) => Promise<boolean>, user = ""): Promise<boolean> {
  let news = false;
  const c = await db().connect(), q: Query = (s, p) => c.query(s, p);
  try { await q("begin"); if (may && !(await may(q))) { await q("rollback"); return false; } const added = await watchFor(q, ops, by, user); await applyOps(q, ops, by, user); news = await added(); await q("commit"); }
  catch (e) { await q("rollback").catch(() => {}); throw e; }
  finally { c.release(); }
  const kinds = new Set(ops.map((o) => o.t));
  if (kinds.has("event") || kinds.has("todo")) then(plan);
  if (kinds.has("session") || kinds.has("goal")) then(() => watches(true));
  if (news) then(() => tell(ops[0].id, by));
  return true;
}
