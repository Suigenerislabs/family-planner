// Builds a cautious running plan towards one race. Nothing here is a promise: every session can be moved or changed.
// The rules: long runs grow by at most 2 km, weeks by about a tenth, every fourth week is lighter, and the last weeks ease off.
import { date, gap, monday, plus } from "./days.ts";

export type Kind = "easy" | "steady" | "long" | "strength" | "cross" | "walk" | "race";
export type PlanInput = { from: string; race: string; km: number; weekly: number; longest: number; runs: number[]; long: number; strength: number[] };   // weekdays: 0 Sunday to 6 Saturday
export type Planned = { day: string; kind: Kind; km: number; mins: number };
export type Plan = { sessions: Planned[]; weeks: number; peakLong: number; peakWeek: number; enough: boolean };

const half = (n: number) => Math.round(n * 2) / 2;
const onWeekday = (week: string, wd: number) => plus(week, (wd + 6) % 7);

export function buildPlan(p: PlanInput): Plan {
  const first = date(p.from).getDay() === 1 ? p.from : p.from, w0 = monday(first), last = monday(p.race), weeks = gap(w0, last) / 7 + 1;
  const runs = [...new Set([...p.runs, p.long])], others = runs.filter((d) => d !== p.long).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const taper = Math.min(p.km >= 35 ? 3 : 2, weeks), build = weeks - taper;   // the taper counts race week
  const peak = p.km >= 35 ? 30 : p.km >= 18 ? 18 : Math.max(p.km * 1.1, 4);
  const lighter = (i: number) => i % 4 === 3 && i !== build - 1, steps = Array.from({ length: build }, (_, i) => i).filter((i) => !lighter(i)).length;
  const share = runs.length >= 5 ? 0.36 : runs.length === 4 ? 0.42 : runs.length === 3 ? 0.52 : 0.62;
  const most = share + 0.13;   // the long run is never more of a week than this
  // One long outing is not a base: the plan starts from what the usual week can carry.
  const start = Math.max(3, Math.min(p.longest, peak, p.weekly * most)), top = Math.max(p.weekly, peak / most);
  const out: Planned[] = [];
  let long = start, vol = Math.max(p.weekly, long + others.length * 2), peakLong = 0, peakWeek = 0, n = 0;

  for (let i = 0; i < weeks; i++) {
    const week = plus(w0, i * 7), add = (wd: number, kind: Kind, km: number, mins = 0) => { const day = onWeekday(week, wd); if (day >= p.from && day < p.race) out.push({ day, kind, km, mins }); };
    let l: number, v: number, soft = false;
    if (i < build) {
      soft = lighter(i);
      if (!soft && n++ > 0) {
        vol = Math.max(Math.min(top, Math.max(vol * 1.1, vol + 1.5)), long + others.length * 2);
        const next = long + Math.min(2, Math.max(0.5, long * 0.14), (peak - start) / Math.max(1, steps - 1));
        long = Math.max(long, Math.min(peak, next, vol * most));   // the weekday runs have to grow too
      }
      l = soft ? long * 0.72 : long; v = soft ? vol * 0.75 : vol;
    } else {
      const left = weeks - 1 - i;   // 2, 1, then 0 in race week
      l = left === 0 ? 0 : long * (left === 2 ? 0.65 : p.km >= 35 ? 0.4 : 0.55); v = left === 0 ? 0 : vol * (left === 2 ? 0.75 : 0.55);
    }
    if (i === weeks - 1) {
      // Race week: two short runs, neither the day before.
      const before = others.concat(p.long).map((wd) => onWeekday(week, wd)).filter((d) => d >= p.from && gap(d, p.race) >= 2).sort().slice(0, 2);
      before.forEach((day, k) => out.push({ day, kind: "easy", km: half(Math.min(k ? 3 : 5, Math.max(2, vol * 0.15))), mins: 0 }));
      out.push({ day: p.race, kind: "race", km: p.km, mins: 0 });
      continue;
    }
    l = half(l);
    add(p.long, "long", l);
    const each = Math.max(2, (v - l) / Math.max(1, others.length));
    // One faster day once there is a base, never the day before or after the long run if that can be helped.
    const far = (wd: number) => Math.min((wd - p.long + 7) % 7, (p.long - wd + 7) % 7), quick = i >= 4 && i < build && !soft && others.length >= 2 ? others.reduce((a, b) => (far(b) > far(a) ? b : a)) : -1;
    let sum = l;
    for (const wd of others) { const km = half(Math.min(each, Math.max(l * 0.75, 2))); sum += km; add(wd, wd === quick ? "steady" : "easy", km); }
    if (i < weeks - 2 || taper < 3) for (const wd of p.strength) add(wd, "strength", 0, i < build ? 30 : 20);
    if (i < build) { peakLong = Math.max(peakLong, l); peakWeek = Math.max(peakWeek, sum); }
  }
  out.sort((a, b) => a.day.localeCompare(b.day));
  return { sessions: out, weeks, peakLong, peakWeek, enough: weeks >= 3 && peakLong >= (p.km >= 35 ? 26 : p.km >= 18 ? 15 : p.km * 0.8) };
}
