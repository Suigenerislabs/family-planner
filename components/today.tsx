import { prio } from "@/lib/energy";
import { minutes, onDay, plus } from "@/lib/days";
import { say, type Ctx } from "./planner";
import { Habits } from "./habits";
import { Jars } from "./jars";
import { Tonight } from "./meals";
import { Picture } from "./picture";
import { Remind } from "./remind";
import { EventRow, SessionRow, TodoRow, tone } from "./rows";

export function todayTitle({ events, sessions, today, now, t }: Ctx): string {
  const on = onDay(events, today), timed = on.filter((e) => e.time);
  const current = timed.find((e) => minutes(e.time!) <= now && minutes(e.time!) + e.mins > now), next = timed.find((e) => minutes(e.time!) > now);
  const run = sessions.find((s) => s.day === today && !s.on);
  return next ? t.next(next.name, next.time!) : current ? t.now(current.name) : run ? t.kindsRun[run.kind] : timed.length ? t.doneToday : on.length ? on[0].name : t.free;
}

/** The day as one strip. Things at the same time sit on separate lines. */
function Strip(c: Ctx) {
  const on = onDay(c.events, c.today).filter((e) => e.time);
  if (!on.length) return null;
  const from = Math.min(7, ...on.map((e) => Math.floor(minutes(e.time!) / 60))), to = Math.min(24, Math.max(20, ...on.map((e) => Math.ceil((minutes(e.time!) + e.mins) / 60)))), x = (m: number) => Math.max(0, Math.min(100, ((m / 60 - from) / (to - from)) * 100));
  const lines: number[] = [], put = on.map((e) => { const a = minutes(e.time!); let l = lines.findIndex((end) => end <= a); if (l < 0) l = lines.length; lines[l] = a + Math.max(e.mins, 60); return { e, a, l }; });
  const hours = Array.from({ length: Math.floor((to - from) / 3) + 1 }, (_, i) => from + i * 3).filter((h) => h < to);
  return (
    <div className="strip" style={{ height: lines.length * 40 + 30 }} aria-hidden="true">
      {hours.map((h) => <span key={h} style={{ left: `${x(h * 60)}%` }}>{String(h).padStart(2, "0")}</span>)}
      {put.map(({ e, a, l }) => <b key={e.id} className={tone(c.people, e.who)} style={{ left: `${x(a)}%`, width: `${x(a + e.mins) - x(a)}%`, top: 28 + l * 40 }}>{(x(a + e.mins) - x(a)) * 3.4 > Math.min(e.name.length * 8, 60) + 14 ? e.name : ""}</b>)}
      {c.now >= from * 60 && c.now <= to * 60 && <i style={{ left: `${x(c.now)}%` }} />}
    </div>
  );
}

export function Today(c: Ctx) {
  const { t, today, todos, events, items } = c, on = onDay(events, today), train = c.sessions.filter((s) => s.day === today);
  const open = todos.filter((d) => !d.on && (!d.mine || (d.day ? d.day <= today : prio(d) > 0))), late = open.filter((d) => !d.mine && d.day && d.day < today), rest = open.filter((d) => d.mine || !d.day || d.day >= today).sort((a, b) => (a.day === today ? 0 : a.day ? 2 : 1) - (b.day === today ? 0 : b.day ? 2 : 1) || (a.day === b.day ? prio(b) - prio(a) : 0) || (a.day ?? "").localeCompare(b.day ?? "") || (a.time ?? "99").localeCompare(b.time ?? "99"));
  const done = todos.filter((d) => d.on === today), soon = Array.from({ length: 7 }, (_, i) => plus(today, i + 1)).map((d) => ({ d, rows: onDay(events, d).filter((e) => e.rep !== "day") })).filter((x) => x.rows.length);
  const listed = new Set(items.filter((i) => !i.done).map((i) => i.name.toLowerCase())), low = c.often.filter((o) => !listed.has(o.name.toLowerCase())).slice(0, 8);
  return (
    <>
      <Strip {...c} />
      {on.length + train.length > 0 && <section><ul>{on.map((e) => <EventRow key={e.id} e={e} day={today} c={c} />)}{train.map((s) => <SessionRow key={s.id} s={s} c={c} named />)}</ul></section>}
      <Tonight {...c} />
      {late.length > 0 && <section><h2>{t.late}<button onClick={() => c.send(late.map((d) => ({ t: "todo", id: d.id, day: today })))}>{t.move}</button></h2><ul>{late.map((d) => <TodoRow key={d.id} d={d} c={c} />)}</ul></section>}
      <section><h2>{t.todo}</h2>{rest.length + done.length ? <ul>{[...rest, ...done].map((d) => <TodoRow key={d.id} d={d} c={c} />)}</ul> : <p className="mute">{t.todoNone}</p>}</section>
      <Habits {...c} />
      {low.length > 0 && <section><h2>{t.low}</h2><div className="low">{low.map((o) => <button key={o.name} onClick={() => c.buy(o.name)}>{o.name}</button>)}</div></section>}
      <section><h2>{t.soon}</h2>{soon.length ? soon.map(({ d, rows }) => <div key={d} className="soon"><h3>{d === plus(today, 1) ? t.tomorrow : say(d, c.lang, { weekday: "long", day: "numeric", month: "long" })}</h3><ul>{rows.map((e) => <EventRow key={e.id} e={e} day={d} c={c} />)}</ul></div>) : <p className="mute">{t.soonNone}</p>}</section>
      <Jars {...c} />
      <Remind {...c} />
      <Picture {...c} />
    </>
  );
}
