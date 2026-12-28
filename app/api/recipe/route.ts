import { page } from "@/lib/page";
import { fromPage } from "@/lib/recipe";
import { who } from "@/lib/who";

const no = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

/** Reads the recipe behind a link. It saves nothing: the phone shows it first. */
export async function POST(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  if ((site && site !== "same-origin") || !req.headers.get("content-type")?.startsWith("application/json")) return no(403);
  const me = await who();
  if (!me?.ok) return no(me ? 403 : 401);
  const url = (await req.json().catch(() => null))?.url;
  if (typeof url !== "string" || url.length > 2000 || !URL.canParse(url)) return no(400);
  try { const p = await page(url); return Response.json(fromPage(p.html, url), { headers: { "Cache-Control": "no-store" } }); }
  catch (e) { console.warn("recipe page", (e as Error).message); return no(422); }
}
