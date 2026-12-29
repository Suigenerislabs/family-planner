// Planning meals, and turning a week of them into one shopping list.
import { plus } from "./days.ts";
import { guessCat, parseLines } from "./groceries.ts";
import { applyOp, type Data, type Item, type Listed, type Meal, type Op, type Recipe, type Slot } from "./types.ts";

export const SLOTS: Slot[] = ["breakfast", "lunch", "dinner"];
export type Need = { name: string; qty: string; cat: string; have: boolean };   // have: on the list already, or always in the cupboard
const CUPBOARD = /^(salt|sout|pepper|peper|salt and pepper|sout en peper|oil|olie|olive oil|olyfolie|water)$/i;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const PREP = "(?:separated|chopped|diced|sliced|minced|grated|peeled|crushed|melted|softened|beaten|drained|rinsed|halved|quartered|cubed|shredded|deseeded|trimmed|washed|toasted|divided|cooked|thawed|gekap|gesny|gerasper|geskil|gesmelt|fyngemaak|gedreineer)", HOW = "(?:finely|roughly|freshly|thinly|coarsely|fyn|grof|dun|vars)";
const LATER = new RegExp(`,\\s*(?:${HOW}\\s+)?(?:${PREP}|to taste|to serve|for |optional|at room|plus extra|cut |na smaak|vir |opsioneel|in ).*$`, "i"), END = new RegExp(`\\s+(?:${HOW}\\s+)?${PREP}(?:\\s+(?:and|en)\\s+(?:${HOW}\\s+)?${PREP})?$`, "i"), START = new RegExp(`\\b${HOW}\\s+${PREP}\\s+`, "i");
const PARTS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 0.33, "⅔": 0.67, "⅛": 0.125 };
const LONG: [RegExp, string][] = [[/\b(?:grams?|gram|gr)\b/i, "g"], [/\b(?:kilograms?|kilos?)\b/i, "kg"], [/\b(?:millilit(?:re|er)s?|milliliter)\b/i, "ml"], [/\b(?:lit(?:re|er)s?)\b/i, "l"], [/\btablespoons?\b/i, "tbsp"], [/\bteaspoons?\b/i, "tsp"], [/\bounces?\b/i, "oz"], [/\bpounds?\b/i, "lb"]];

/** What to buy for a line from a recipe: "1 ½ cups (200 g) onion, finely chopped" is 1,5 cups of onion. */
function plain(line: string): string {
  let s = line.replace(/^[\s\-–•*·▢□●▪]+/u, "").replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  if (/:$/.test(s)) return "";   // "For the sauce:"
  s = s.replace(/^(\d+)?\s*([½¼¾⅓⅔⅛])/, (_, n, f) => num(+(n ?? 0) + PARTS[f])).replace(/^(?:(\d+)\s+)?(\d+)\/(\d+)(?=\s)/, (_, n, a, b) => num(+(n ?? 0) + a / b));
  s = s.replace(/^(\d+(?:[.,]\d+)?)\s*(?:-|–|to|tot)\s*(\d+(?:[.,]\d+)?)(?=\s|[a-z])/i, "$2").replace(/^(?:an?|'n)\s+(?=(?:cups?|koppie|tin|blik|can|packet|pakkie|bunch|bottle|clove|slice|sny)\s)/i, "1 ").replace(/^(\d\S*\s+(?:cups?|koppies?|tins?|cans?|packets?|bunch(?:es)?|bottles?|cloves?|slices?))\s+of\s+/i, "$1 ").replace(/^(?:(?:an?|'n)\s+)?(?:(?:small|large|big|good|klein|groot)\s+)?(?:pinch|handful|splash|dash|drizzle|knippie|handvol|skeut)\s+(?:of\s+)?/i, "");
  if (/^\d/.test(s)) for (const [r, u] of LONG) s = s.replace(r, u);
  return s.replace(LATER, "").replace(START, "").replace(END, "").replace(/\s+(?:to taste|na smaak|to serve|for serving|om voor te sit)$/i, "").replace(/,(?!\d)/g, " ").replace(/\s+/g, " ").trim();
}
/** One ingredient for each line. */
export const ingredients = (lines: string) => lines.split("\n").flatMap((l) => { const p = plain(l); return p ? parseLines(p).slice(0, 1) : []; });

