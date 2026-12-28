import { db } from "@/lib/db";
import { wake, watches } from "@/lib/jobs";
import { save, then } from "@/lib/save";
import { helperMay, opsSchema, readAll, readList, version, type Query } from "@/lib/store";
import { EMPTY, type Op } from "@/lib/types";
import { family as people, who, type Who } from "@/lib/who";

const no = (status: number, body: object = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const all = async (q: Query, me: Who) => no(200, { ...(await readAll(q, { id: me.id, name: by(me) })), me: { id: me.id, name: me.name }, people: people() });

/** A helper's answer has the same shape, with everything but the list left empty. */
const list = async (q: Query, me: Who) => no(200, { ...EMPTY, ...(await readList(q)), picture: null, past: { from: "", of: {} }, onWatch: [], watch: [], me: { id: me.id, name: me.name }, people: [], helper: true });
const by = (me: Who) => (me.helper ? `+${me.name}`.slice(0, 60) : me.name.replace(/^\++/, ""));   // the plus marks a helper, and nobody else can carry one

async function family() {
  const me = await who();
  if (!me) return { stop: no(401) };
  if (!me.ok && !me.helper) return { stop: no(403, { email: me.email }) };
  return { me };
}

export async function GET(req: Request) {
  const { me, stop } = await family();
  if (stop) return stop;
  const q: Query = (s, p) => db().query(s, p);
  if (me.ok) then(wake, watches);
  return new URL(req.url).searchParams.get("v") === String(await version(q)) ? no(200, { same: true }) : me.ok ? all(q, me) : list(q, me);
}

export async function POST(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  if ((site && site !== "same-origin") || !req.headers.get("content-type")?.startsWith("application/json")) return no(403);
  const { me, stop } = await family();
  if (stop) return stop;
  const body = opsSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return no(400);
  const ops = body.data.ops as Op[], q: Query = (s, p) => db().query(s, p);
  if (me.ok) { await save(ops, by(me), undefined, me.id); return all(q, me); }
  return (await save(ops, by(me), (c) => helperMay(c, ops, by(me)), me.id)) ? list(q, me) : no(400);
}
