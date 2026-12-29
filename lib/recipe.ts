// Turns a web page, or a recipe copied from anywhere, into a name, ingredients and a method. No AI here: `lib/read.ts` is for what this cannot read.
export type Found = { name: string; lines: string; steps: string; serves: number | null; note: string };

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
/** "4 servings", "Serves 4-6" and "4" are all four. */
export const servings = (v: unknown): number | null => { for (const x of list(v)) { const n = +(String(x).match(/\d+/)?.[0] ?? 0); if (n >= 1 && n <= 100) return n; } return null; };
/** One step on each line, without the numbers: the app counts them. */
const step = (l: string) => l.replace(/^\s*(?:(?:step|stap)\s*)?\d+\s*[.):]\s*/i, "").trim();
/** A method as separate steps. One long paragraph is cut at its sentences. */
export function stepList(text: string): string[] {
  const all = text.split("\n").map(step).filter(Boolean);
  return all.length > 2 ? all : all.flatMap((s) => (s.length > 160 ? s.split(/(?<=[^\s.]{2}[.!?])\s+(?=\p{Lu})/u) : [s]));
}
/** The method as it stands in the form: numbered, with space between. `stepList` reads it back. */
export const numbered = (text: string) => { let n = 0; return stepList(text).map((s) => (/:$/.test(s) ? s : `${++n}. ${s}`)).join("\n\n"); };
export const wrap = (name: string, lines: string[], steps: string[], serves: number | null, note: string): Found => ({ name: name.slice(0, 120).trim(), lines: lines.map((l) => l.slice(0, 200)).slice(0, 80).join("\n").slice(0, 4000).trim(), steps: stepList(steps.join("\n")).join("\n").slice(0, 8000).trim(), serves, note: note.slice(0, 2000).trim() });

/** Nearly every recipe site describes its recipe in the page for search engines. */
export function fromPage(html: string, url: string): Found {
  const meta = (p: string) => { const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]*>`, "i"))?.[0]; return flat(tag?.match(/content=(?:"([^"]*)"|'([^']*)')/i)?.slice(1).find(Boolean)); };
  const title = meta("og:title") || flat(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  for (const [, raw] of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown; try { data = JSON.parse(raw.trim().replace(/[\u0000-\u001f]+/g, " ")); } catch { continue; }
    const r = find(data), lines = list(r?.recipeIngredient ?? r?.ingredients).map(flat).filter(Boolean);
    if (r && lines.length) return wrap(flat(r.name) || title, lines, steps(r.recipeInstructions), servings(r.recipeYield), url);
  }
  const marked = [...html.matchAll(/<(\w+)[^>]+itemprop=["'](?:recipeIngredient|ingredients)["'][^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => flat(m[2])).filter(Boolean);
  return wrap(title, marked, [], null, url);
}
/** What a person would read on the page, for when it does not describe its recipe. */
export function pageText(html: string): string {
  const meta = [...html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:title|og:description|description)["'][^>]*>/gi)].map((m) => flat(m[0].match(/content=(?:"([^"]*)"|'([^']*)')/i)?.slice(1).find(Boolean)));
  const text = [...new Set(meta), clean(html.replace(/<!--[\s\S]*?-->|<(script|style|svg|nav|header|footer|noscript|iframe|form)\b[\s\S]*?<\/\1>/gi, " ").replace(/<(?:h\d|tr|section|article|ul|ol|div|p|li)\b[^>]*>/gi, "<br>"))].join("\n");
  const at = text.search(/\b(?:ingredients|bestanddele)\b/i);
  return text.slice(at > 15_000 ? at - 3000 : 0).slice(0, 25_000);
}

const HAS = /^\W*(ingredients?|bestanddele|what you(?:'|’)?ll need|what you need|you(?:'|’)?ll need|jy benodig|wat jy nodig het)\b[^\p{L}\d]*(?:\(.*\))?\W*$/iu, HOW = /^\W*(method|instructions?|directions?|steps|preparation|how to make(?: it)?|metode|bereiding|aanwysings|so maak jy)\b[^\p{L}\d]*$/iu;
const bare = (l: string) => l.replace(/^[\s\-–•*·▢□✔️✅●▪]+/u, "").trim();
const AMOUNT = /^(?:\d+(?:[.,/]\d+)?|[½¼¾⅓⅔⅛])\s*(?!\s*[.)])/, STEP = /^\d+\s*[.)]\s/;

const SERVES = /^\W*(?:serves|servings|makes|yields?|genoeg vir|lewer|porsies)\b\D{0,12}\d/i;
/** Text copied from a message or a post. */
export function fromText(text: string): Found {
  const url = text.match(/https?:\/\/\S+/)?.[0] ?? "", all = text.replace(/https?:\/\/\S+/g, "").split("\n").map((l) => l.trim()).filter((l) => l && !/^(#[\p{L}\d_]+\s*)+$/u.test(l)), serves = servings(all.find((l) => SERVES.test(l) && l.length < 40)), rows = all.filter((l) => !(SERVES.test(l) && l.length < 40));
  const a = rows.findIndex((l) => HAS.test(l)), b = rows.findIndex((l, i) => i > a && HOW.test(l));
  const name = (l?: string) => (l ?? "").replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").replace(/#[\p{L}\d_]+/gu, "").replace(/^(recipe|resep)\s*:\s*/i, "").replace(/\s+/g, " ").trim();
  if (a >= 0) return wrap(name(rows[a ? 0 : -1]), rows.slice(a + 1, b < 0 ? undefined : b).filter((l) => b >= 0 || !STEP.test(l)).map(bare).filter(Boolean), b < 0 ? rows.slice(a + 1).filter((l) => STEP.test(l)) : rows.slice(b + 1), serves, url);
  const is = (l: string) => !STEP.test(l) && l.length < 90 && (AMOUNT.test(bare(l)) || /^[\-–•*·▢□●▪]/u.test(l)), first = rows.length && !is(rows[0]) ? 1 : 0;
  return wrap(first ? name(rows[0]) : "", rows.slice(first).filter(is).map(bare), rows.slice(first).filter((l) => !is(l) && !HOW.test(l)), serves, url);
}