function amount(q: string): { n: number; u: string } | null {
  const m = q.match(/^(\d+(?:[.,]\d+)?)\s*(\S*)$/);
  if (!m) return null;
  const n = parseFloat(m[1].replace(",", ".")), u = m[2].toLowerCase();
  return u === "kg" ? { n: n * 1000, u: "g" } : u === "l" ? { n: n * 1000, u: "ml" } : { n, u };
}
const num = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
const show = (n: number, u: string) => (u === "g" && n >= 1000 ? `${num(n / 1000)} kg` : u === "ml" && n >= 1000 ? `${num(n / 1000)} l` : `${num(n)}${u ? ` ${u}` : ""}`);
const split = (q: string) => q.split(" + ").map((s) => s.trim()).filter(Boolean);
/** "500 g" and "1 kg" make "1,5 kg". Amounts that cannot be added stand side by side. */
export function addUp(all: string[]): string {
  const sums = new Map<string, number>(), rest: string[] = [];
  for (const q of all.flatMap(split)) { const a = amount(q); if (a) sums.set(a.u, (sums.get(a.u) ?? 0) + a.n); else if (!rest.includes(q)) rest.push(q); }
  return [...[...sums].map(([u, n]) => show(n, u)), ...rest].join(" + ").slice(0, 40);
}
/** The other way round: "1,5 kg" without "500 g" is "1 kg". */
export function takeAway(from: string, part: string): string {
  const left = split(from);
  for (const p of split(part)) {
    const a = amount(p), i = left.findIndex((x) => (a ? amount(x)?.u === a.u : x === p));
    if (i < 0) continue;
    const n = a ? amount(left[i])!.n - a.n : 0;
    if (n > 0.001) left[i] = show(n, a!.u); else left.splice(i, 1);
  }
  return left.join(" + ");
}
const NUM = "(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?\\s*[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛])", LEAD_NUM = new RegExp(`^(${NUM})(?:(\\s*(?:-|–|to|tot)\\s*)(${NUM}))?(?=\\s|[a-z]|$)`, "i");
function value(q: string): number {
  const part = q.match(/[½¼¾⅓⅔⅛]/)?.[0], frac = q.match(/(\d+)\/(\d+)/), whole = q.replace(/[½¼¾⅓⅔⅛]|\d+\/\d+/g, "").trim();
  return (whole ? parseFloat(whole.replace(",", ".")) : 0) + (part ? PARTS[part] : 0) + (frac ? +frac[1] / +frac[2] : 0);
}
/** 1.5 cups reads best as 1 ½, and 375 g as 375. */
function neat(n: number, unit: string): string {
  if (/^(g|kg|ml|l|cm|mm)$/i.test(unit)) return num(n >= 100 ? Math.round(n / 5) * 5 : n >= 10 ? Math.round(n) : n);
  const whole = Math.floor(n + 0.04), rest = n - whole, near = Object.entries(PARTS).find(([, v]) => Math.abs(v - rest) < 0.04);
  return near ? `${whole || ""}${whole ? " " : ""}${near[0]}` : Math.abs(rest) < 0.05 ? String(whole) : num(Math.round(n * 10) / 10);
}
/** A line from a recipe for more or fewer people: the amount apart, and what it is. "Salt" stays "Salt". */
export function portion(line: string, times = 1): { qty: string; rest: string } {
  const m = line.match(LEAD_NUM);
  if (!m) return { qty: "", rest: line };
  const after = line.slice(m[0].length), unit = after.match(/^\s*(g|kg|ml|l|cm|mm|tsp|tbsp|cups?|koppies?|teel|eetl|oz|lbs?|t|tins?|blikkies?|cloves?|huisies?|slices?|snye?)\b\.?/i), one = (q: string) => (times === 1 ? q.trim() : neat(value(q) * times, unit?.[1] ?? ""));
  return { qty: one(m[1]) + (m[3] ? `–${one(m[3])}` : "") + (unit ? ` ${unit[0].trim()}` : ""), rest: after.slice(unit?.[0].length ?? 0).trim() };
}
/** A whole list of ingredients for more or fewer people. Names of parts stay as they are. */
export const portions = (lines: string, times: number) => lines.split("\n").map((l) => { if (/:$/.test(l.trim())) return l; const p = portion(l, times); return `${p.qty} ${p.rest}`.trim(); }).join("\n");
export const recipeOf = (m: Pick<Meal, "recipe" | "name">, recipes: Recipe[]) => recipes.find((r) => r.id === m.recipe) ?? recipes.find((r) => same(r.name, m.name));

