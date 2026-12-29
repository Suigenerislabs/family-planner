// Turns "dentist Tue 4pm", "nap 1-3 every day" or "koop melk" into a calendar event, a to-do or shopping. English and Afrikaans.
import { clock, date, iso, minutes, plus } from "./days.ts";
import { guessCat } from "./groceries.ts";
import type { Rep } from "./types.ts";

export type Kind = "event" | "todo" | "item";
export type Quick = { kind: Kind; name: string; day: string | null; time: string | null; mins: number; rep: Rep; who: string; dated: boolean; place: string; whole: string };   // dated: a day was typed, not assumed. whole: the name with its place still in it

const DAY = ["sun(?:day)?|sondag", "mon(?:day)?|maandag", "tue(?:s|sday)?|dinsdag", "wed(?:nesday)?|woensdag", "thu(?:r|rs|rsday)?|donderdag", "fri(?:day)?|vrydag", "sat(?:urday)?|saterdag"];
const MONTH = ["jan(?:uary|uarie)?", "feb(?:ruary|ruarie)?", "mar(?:ch)?|maart|mrt", "apr(?:il)?", "may|mei", "june?|junie", "july?|julie", "aug(?:ust|ustus)?", "sept?(?:ember)?", "o[ck]t(?:ober)?", "nov(?:ember)?", "de[cs](?:ember)?"];
const word = (s: string) => new RegExp(`(?<![\\p{L}\\d])(?:${s})(?![\\p{L}\\d])`, "iu");
const which = (list: string[], s: string) => list.findIndex((p) => new RegExp(`^(?:${p})$`, "i").test(s));
const ON = "(?:on\\s+|op\\s+)?", AT = "(?:at|om|from|van|@)\\s*", T = "(\\d{1,2})(?:[:h](\\d{2}))?\\s*(am|pm|vm|nm)?";
const DOING = /^(call|phone|bel|pay|betaal|book|bespreek|send|stuur|email|e-pos|fix|clean|was|wash|order|bestel|return|renew|hernu|cancel|kanselleer|ask|vra|check|kyk|find|soek|finish|collect|fetch|haal|print|remember|onthou|water|take|put|make|change|charge|feed|vacuum|iron|pack|sign|submit|fill|empty|bring|drop|neem|sit|maak|ruil|laai|voer|stryk|pak|teken|vul|bring)\b/i;
const TOLD = /^(remind (?:me|us)(?: to)?|remember to|don't forget(?: to)?|herinner (?:my|ons)(?: om)?|onthou om|moenie vergeet(?: om)?)\s+/i;
const BUY = /^(buy|get|koop|kry)\s+/i;

export function quick(raw: string, people: string[] = [], now = new Date()): Quick {
  const today = iso(now);
  let s = ` ${raw.trim().replace(/\s+/g, " ")} `, day: string | null = null, time: string | null = null, mins = 60, rep: Rep = "", who = "", next = false, span = false;
  const take = (re: RegExp, use: (m: RegExpMatchArray) => boolean | void) => { const m = s.match(re); if (m && use(m) !== false) s = `${s.slice(0, m.index)} ${s.slice(m.index! + m[0].length)}`; };

  for (const p of people) {
    const n = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    take(word(`(?:for|vir)\\s+${n}`), () => { who = p; });
    if (!who && word(n).test(s)) who = p;   // "Ann swimming" keeps the name in the title
  }
  take(word("(?:every|each|elke)\\s*(day|dag|week|month|maand|year|jaar)|(daily|daagliks|weekly|weekliks|monthly|maandeliks|yearly|jaarliks)"), (m) => { const w = (m[1] ?? m[2]).toLowerCase(); rep = /^d/.test(w) ? "day" : /^w/.test(w) ? "week" : /^m/.test(w) ? "month" : "year"; });
  take(word(`(?:every|each|elke)\\s+(${DAY.join("|")})`), (m) => { rep = "week"; day = weekday(which(DAY, m[1])); });
  take(word("(\\d{4})-(\\d{2})-(\\d{2})"), (m) => { if (Number.isNaN(+date(m[0]))) return false; day = m[0]; });
  const named = (d: string, mo: number, y?: string) => {
    const of = (yr: number) => { const t = new Date(yr, mo, +d, 12); return t.getMonth() === mo ? iso(t) : null; };
    if (y) return of(+y < 100 ? 2000 + +y : +y);
    const a = of(now.getFullYear()); return a && a >= today ? a : of(now.getFullYear() + 1);
  };
  if (!day) take(word(`${ON}(\\d{1,2})(?:st|nd|rd|th|de|ste)?\\s+(${MONTH.join("|")})(?:\\s+(\\d{4}))?`), (m) => { day = named(m[1], which(MONTH, m[2]), m[3]); return !!day; });
  if (!day) take(word(`${ON}(${MONTH.join("|")})\\s+(\\d{1,2})(?:st|nd|rd|th)?`), (m) => { day = named(m[2], which(MONTH, m[1])); return !!day; });
  if (!day) take(word(`${ON}(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?`), (m) => { if (+m[2] < 1 || +m[2] > 12) return false; day = named(m[1], +m[2] - 1, m[3]); return !!day; });
  if (!day) take(word("today|tonight|vandag|vanaand"), () => { day = today; });
  if (!day) take(word("tomorrow|tmrw|m[ôo]re"), (m) => { if (/^more$/i.test(m[0])) return false; day = plus(today, 1); });
  // Short names such as "sun" and "sat" count only where a day would stand, so "sun cream" stays whole.
  if (!day) take(word(`${ON}(next\\s+|volgende\\s+)?(${DAY.map((d) => d.replace(/^\w+\(\?:(.*?)\)\?\|/, (all) => all)).join("|")})`), (m) => {
    const short = m[2].length <= 4, before = s.slice(0, m.index).trim(), after = s.slice(m.index! + m[0].length).trim();
    if (short && !/^(on|op|next)/i.test(m[0]) && after && before && !/^(at|om|@|\d)/i.test(after)) return false;
    if (short && !before && after && !/^(at|om|@|\d)/i.test(after) && /^(sun|sat|mar)$/i.test(m[2])) return false;
    next = !!m[1]; day = weekday(which(DAY, m[2]));
  });

  const at = (h: string, m: string | undefined, half: string | undefined) => { let n = +h; if (n > 23 || +(m ?? 0) > 59) return -1; const p = half?.toLowerCase(); if ((p === "pm" || p === "nm") && n < 12) n += 12; if ((p === "am" || p === "vm") && n === 12) n = 0; if (!p && !(m && h.length === 2) && n >= 1 && n <= 6) n += 12; return n * 60 + +(m ?? 0); };
  take(word(`(${AT})?${T}\\s*(?:-|–|to|tot)\\s*${T}`), (m) => {
    if (!(m[1] || m[3] || m[4] || m[6] || m[7] || day || rep)) return false;
    let a = at(m[2], m[3], m[4]); const b = at(m[5], m[6], m[7] ?? m[4]);
    if (a < 0 || b < 0) return false;
    if (!m[4] && m[7] && /pm|nm/i.test(m[7]) && a < 720 && a + 720 < b) a += 720;
    if (b <= a) return false;
    time = clock(a); mins = b - a; span = true;
  });
  if (!time) take(word(`(${AT})?${T}`), (m) => { if (!(m[1] || m[3] || m[4])) return false; const a = at(m[2], m[3], m[4]); if (a < 0) return false; time = clock(a); });
  if (word("birthday|verjaar|verjaarsdag").test(s) && day && !time && !rep) rep = "year";
  const dated = !!day;
  if ((time || rep) && !day) day = time && !rep && minutes(time) <= now.getHours() * 60 + now.getMinutes() ? plus(today, 1) : today;

  function weekday(n: number): string {
    const d = (n - now.getDay() + 7) % 7;
    if (!next) return plus(today, d);
    const thisWeek = (7 - now.getDay()) % 7;   // days left until Sunday
    return plus(today, d === 0 ? 7 : d <= thisWeek ? d + 7 : d);
  }
  let name = s.trim().replace(/\s+/g, " ").replace(/\s+(at|on|om|op|from|van|@|,|-)$/i, "").replace(/^(at|on|om|op|,|-)\s+/i, "");
  const told = TOLD.test(name);
  if (told) name = name.replace(TOLD, "");
  const buying = BUY.test(name), task = told || (DOING.test(name) && !span);   // "call the bank 3pm" is something to do, "dentist 3pm" is somewhere to be
  const kind: Kind = task && (told || time || rep) ? "todo" : time || rep ? "event" : day ? (DOING.test(name) || buying ? "todo" : "event") : buying || (name && name.split(/,/).every((p) => p.trim() && p.trim().split(" ").length <= 4 && !DOING.test(p.trim()) && guessCat(p) !== "other")) ? "item" : "todo";
  if (kind === "item") name = name.replace(BUY, "");
  if (!name) name = raw.trim();
  const up = (x: string) => (x[0]?.toUpperCase() ?? "") + x.slice(1, 120), whole = up(name);
  // "vaccines at Dischem", "braai @ the club", "inentings by Dischem". English "by" is seldom a place, so it needs a capital letter.
  const put = kind === "event" ? name.match(/^(.*?\S)\s+(?:(?:at|@)\s*(?=\p{L}|\d+\s+\p{L})|by\s+(?=(?:die\s+)?\p{Lu}))(.{2,})$/u) : null;
  return { kind, name: put ? up(put[1]) : whole, day, time, mins, rep, who, dated, place: put ? up(put[2].trim()) : "", whole };
}
