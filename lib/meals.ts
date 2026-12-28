// Planning meals, and turning a week of them into one shopping list.
import { guessCat, parseLines } from "./groceries.ts";
import type { Item, Meal, Recipe, Slot } from "./types.ts";

export const SLOTS: Slot[] = ["breakfast", "lunch", "dinner"];
export type Need = { name: string; qty: string; cat: string; have: boolean };   // have: on the list already, or always in the cupboard
const CUPBOARD = /^(salt|sout|pepper|peper|salt and pepper|sout en peper|oil|olie|olive oil|olyfolie|water)$/i;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** One ingredient for each line. A comma inside a line belongs to it. */
export const ingredients = (lines: string) => lines.split("\n").flatMap((l) => (l.trim() ? parseLines(l.replace(/,(?!\d)/g, " ")).slice(0, 1) : []));

/** "500 g" and "1 kg" make "1,5 kg". Amounts that cannot be added stand side by side. */
export function addUp(all: string[]): string {
  const sums = new Map<string, number>(), rest: string[] = [];
  for (const q of all.map((s) => s.trim()).filter(Boolean)) {
    const m = q.match(/^(\d+(?:[.,]\d+)?)\s*(\S*)$/);
    if (!m) { if (!rest.includes(q)) rest.push(q); continue; }
    let n = parseFloat(m[1].replace(",", ".")), u = m[2].toLowerCase();
    if (u === "kg") { n *= 1000; u = "g"; } else if (u === "l") { n *= 1000; u = "ml"; }
    sums.set(u, (sums.get(u) ?? 0) + n);
  }
  const say = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
  const out = [...sums].map(([u, n]) => (u === "g" && n >= 1000 ? `${say(n / 1000)} kg` : u === "ml" && n >= 1000 ? `${say(n / 1000)} l` : `${say(n)}${u ? ` ${u}` : ""}`));
  return [...out, ...rest].join(" + ").slice(0, 40);
}
export const recipeOf = (m: Pick<Meal, "recipe" | "name">, recipes: Recipe[]) => recipes.find((r) => r.id === m.recipe) ?? recipes.find((r) => same(r.name, m.name));

export function toBuy(meals: Meal[], recipes: Recipe[], items: Item[], often: { name: string; cat: string }[] = []): Need[] {
  const all = new Map<string, { name: string; qty: string[] }>();
  for (const m of meals) for (const i of ingredients(recipeOf(m, recipes)?.lines ?? "")) { const k = i.name.toLowerCase(), was = all.get(k); if (was) was.qty.push(i.qty); else all.set(k, { name: i.name, qty: [i.qty] }); }
  return [...all.values()].map(({ name, qty }) => ({ name, qty: addUp(qty), cat: qty.some((x) => /\b(tins?|cans?|blik|blikkies?|blikke)$/i.test(x)) ? "pantry" : guessCat(name, often), have: CUPBOARD.test(name) || items.some((i) => !i.done && same(i.name, name)) }));
}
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