export function toBuy(meals: Meal[], recipes: Recipe[], items: Item[], often: { name: string; cat: string }[] = [], made: Set<string> = new Set()): Need[] {
  const all = new Map<string, { name: string; qty: string[] }>();
  for (const m of meals) if (!m.leftover) for (const i of ingredients(recipeOf(m, recipes)?.lines ?? "")) { const k = i.name.toLowerCase(), was = all.get(k); if (was) was.qty.push(i.qty); else all.set(k, { name: i.name, qty: [i.qty] }); }
  return [...all.values()].map(({ name, qty }) => ({ name, qty: addUp(qty), cat: qty.some((x) => /\b(tins?|cans?|blik|blikkies?|blikke)$/i.test(x)) ? "pantry" : guessCat(name, often), have: CUPBOARD.test(name) || items.some((i) => !i.done && same(i.name, name) && !made.has(i.id)) }));
}

export type Row = { t: "meal" | "recipe"; id: string };
type Did = { ops: Op[]; undo: Op[]; count: number };
const holders = (d: Data) => [...d.meals.map((m) => ({ t: "meal" as const, id: m.id, list: m.list ?? [], shopped: m.shopped })), ...d.recipes.map((r) => ({ t: "recipe" as const, id: r.id, list: r.list ?? [], shopped: false }))];
/** The things on the shopping list that are only there because of a meal. */
export const madeBy = (d: Data) => new Set(holders(d).flatMap((h) => h.list.filter((l) => l.made).map((l) => l.item)));
/** What a meal put on the list that is still to be bought. */
export const onList = (list: Listed[] | undefined, items: Item[]) => (list ?? []).filter((l) => items.some((i) => i.id === l.item && !i.done));
const put = (r: Row, list: Listed[], shopped: boolean): Op => (r.t === "meal" ? { t: "meal", id: r.id, list, shopped } : { t: "recipe", id: r.id, list });

