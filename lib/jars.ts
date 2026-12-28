import { date } from "./days.ts";
import type { Jar, JarKind, Put } from "./types.ts";

export const KINDS: JarKind[] = ["trip", "home", "car", "child", "rainy", "other"];
const HINTS: [JarKind, RegExp][] = [["trip", /america|amerika|usa|trip|reis|holiday|vakansie|travel|flight|vlug|safari|beach|see\b|italy|europe|europa|london|new york/i], ["home", /home|house|huis|kitchen|kombuis|garden|tuin|deposit|renovat|sofa|furniture|meubel/i], ["car", /\bcar\b|kar\b|motor|bakkie|fortuner|bike|fiets/i], ["child", /baby|baba|school|skool|child|kind\b|kids|kinders|creche|universit/i], ["rainy", /rainy|emergency|nood|reserwe|buffer|cushion/i]];
export const guessKind = (name: string): JarKind => HINTS.find(([, re]) => re.test(name))?.[0] ?? "other";

export type State = { has: number; month: number; need: number | null; steps: number[] };
/** What is in a jar, what went in this month, and how much a month reaches the goal in time. */
export function jarState(jar: Jar, puts: Put[], today: string): State {
  const mine = puts.filter((p) => p.jar === jar.id), has = mine.reduce((n, p) => n + p.amount, 0), month = mine.filter((p) => p.day.slice(0, 7) === today.slice(0, 7)).reduce((n, p) => n + p.amount, 0);
  let need: number | null = null;
  if (jar.due && jar.due > today && has < jar.goal) {
    const a = date(today), b = date(jar.due), months = Math.max(1, (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth());
    need = Math.ceil((jar.goal - has + month) / months / 10) * 10;   // counted from what was there when the month began
  }
  return { has, month, need, steps: jar.goal >= 20_000 ? [100, 500, 1000] : jar.goal >= 3000 ? [50, 100, 500] : [10, 50, 100] };
}
