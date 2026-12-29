import { useEffect, useState } from "react";
import { clock, date, iso, minutes, monday, onDay, plus, todosOn } from "@/lib/days";
import type { Event, Session, Todo } from "@/lib/types";
import { say, type Ctx } from "./planner";
import { EventRow, km, SessionRow, TodoRow, tone } from "./rows";

type View = "day" | "week" | "month";
type Entry = { key: string; kind: "event" | "todo" | "run"; name: string; time: string | null; mins: number; who: string; done: boolean; place?: string; open: () => void };
type Part = Ctx & { day: string; pick: (d: string) => void };
const HOUR = 52;

/** Everything on one day as short entries: events, training and to-dos. */
function entries(c: Ctx, d: string, daily = true): Entry[] {
  const all: Entry[] = [
    ...onDay(c.events, d).filter((e) => daily || e.rep !== "day").map((e: Event): Entry => ({ key: e.id, kind: "event", name: e.name, time: e.time, mins: e.mins, who: e.who, place: e.place, done: false, open: () => c.edit({ t: "event", row: e, day: d }) })),
    ...c.sessions.filter((s) => s.day === d).map((s: Session): Entry => ({ key: s.id, kind: "run", name: c.t.kindsRun[s.kind] + (s.km ? ` ${km(s.ran ?? s.km)} km` : ""), time: s.time, mins: s.mins || Math.max(30, Math.round(s.km * 7)), who: s.who, done: !!s.on, open: () => c.edit({ t: "session", row: s }) })),
    ...todosOn(c.todos, d).filter((x) => daily || x.rep !== "day" || x.day === d).map((x: Todo): Entry => ({ key: x.id, kind: "todo", name: x.name, time: x.time ?? null, mins: 30, who: x.who, done: !!x.on, open: () => c.edit({ t: "todo", row: x }) })),
  ];
  return all.sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
}
const fresh = (c: Ctx, day: string, time: string | null, who: string) => c.edit({ t: "event", fresh: true, day, row: { id: crypto.randomUUID(), name: "", day, time, mins: 60, who, rep: "", until: null, skip: [], note: "", place: "", remind: time ? 30 : null, by: "" } });
const Line = ({ x, c }: { x: Entry; c: Ctx }) => <button className={`ent ${x.done ? "done" : ""}`} onClick={x.open}><i className={`${tone(c.people, x.who)} ${x.kind}`} aria-hidden="true" />{x.time && <time>{x.time}</time>}<span>{x.name}{x.place && <small>{x.place}</small>}</span></button>;
const Plus = ({ label, onClick }: { label: string; onClick: () => void }) => <button className="plus" aria-label={label} onClick={onClick}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>;

function Month({ day, pick, ...c }: Part) {
  const { t, lang, today } = c, month = day.slice(0, 7), first = `${month}-01`, start = monday(first), last = iso(new Date(+month.slice(0, 4), +month.slice(5), 0, 12));
  const weeks = Math.ceil((Math.round((+date(last) - +date(start)) / 864e5) + 1) / 7), due = todosOn(c.todos, day), on = onDay(c.events, day), train = c.sessions.filter((s) => s.day === day);
  return (
    <>
      <div className="grid">
        {Array.from({ length: 7 }, (_, i) => <span key={i}>{say(plus(start, i), lang, { weekday: "short" }).slice(0, 2)}</span>)}
        {Array.from({ length: weeks * 7 }, (_, i) => plus(start, i)).map((d) => {
          const rows = entries(c, d, false);
          return <button key={d} className={d.slice(0, 7) === month ? "" : "far"} aria-pressed={d === day} aria-current={d === today ? "date" : undefined} aria-label={`${say(d, lang, { weekday: "long", day: "numeric", month: "long" })}, ${rows.length}`} onClick={() => pick(d)}>{+d.slice(8)}<em>{rows.slice(0, 3).map((e) => <i key={e.key} className={tone(c.people, e.who)} />)}</em></button>;
        })}
      </div>
      <section><h2>{say(day, lang, { weekday: "long", day: "numeric", month: "long" })}</h2>
        {on.length + due.length + train.length ? <ul>{on.map((e) => <EventRow key={e.id} e={e} day={day} c={c} />)}{train.map((s) => <SessionRow key={s.id} s={s} c={c} named />)}{due.map((d) => d.day === day ? <TodoRow key={d.id} d={d} c={c} /> : <li key={d.id}><Line c={c} x={entries({ ...c, events: [], sessions: [], todos: [d] }, day)[0]} /></li>)}</ul> : <p className="mute">{t.nothing}</p>}
      </section>
    </>
  );
}

function Week({ day, whose, open, ...c }: Part & { whose: string; open: (d: string) => void }) {
  const { t, lang, today } = c, start = monday(day), days = Array.from({ length: 7 }, (_, i) => plus(start, i)), daily = onDay(c.events, plus(start, 6)).filter((e) => e.rep === "day");
  return (
    <>
      {daily.length > 0 && <p className="daily">{t.daily}: {daily.map((e) => [e.name, e.time].filter(Boolean).join(" ")).join(", ")}</p>}
      <div className="week">{days.map((d) => { const rows = entries(c, d, false), full = say(d, lang, { weekday: "long", day: "numeric", month: "long" }); return (
        <div key={d} className={d === today ? "now" : d < today ? "past" : ""}>
          <button className="d" aria-label={full} aria-current={d === today ? "date" : undefined} onClick={() => open(d)}>{say(d, lang, { weekday: "short" }).replace(".", "")}<b>{+d.slice(8)}</b></button>
          <div className="list">{rows.length ? rows.map((x) => <Line key={x.kind + x.key} x={x} c={c} />) : <p>{t.none7}</p>}</div>
          <Plus label={t.addOn(full)} onClick={() => fresh(c, d, null, whose)} />
        </div>
      ); })}</div>
    </>
  );
}

