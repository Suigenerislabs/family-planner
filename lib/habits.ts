// Counting kept days. Seven kept days earn a rest day, two at most, and a missed day uses one up by itself.
import { gap, plus } from "./days.ts";
import type { Data, Past } from "./types.ts";

const REST = 2;
/** Days further back come as one short string for each habit or runner, with a 1 for every day that counts. */
export const pastDays = (past: Past, key: string): string[] => [...(past.of[key] ?? "")].flatMap((b, i) => (b === "1" ? [plus(past.from, i)] : []));
export const kept = (habit: string, d: Pick<Data, "marks">, past: Past) => new Set([...pastDays(past, `h:${habit}`), ...d.marks.filter((m) => m.habit === habit).map((m) => m.day)]);

export function streak(days: Set<string>, today: string): { n: number; rest: number; rested: Set<string> } {
  const from = [...days].sort()[0], rested = new Set<string>();
  let n = 0, rest = 0, row = 0;
  if (from) for (let d = from; d <= today; d = plus(d, 1)) {
    if (days.has(d)) { n++; if (++row % 7 === 0) rest = Math.min(REST, rest + 1); }
    else if (d === today) break;   // today is not over yet
    else if (rest) { rest--; rested.add(d); }
    else n = row = 0;
  }
  return { n, rest, rested };
}
/** How much one person got done on each day of a year: runs, strength and habits. */
export function yearOf(year: string, who: string, d: Pick<Data, "habits" | "marks" | "sessions">, past: Past): Map<string, number> {
  const out = new Map<string, number>(), add = (day: string) => day.startsWith(year) && out.set(day, (out.get(day) ?? 0) + 1);
  for (const h of d.habits) if (!h.who || h.who === who) kept(h.id, d, past).forEach(add);
  for (const s of d.sessions) if (s.on && s.who === who) add(s.day);
  pastDays(past, `r:${who}`).forEach(add);
  return out;
}
/** Turns days into the short string. */
export const bits = (days: string[], from: string, length: number) => { const b = Array<string>(length).fill("0"); for (const d of days) { const i = gap(from, d); if (i >= 0 && i < length) b[i] = "1"; } return b.join(""); };
