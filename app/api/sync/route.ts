import { after } from "next/server";
import { db } from "@/lib/db";
import { plan, wake, watches } from "@/lib/jobs";
import { applyOps, opsSchema, readAll, version, type Query } from "@/lib/store";
import type { Op } from "@/lib/types";
import { who, type Who } from "@/lib/who";

const no = (status: number, body: object = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const all = async (q: Query, me: Who) => no(200, { ...(await readAll(q)), me: { id: me.id, name: me.name }, people: (process.env.FAMILY_PEOPLE ?? "").split(",").map((s) => s.trim().slice(0, 40)).filter(Boolean).slice(0, 8) });

/** Work that must not keep a phone waiting, or fail its request. */
const then = (...jobs: (() => Promise<unknown>)[]) => after(async () => { for (const j of jobs) await j().catch((e) => console.error("after", (e as Error).message)); });

async function family() {
  const me = await who();
  if (!me) return { stop: no(401) };
  if (!me.ok) return { stop: no(403, { email: me.email }) };
  return { me };
}

export async function GET(req: Request) {
  const { me, stop } = await family();
  if (stop) return stop;
  const q: Query = (s, p) => db().query(s, p);
  then(wake, watches);
  return new URL(req.url).searchParams.get("v") === String(await version(q)) ? no(200, { same: true }) : all(q, me);
}

export async function POST(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  if ((site && site !== "same-origin") || !req.headers.get("content-type")?.startsWith("application/json")) return no(403);
  const { me, stop } = await family();
  if (stop) return stop;
  const body = opsSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return no(400);
  const c = await db().connect(), q: Query = (s, p) => c.query(s, p);
  try {
    await q("begin");
    await applyOps(q, body.data.ops as Op[], me.name);
    await q("commit");
    const kinds = new Set(body.data.ops.map((o) => o.t));
    if (kinds.has("event")) then(plan);
    if (kinds.has("session") || kinds.has("goal")) then(() => watches(true));
    return await all(q, me);
  } catch (e) {
    await q("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
