import { db } from "@/lib/db";
import { who } from "@/lib/who";

const no = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
const MOST = 1_600_000;   // the phone makes it smaller first

/** The address carries the time it was saved, so a phone can keep it for good. */
export async function GET() {
  const me = await who();
  if (!me?.ok) return no(me ? 403 : 401);
  const row = (await db().query("select data from pictures where name = 'family'")).rows[0];
  return row ? new Response(new Uint8Array(row.data), { headers: { "Content-Type": row.data[0] === 0x89 ? "image/png" : "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=31536000, immutable" } }) : no(404);
}
async function change(req: Request, work: () => Promise<number>) {
  const site = req.headers.get("sec-fetch-site");
  if ((site && site !== "same-origin") || !/^image\/(jpeg|png)$/.test(req.headers.get("content-type") ?? "")) return no(403);
  const me = await who();
  if (!me?.ok) return no(me ? 403 : 401);
  const status = await work();
  if (status === 204) await db().query("update list_version set v = v + 1");
  return no(status);
}
export const PUT = (req: Request) => change(req, async () => {
  if (Number(req.headers.get("content-length") ?? 0) > MOST) return 413;
  const b = Buffer.from(await req.arrayBuffer());
  if (b.length > MOST) return 413;
  if (b.length < 100 || !["ffd8ff", "89504e"].includes(b.toString("hex", 0, 3))) return 400;
  await db().query("insert into pictures (name, data) values ('family', $1) on conflict (name) do update set data = $1, at = clock_timestamp()", [b]);
  return 204;
});
export const DELETE = (req: Request) => change(req, async () => { await db().query("delete from pictures where name = 'family'"); return 204; });
