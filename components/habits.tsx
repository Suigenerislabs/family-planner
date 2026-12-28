import { plus } from "@/lib/days";
import { kept, streak, yearOf } from "@/lib/habits";
import type { Habit, Op } from "@/lib/types";
import { say, type Ctx } from "./planner";
import { More } from "./rows";

/** Ticks a day, or clears every mark for it. */
export function flip(c: Pick<Ctx, "marks">, habit: string, day: string): Op[] {
  const on = c.marks.filter((m) => m.habit === habit && m.day === day);
  return on.length ? on.map((m) => ({ t: "mark", id: m.id, gone: true })) : [{ t: "mark", id: crypto.randomUUID(), habit, day }];
}
function Row({ h, c }: { h: Habit; c: Ctx }) {
  const days = kept(h.id, c, c.past), { n, rest, rested } = streak(days, c.today), on = days.has(c.today);
  return (
    <li className={`habit ${on ? "got" : ""}`}>
      <button className="tick" role="checkbox" aria-checked={on} onClick={() => c.send(flip(c, h.id, c.today))}>
        <span className="box" aria-hidden="true" /><span className="nm">{h.who && h.who !== c.me ? `${h.who}: ` : ""}{h.name}<small>{c.t.inRow(n, rest)}</small></span>
        <span className="seven" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => plus(c.today, i - 6)).map((d) => <i key={d} className={days.has(d) ? "yes" : rested.has(d) ? "rest" : d < h.day ? "before" : ""} />)}</span>
      </button>
      <More label={`${c.t.edit}: ${h.name}`} onClick={() => c.edit({ t: "habit", row: h })} />
    </li>
  );
}
/** On someone's own page: the habits only they see. On Today: those kept together. */
export function Habits({ mine = false, ...c }: Ctx & { mine?: boolean }) {
  const { t } = c, near = (h: Habit) => (h.who === c.me ? 0 : h.who ? 2 : 1), add = () => c.edit({ t: "habit", fresh: true, row: { id: crypto.randomUUID(), name: "", who: mine && c.people.includes(c.me) ? c.me : "", day: c.today, mine, by: "" } }), list = c.habits.filter((h) => !!h.mine === mine);
  if (!mine && !list.length) return null;
  return (
    <section><h2>{mine ? t.habits : t.habitsBoth}{list.length > 0 && <button onClick={add}>{t.habitNew}</button>}</h2>
      {list.length ? <ul>{[...list].sort((a, b) => near(a) - near(b)).map((h) => <Row key={h.id} h={h} c={c} />)}</ul> : <><p className="mute">{t.habitNone}</p><button className="link" onClick={add}>{t.habitNew}</button></>}
    </section>
  );
}

/** Twelve rows, a dot for each day. Fuller days are stronger. */
export function Year({ who, c }: { who: string; c: Ctx }) {
  const year = c.today.slice(0, 4), done = yearOf(year, who, c, c.past), race = new Set(c.goals.filter((g) => g.who === who).map((g) => g.day));
  if (!done.size) return null;
  return (
    <section className="year"><h2>{who ? `${who}, ${year}` : year}<span>{c.t.yearDays(done.size)}</span></h2>
      <div role="img" aria-label={c.t.yearSay(who || c.me, year, done.size)}>
        {Array.from({ length: 12 }, (_, m) => { const mm = `${year}-${String(m + 1).padStart(2, "0")}`; return (
          <p key={mm}><span>{say(`${mm}-01`, c.lang, { month: "short" }).replace(".", "")}</span>{Array.from({ length: new Date(+year, m + 1, 0).getDate() }, (_, i) => { const d = `${mm}-${String(i + 1).padStart(2, "0")}`, n = done.get(d) ?? 0; return <i key={d} className={`${n ? `n${Math.min(n, 3)}` : ""} ${race.has(d) ? "race" : ""} ${d === c.today ? "now" : ""}`} />; })}</p>
        ); })}
      </div>
      <p className="mute">{c.t.yearMore}</p>
    </section>
  );
}
