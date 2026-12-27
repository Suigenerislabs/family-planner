import { db } from "@/lib/db";
import { applyOps, opsSchema, readList, version, type Query } from "@/lib/list";
import { who } from "@/lib/who";

const no = (status: number, body: object = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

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
  if (new URL(req.url).searchParams.get("v") === String(await version(q))) return no(200, { same: true });
  return no(200, { ...(await readList(q)), me: { id: me.id, name: me.name } });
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
    await applyOps(q, body.data.ops, me.name);
    await q("commit");
    return no(200, { ...(await readList(q)), me: { id: me.id, name: me.name } });
  } catch (e) {
    await q("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
