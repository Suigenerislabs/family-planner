import { z } from "zod";
import { db } from "@/lib/db";
import { notify, pushKeys, wake } from "@/lib/jobs";
import { who } from "@/lib/who";
import { words } from "@/lib/words";

const no = (status: number, body: object = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
// Only the real notification services, so this can never be pointed at another address.
const HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
const endpoint = z.url().max(1000).refine((u) => { const x = new URL(u); return x.protocol === "https:" && !x.port && HOSTS.test(x.hostname); });
const add = z.strictObject({ endpoint, lang: z.enum(["en", "af"]), keys: z.strictObject({ p256dh: z.string().max(200), auth: z.string().max(60) }) });
const own = (req: Request) => { const s = req.headers.get("sec-fetch-site"); return (!s || s === "same-origin") && !!req.headers.get("content-type")?.startsWith("application/json"); };

export async function GET() {
  const me = await who();
  return me?.ok ? no(200, { key: (await pushKeys()).publicKey }) : no(me ? 403 : 401);
}
export async function POST(req: Request) {
  if (!own(req)) return no(403);
  const me = await who();
  if (!me?.ok) return no(me ? 403 : 401);
  const b = add.safeParse(await req.json().catch(() => null));
  if (!b.success) return no(400);
  const { endpoint, lang, keys } = b.data, t = words[lang];
  await db().query("insert into devices (endpoint, user_id, name, lang, keys) values ($1, $2, $3, $4, $5) on conflict (endpoint) do update set user_id = $2, name = $3, lang = $4, keys = $5", [endpoint, me.id, me.name, lang, JSON.stringify(keys)]);
  try { await notify({ endpoint, lang, name: me.name, keys }, { title: t.remindOn, body: t.remindOnMore, url: "/", tag: "hello" }); } catch { return no(502); }
  await wake().catch((e) => console.error("wake", (e as Error).message));
  return no(200);
}
export async function DELETE(req: Request) {
  if (!own(req)) return no(403);
  const me = await who();
  if (!me?.ok) return no(me ? 403 : 401);
  const b = z.strictObject({ endpoint }).safeParse(await req.json().catch(() => null));
  if (!b.success) return no(400);
  await db().query("delete from devices where endpoint = $1 and user_id = $2", [b.data.endpoint, me.id]);
  return no(200);
}
