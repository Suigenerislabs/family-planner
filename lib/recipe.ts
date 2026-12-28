// Turns a web page, or a recipe copied from anywhere, into a name, ingredients and a method. No AI.
export type Found = { name: string; lines: string; note: string };

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", frac12: "½", frac14: "¼", frac34: "¾", deg: "°", ndash: "–", mdash: "–", rsquo: "’", lsquo: "‘", eacute: "é", egrave: "è", ecirc: "ê", euml: "ë" };
const char = (n: number) => { try { return String.fromCodePoint(n); } catch { return ""; } };
const entities = (s: string) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+\d*));/gi, (all, d, h, n) => (d ? char(+d) : h ? char(parseInt(h, 16)) : NAMED[n.toLowerCase()] ?? all));
/** Some sites escape twice, and put tags inside their data. */
const clean = (s: unknown) => entities(entities(String(s ?? ""))).replace(/<(?:br|\/p|\/li|\/div)[^>]*>/gi, "\n").replace(/<[^>]+>/g, "").replace(/[^\S\n]+/g, " ").replace(/ *\n\s*/g, "\n").trim();
const flat = (s: unknown) => clean(s).replace(/\s+/g, " ");
const list = (v: unknown): any[] => (Array.isArray(v) ? v : v == null ? [] : [v]);

function find(v: any, deep = 0): any {
  if (!v || typeof v !== "object" || deep > 6) return null;
  if (Array.isArray(v)) { for (const x of v) { const r = find(x, deep + 1); if (r) return r; } return null; }
  if (list(v["@type"]).some((t) => /(^|\/)Recipe$/.test(String(t)))) return v;
  return find(v["@graph"], deep + 1) ?? find(v.mainEntity, deep + 1) ?? find(v.itemListElement, deep + 1);
}
const steps = (v: unknown, deep = 0): string[] => list(v).flatMap((s): string[] => {
  if (typeof s !== "object") return clean(s).split("\n");
  if (s.itemListElement && deep < 3) return [...(s.name ? [`${flat(s.name)}:`] : []), ...steps(s.itemListElement, deep + 1)];
  return [flat(s.text ?? s.name)];
}).filter(Boolean);
const wrap = (name: string, lines: string[], note: string): Found => ({ name: name.slice(0, 120).trim(), lines: lines.map((l) => l.slice(0, 200)).slice(0, 80).join("\n").slice(0, 4000).trim(), note: note.slice(0, 4000).trim() });

/** Nearly every recipe site describes its recipe in the page for search engines. */
export function fromPage(html: string, url: string): Found {
  const meta = (p: string) => { const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]*>`, "i"))?.[0]; return flat(tag?.match(/content=(?:"([^"]*)"|'([^']*)')/i)?.slice(1).find(Boolean)); };
  const title = meta("og:title") || flat(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  for (const [, raw] of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown; try { data = JSON.parse(raw.trim().replace(/[\u0000-\u001f]+/g, " ")); } catch { continue; }
    const r = find(data), lines = list(r?.recipeIngredient ?? r?.ingredients).map(flat).filter(Boolean);
    if (r && lines.length) { const serves = flat(list(r.recipeYield).at(-1)); return wrap(flat(r.name) || title, lines, [url, serves && (/^\d+$/.test(serves) ? `Serves ${serves}` : serves), ...steps(r.recipeInstructions)].filter(Boolean).join("\n")); }
  }
  const marked = [...html.matchAll(/<(\w+)[^>]+itemprop=["'](?:recipeIngredient|ingredients)["'][^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => flat(m[2])).filter(Boolean);
  return wrap(title, marked, url);
}

const HAS = /^\W*(ingredients?|bestanddele|what you(?:'|’)?ll need|what you need|you(?:'|’)?ll need|jy benodig|wat jy nodig het)\b[^\p{L}\d]*(?:\(.*\))?\W*$/iu, HOW = /^\W*(method|instructions?|directions?|steps|preparation|how to make(?: it)?|metode|bereiding|aanwysings|so maak jy)\b[^\p{L}\d]*$/iu;
const bare = (l: string) => l.replace(/^[\s\-–•*·▢□✔️✅●▪]+/u, "").trim();
const AMOUNT = /^(?:\d+(?:[.,/]\d+)?|[½¼¾⅓⅔⅛])\s*(?!\s*[.)])/, STEP = /^\d+\s*[.)]\s/;

/** Text copied from a message, a post or a photo. */
export function fromText(text: string): Found {
  const url = text.match(/https?:\/\/\S+/)?.[0] ?? "", rows = text.replace(/https?:\/\/\S+/g, "").split("\n").map((l) => l.trim()).filter((l) => l && !/^(#[\p{L}\d_]+\s*)+$/u.test(l));
  const a = rows.findIndex((l) => HAS.test(l)), b = rows.findIndex((l, i) => i > a && HOW.test(l));
  const name = (l?: string) => (l ?? "").replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").replace(/#[\p{L}\d_]+/gu, "").replace(/^(recipe|resep)\s*:\s*/i, "").replace(/\s+/g, " ").trim();
  if (a >= 0) return wrap(name(rows[a ? 0 : -1]), rows.slice(a + 1, b < 0 ? undefined : b).filter((l) => b >= 0 || !STEP.test(l)).map(bare).filter(Boolean), [url, ...rows.slice(1, a), ...(b < 0 ? rows.slice(a + 1).filter((l) => STEP.test(l)) : rows.slice(b + 1))].filter(Boolean).join("\n"));
  const is = (l: string) => !STEP.test(l) && l.length < 90 && (AMOUNT.test(bare(l)) || /^[\-–•*·▢□●▪]/u.test(l)), first = rows.length && !is(rows[0]) ? 1 : 0;
  return wrap(first ? name(rows[0]) : "", rows.slice(first).filter(is).map(bare), [url, ...rows.slice(first).filter((l) => !is(l))].filter(Boolean).join("\n"));
}
