import { getVercelOidcToken } from "@vercel/oidc";
import { z } from "zod";
import { page } from "@/lib/page";
import { readRecipe } from "@/lib/read";
import { fromPage, pageText, type Found } from "@/lib/recipe";
import { who } from "@/lib/who";

export const maxDuration = 60;
const no = (status: number, why = "") => Response.json({ why }, { status, headers: { "Cache-Control": "no-store" } });
const yes = (f: Found) => Response.json(f, { headers: { "Cache-Control": "no-store" } });
const MOST = 4_200_000;   // Vercel takes 4.5 MB; the phone makes photos smaller first
const body = z.union([z.strictObject({ url: z.url({ protocol: /^https?$/ }).max(2000) }), z.strictObject({ text: z.string().min(10).max(20_000) }), z.strictObject({ photos: z.array(z.string().regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/)).min(1).max(4) })]);

/** Reads the recipe behind a link, in photos or in copied text. It saves nothing: the phone shows it first. */
export async function POST(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  if ((site && site !== "same-origin") || !req.headers.get("content-type")?.startsWith("application/json")) return no(403);
  const me = await who();
  if (!me?.ok) return no(me ? 403 : 401);
  if (Number(req.headers.get("content-length") ?? 0) > MOST) return no(413);
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return no(400);
  let text = "", note = "";
  if ("url" in b.data) {
    note = b.data.url;
    try { const p = await page(note), got = fromPage(p.html, note); if (got.lines && got.steps) return yes(got); text = pageText(p.html); }
    catch (e) { console.warn("recipe page", URL.parse(note)?.hostname, (e as Error).message); return no(422, "page"); }
  }
  try { return yes(await readRecipe("photos" in b.data ? { photos: b.data.photos } : { text: "text" in b.data ? b.data.text : text }, await getVercelOidcToken(), note)); }
  catch (e) { console.error("recipe reader", (e as Error).message); return no(503, "reader"); }
}