/** Puts things that overlap side by side. */
function columns(list: Entry[]) {
  const out: { x: Entry; from: number; to: number; col: number; of: number }[] = [];
  let group: typeof out = [], end = -1;
  const close = () => { const of = Math.max(...group.map((g) => g.col)) + 1; group.forEach((g) => (g.of = of)); group = []; };
  for (const x of list) {
    const from = minutes(x.time!), to = Math.min(1440, from + Math.max(30, x.mins));
    if (group.length && from >= end) { close(); end = -1; }
    let col = 0; while (group.some((g) => g.col === col && g.to > from)) col++;
    const one = { x, from, to, col, of: 1 }; group.push(one); out.push(one); end = Math.max(end, to);
  }
  if (group.length) close();
  return out;
}
function Day({ day, pick, whose, ...c }: Part & { whose: string }) {
  const { t, lang, today } = c, all = entries(c, day), timed = columns(all.filter((x) => x.time)), rest = all.filter((x) => !x.time), start = monday(day);
  const from = Math.min(6, ...timed.map((b) => Math.floor(b.from / 60))), to = Math.max(21, ...timed.map((b) => Math.ceil(b.to / 60))), y = (m: number) => ((m - from * 60) / 60) * HOUR;
  return (
    <>
      <div className="days">{Array.from({ length: 7 }, (_, i) => plus(start, i)).map((d) => <button key={d} aria-pressed={d === day} aria-current={d === today ? "date" : undefined} aria-label={say(d, lang, { weekday: "long", day: "numeric", month: "long" })} onClick={() => pick(d)}>{say(d, lang, { weekday: "short" }).slice(0, 2)}<b>{+d.slice(8)}</b></button>)}</div>
      {rest.length > 0 && <div className="list" style={{ marginTop: 10 }}>{rest.map((x) => <Line key={x.kind + x.key} x={x} c={c} />)}</div>}
      <div className="hours">
        {Array.from({ length: to - from }, (_, i) => from + i).map((h) => <button key={h} style={{ height: HOUR }} aria-label={t.addOn(`${clock(h * 60)}`)} onClick={() => fresh(c, day, clock(h * 60), whose)}>{clock(h * 60)}</button>)}
        {timed.map((b) => <button key={b.x.kind + b.x.key} className={`blk ${tone(c.people, b.x.who)} ${b.x.kind} ${b.x.done ? "done" : ""}`} onClick={b.x.open} style={{ top: y(b.from), height: y(b.to) - y(b.from), left: `calc(50px + (100% - 50px) * ${b.col / b.of})`, width: `calc((100% - 50px) / ${b.of})` }}>{b.x.name}{b.to - b.from >= 45 && <small>{[b.x.time, b.x.place, b.x.who].filter(Boolean).join(", ")}</small>}</button>)}
        {day === today && c.now >= from * 60 && c.now <= to * 60 && <hr style={{ top: y(c.now) }} />}
      </div>
    </>
  );
}

export function Calendar({ day, pick, ...all }: Part) {
  const { t, lang, today, people } = all, [view, setView] = useState<View>("week"), [whose, setWhose] = useState("");
  useEffect(() => { try { const v = localStorage.getItem("view"); if (v === "day" || v === "week" || v === "month") setView(v); } catch {} }, []);
  const see = (v: View) => { setView(v); try { localStorage.setItem("view", v); } catch {} };
  const mine = <T extends { who: string }>(l: T[]) => (whose ? l.filter((x) => !x.who || x.who === whose) : l), c: Ctx = { ...all, events: mine(all.events), todos: mine(all.todos), sessions: mine(all.sessions) };
  function step(n: number) {
    if (view !== "month") return pick(plus(day, view === "week" ? n * 7 : n));
    const first = iso(new Date(+day.slice(0, 4), +day.slice(5, 7) - 1 + n, 1, 12)); pick(first.slice(0, 7) === today.slice(0, 7) ? today : first);
  }
  const start = monday(day), end = plus(start, 6), short = (d: string) => say(d, lang, { day: "numeric", month: "short" });
  const title = view === "month" ? say(day, lang, { month: "long", year: "numeric" }) : view === "week" ? `${short(start)} – ${short(end)}` : say(day, lang, { weekday: "long", day: "numeric", month: "long" });
  const here = view === "month" ? day.slice(0, 7) === today.slice(0, 7) : view === "week" ? start === monday(today) : day === today;
  return (
    <>
      <div className="views" role="group">{(["day", "week", "month"] as const).map((v) => <button key={v} aria-pressed={v === view} onClick={() => see(v)}>{t.views[v]}</button>)}</div>
      {people.length > 1 && <div className="whose" role="group" aria-label={t.who}>{["", ...people].map((p) => <button key={p} aria-pressed={p === whose} onClick={() => setWhose(p)}>{p && <i className={tone(people, p)} />}{p || t.all}</button>)}</div>}
      <div className="month">
        <button onClick={() => step(-1)} aria-label={t.prev}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
        <h2>{title}{!here && <button onClick={() => pick(today)}>{t.toToday}</button>}</h2>
        <button onClick={() => step(1)} aria-label={t.nxt}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
      </div>
      {view === "month" ? <Month {...c} day={day} pick={pick} /> : view === "week" ? <Week {...c} day={day} pick={pick} whose={whose} open={(d) => { pick(d); see("day"); }} /> : <Day {...c} day={day} pick={pick} whose={whose} />}
    </>
  );
}
