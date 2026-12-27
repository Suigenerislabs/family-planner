import { db } from "@/lib/db";
import { wake, watches } from "@/lib/jobs";
import { save, then } from "@/lib/save";
import { opsSchema, readAll, version, type Query } from "@/lib/store";
import type { Op } from "@/lib/types";
import { family as people, who, type Who } from "@/lib/who";

const no = (status: number, body: object = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const all = async (q: Query, me: Who) => no(200, { ...(await readAll(q)), me: { id: me.id, name: me.name }, people: people() });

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
  await save(body.data.ops as Op[], me.name);
  return all((s, p) => db().query(s, p), me);
}