/** Puts ingredients on the list and remembers which meal asked for how much. Without `only`, what is there already or in the cupboard is left out. */
export function putOn(rows: (Row & { name: string; lines: string })[], d: Data, often: { name: string; cat: string }[] = [], only?: Set<string>): Did {
  const made = madeBy(d), ops: Op[] = [], undo: Op[] = [], lists = new Map<string, Listed[]>();
  const as = rows.map((r) => ({ id: r.id, name: r.id, recipe: r.id }) as Meal), book = rows.map((r) => ({ id: r.id, name: r.id, lines: r.lines }) as Recipe);
  let count = 0;
  for (const n of toBuy(as, book, d.items, often, made)) {
    if (only ? !only.has(n.name) : n.have) continue;
    const old = d.items.find((i) => !i.done && same(i.name, n.name)), bought = old ? [] : d.items.filter((i) => i.done && same(i.name, n.name)), id = old?.id ?? crypto.randomUUID();
    if (old) { const qty = addUp([old.qty, n.qty]); if (qty !== old.qty) { ops.push({ t: "item", id, qty }); undo.push({ t: "item", id, qty: old.qty }); } }
    else { ops.push(...bought.map((i): Op => ({ t: "item", id: i.id, gone: true })), { t: "item", id, name: n.name, qty: n.qty, cat: n.cat }); undo.push({ t: "item", id, gone: true }, ...bought.map(({ by, ...i }): Op => ({ t: "item", ...i, gone: false }))); }
    count++;
    for (const r of rows) { const mine = ingredients(r.lines).filter((i) => same(i.name, n.name)); if (mine.length) lists.set(r.id, [...(lists.get(r.id) ?? []), { item: id, qty: addUp(mine.map((i) => i.qty)), made: !old || made.has(id) }]); }
  }
  for (const r of rows) if (ingredients(r.lines).length) { const was = holders(d).find((h) => h.id === r.id); ops.push(put(r, [...onList(was?.list, d.items), ...(lists.get(r.id) ?? [])].slice(0, 80), true)); undo.push(put(r, was?.list ?? [], was?.shopped ?? false)); }
  return { ops, undo, count };
}
/** Takes off exactly what these meals put on. What another meal still needs, what was on the list before, and what is bought already stays. */
export function takeOff(rows: Row[], d: Data): Did {
  const ops: Op[] = [], undo: Op[] = [], all = holders(d), mine = all.filter((h) => h.list.length && rows.some((r) => r.id === h.id)), rest = all.filter((h) => !mine.includes(h));
  let count = 0;
  for (const i of d.items) {
    const parts = i.done ? [] : mine.flatMap((h) => h.list.filter((l) => l.item === i.id));
    if (!parts.length) continue;
    const { by, ...was } = i, qty = parts.reduce((q, p) => takeAway(q, p.qty), i.qty);
    count++;
    if (parts.some((p) => p.made) && !rest.some((h) => h.list.some((l) => l.item === i.id))) { ops.push({ t: "item", id: i.id, gone: true }); undo.push({ t: "item", ...was, gone: false }); }
    else if (qty !== i.qty) { ops.push({ t: "item", id: i.id, qty }); undo.push({ t: "item", id: i.id, qty: i.qty }); }
  }
  for (const h of mine) { ops.push(put(h, [], false)); undo.push(put(h, h.list, h.shopped)); }
  return { ops, undo, count };
}
/** A recipe that was shopped for before it had a day hands its ingredients to the meal. */
export function handOver(recipe: Recipe | undefined, meal: string, items: Item[]): Op[] {
  const list = onList(recipe?.list, items);
  return recipe && list.length ? [{ t: "meal", id: meal, list, shopped: true }, { t: "recipe", id: recipe.id, list: [] }] : [];
}
/** The dinners of the evening before, to eat again at lunch. */
export const dayBefore = (day: string, meals: Meal[]) => (day ? meals.filter((m) => m.slot === "dinner" && m.day === plus(day, -1)) : []);
export const again = (day: string, meals: Meal[]): Op[] => dayBefore(day, meals).map((m) => ({ t: "meal", id: crypto.randomUUID(), name: m.name, day, slot: "lunch", recipe: m.recipe, who: m.who, leftover: true }));
/** The lunches that are left over from this dinner. They follow it when it changes. */
export const eatenAgain = (m: Meal, meals: Meal[]) => (m.slot === "dinner" ? meals.filter((x) => x.leftover && x.day === plus(m.day, 1) && same(x.name, m.name)) : []);
export const after = (d: Data, ops: Op[]) => ops.reduce((x, o) => applyOp(x, o, ""), d);
/** Picks a dinner for each empty evening: what was eaten longest ago comes first, and nothing twice in a week while there is a choice. */
export function fill(days: string[], meals: Meal[], recipes: Recipe[]): { day: string; recipe: Recipe }[] {
  const last = new Map<string, string>(), near = new Set(meals.filter((m) => m.day >= days[0] && m.day <= days[days.length - 1]).map((m) => recipeOf(m, recipes)?.id));
  for (const m of meals) { const r = recipeOf(m, recipes)?.id; if (r && m.day > (last.get(r) ?? "")) last.set(r, m.day); }
  const line = recipes.map((r, i) => ({ r, i })).sort((a, b) => Number(near.has(a.r.id)) - Number(near.has(b.r.id)) || (last.get(a.r.id) ?? "").localeCompare(last.get(b.r.id) ?? "") || a.i - b.i).map((x) => x.r);
  return line.length ? days.filter((d) => !meals.some((m) => m.day === d && m.slot === "dinner")).map((day, i) => ({ day, recipe: line[i % line.length] })) : [];
}
/** Reads "lunch: tuna wraps" and leaves the name. */
export function slotOf(text: string): { slot: Slot; name: string } {
  const m = text.match(/(?<!\p{L})(breakfast|ontbyt|lunch|middagete|dinner|supper|aandete)(?!\p{L})\s*:?\s*/iu);
  const name = m ? text.replace(m[0], "").trim() : text.trim(), w = m?.[1].toLowerCase();
  return { slot: w === "breakfast" || w === "ontbyt" ? "breakfast" : w === "lunch" || w === "middagete" ? "lunch" : "dinner", name: name ? name[0].toUpperCase() + name.slice(1) : text.trim() };
}
