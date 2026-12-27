import { useState } from "react";
import { date, iso, monday, onDay, plus } from "@/lib/days";
import { say, type Ctx } from "./planner";
import { EventRow, SessionRow, TodoRow, tone } from "./rows";

export function Calendar({ day, pick, ...c }: Ctx & { day: string; pick: (d: string) => void }) {
  const { t, lang, today, events, todos } = c, [month, setMonth] = useState(day.slice(0, 7));
  const first = `${month}-01`, start = monday(first), y = +month.slice(0, 4), m = +month.slice(5), last = iso(new Date(y, m, 0, 12));
  const weeks = Math.ceil((Math.round((+date(last) - +date(start)) / 864e5) + 1) / 7), step = (n: number) => setMonth(iso(new Date(y, m - 1 + n, 1, 12)).slice(0, 7));
  const on = onDay(events, day), due = todos.filter((d) => d.day === day), train = c.sessions.filter((s) => s.day === day);
  return (
    <>
      <div className="month">
        <button onClick={() => step(-1)} aria-label={t.prev}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
        <h2>{say(first, lang, { month: "long", year: "numeric" })}</h2>
        <button onClick={() => step(1)} aria-label={t.nxt}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
      </div>
      <div className="grid">
        {Array.from({ length: 7 }, (_, i) => <span key={i}>{say(plus(start, i), lang, { weekday: "short" }).slice(0, 2)}</span>)}
        {Array.from({ length: weeks * 7 }, (_, i) => plus(start, i)).map((d) => {
          const rows = [...onDay(events, d).filter((e) => e.rep !== "day"), ...c.sessions.filter((s) => s.day === d)];
          return <button key={d} className={d.slice(0, 7) === month ? "" : "far"} aria-pressed={d === day} aria-current={d === today ? "date" : undefined} aria-label={`${say(d, lang, { weekday: "long", day: "numeric", month: "long" })}, ${rows.length}`} onClick={() => { pick(d); if (d.slice(0, 7) !== month) setMonth(d.slice(0, 7)); }}>{+d.slice(8)}<em>{rows.slice(0, 3).map((e) => <i key={e.id} className={tone(c.people, e.who)} />)}</em></button>;
        })}
      </div>
      <section><h2>{say(day, lang, { weekday: "long", day: "numeric", month: "long" })}</h2>
        {on.length + due.length + train.length ? <ul>{on.map((e) => <EventRow key={e.id} e={e} day={day} c={c} />)}{train.map((s) => <SessionRow key={s.id} s={s} c={c} named />)}{due.map((d) => <TodoRow key={d.id} d={d} c={c} />)}</ul> : <p className="mute">{t.nothing}</p>}
      </section>
    </>
  );
}
