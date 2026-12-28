import { useMemo, useState, type FormEvent } from "react";
import { gap, monday, plus } from "@/lib/days";
import { buildPlan, type Plan } from "@/lib/plan";
import type { Goal, Op, Session } from "@/lib/types";
import { Year } from "./habits";
import { say, type Ctx } from "./planner";
import { km, SessionRow } from "./rows";

export const trainTitle = ({ t, today }: Ctx, goal?: Goal) => (goal ? t.toGo(Math.floor(gap(today, goal.day) / 7), gap(today, goal.day)) : t.noGoal);

export function Training({ goal, pick, ...c }: Ctx & { goal?: Goal; pick: (id: string) => void }) {
  const { t, goals } = c, [making, setMaking] = useState(false);
  return (
    <>
      {(goals.length > 1 || (goal && making)) && <div className="who">{goals.map((g) => <button key={g.id} aria-pressed={!making && g.id === goal?.id} onClick={() => { setMaking(false); pick(g.id); }}>{g.who || g.name}</button>)}</div>}
      {goal && !making ? <Road key={goal.id} {...c} goal={goal} more={() => setMaking(true)} /> : <Setup {...c} done={(id) => { setMaking(false); pick(id); }} />}
      {!making && <Year who={goal?.who ?? c.me} c={c} />}
      {goal && !making && <p className="mute care">{t.care}</p>}
    </>
  );
}

function Road({ goal, more, ...c }: Ctx & { goal: Goal; more: () => void }) {
  const { t, lang, today, send } = c, mine = c.sessions.filter((s) => s.goal === goal.id), [sure, setSure] = useState(false);
  const first = mine[0] ? monday(mine.reduce((a, s) => (s.day < a ? s.day : a), mine[0].day)) : monday(today), here = monday(today), last = monday(goal.day);
  const weeks = Array.from({ length: Math.max(1, gap(first, last) / 7 + 1) }, (_, i) => { const w = plus(first, i * 7), rows = mine.filter((s) => monday(s.day) === w); return { w, rows, plan: rows.reduce((n, s) => n + s.km, 0), ran: rows.reduce((n, s) => n + (s.on ? s.ran ?? s.km : 0), 0) }; });
  const [open, setOpen] = useState(here < first ? first : here > last ? last : here), top = Math.max(1, ...weeks.map((w) => Math.max(w.plan, w.ran))), week = weeks.find((w) => w.w === open) ?? weeks[0];
  const done = mine.filter((s) => s.on && s.felt).sort((a, b) => b.day.localeCompare(a.day)), soon = mine.filter((s) => !s.on && s.day >= today && s.day <= plus(today, 7) && s.kind !== "race" && s.km > 2);
  // Offer a lighter week once, when the last two sessions both felt too hard and nothing has been lightened since.
  const heavy = done.length > 1 && done[0].felt === 5 && done[1].felt === 5 && gap(done[0].day, today) < 5 && soon.length > 0;
  function lighten() {
    const old = soon.map((s) => ({ t: "session" as const, id: s.id, km: s.km })), mark = done[0];
    send([...soon.map((s) => ({ t: "session" as const, id: s.id, km: Math.max(2, Math.round(s.km * 1.6) / 2) })), { t: "session", id: mark.id, felt: 4 }]);
    c.say(t.lighterDone, () => send([...old, { t: "session", id: mark.id, felt: 5 }]));
  }
  function stop() {
    if (!sure) return setSure(true);
    const { by, ...g } = goal, rows = mine.map(({ by, ran, ...s }) => s);
    send([...rows.map((s): Op => ({ t: "session", id: s.id, gone: true })), { t: "goal", id: g.id, gone: true }]);
    c.say(t.planGone, () => send([{ t: "goal", ...g, gone: false }, ...rows.map((s): Op => ({ t: "session", ...s, gone: false }))]));
  }
  const blank = (): Session => ({ id: crypto.randomUUID(), goal: goal.id, who: goal.who, day: open <= today && today <= plus(open, 6) ? today : open, time: null, kind: "easy", km: 0, mins: 0, note: "", on: null, felt: null, said: "", ran: null, by: "" });
  return (
    <>
      <div className="climb" role="group" aria-label={t.chart}>
        {weeks.map((w) => (
          <button key={w.w} aria-pressed={w.w === open} aria-label={`${t.weekOf(say(w.w, lang, { day: "numeric", month: "long" }))}, ${km(w.plan)} km`} onClick={() => setOpen(w.w)}>
            <span style={{ height: `${Math.max(4, (Math.max(w.plan, w.ran) / top) * 100)}%` }}><i style={{ height: `${w.ran ? Math.min(100, (w.ran / Math.max(w.plan, w.ran)) * 100) : 0}%` }} /></span>
            {w.w === here && <em />}
          </button>
        ))}
      </div>
      <div className="ends"><span>{say(first, lang, { day: "numeric", month: "short" })}</span><span>{say(goal.day, lang, { day: "numeric", month: "short" })}</span></div>
      {c.watch.filter((w) => w.error && w.who === goal.who.toLowerCase()).map((w) => <p key={w.who} className="hint">{w.error === "key" ? t.watchKey(goal.who) : t.watchAway(goal.who)}</p>)}
      {heavy && <div className="hint"><p>{t.lighter}</p><button onClick={lighten}>{t.lighterDo}</button></div>}
      <section><h2>{open === here ? t.week : t.weekOf(say(open, lang, { day: "numeric", month: "long" }))}<span>{t.ofKm(km(week.ran), km(week.plan))}</span></h2>
        {week.rows.length ? <ul>{[...week.rows].sort((a, b) => a.day.localeCompare(b.day)).map((s) => <SessionRow key={s.id} s={s} c={c} />)}</ul> : <p className="mute">{t.noneWeek}</p>}
        <button className="link" onClick={() => c.edit({ t: "session", row: blank(), fresh: true })}>{t.addSess}</button>
      </section>
      <div className="after"><button className="link" onClick={more}>{t.noGoal}</button><button className="link" onClick={stop}>{sure ? t.stopSure : t.stop}</button></div>
    </>
  );
}

function Setup({ done, ...c }: Ctx & { done: (id: string) => void }) {
  const { t, lang, today, people, me, send } = c, names = [...new Set([...people, ...(people.length ? [] : [me])])].filter(Boolean);
  const [f, setF] = useState({ who: names.includes(me) ? me : names[0] ?? "", name: "", race: "", km: "42.2", weekly: "", longest: "" }), [runs, setRuns] = useState([2, 4, 6]), [long, setLong] = useState(0), [strong, setStrong] = useState([1]);
  const [plan, setPlan] = useState<Plan | null>(null), [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }), n = (s: string) => parseFloat(s.replace(",", ".")) || 0;
  const days = useMemo(() => [1, 2, 3, 4, 5, 6, 0].map((wd) => ({ wd, short: say(plus("2027-01-03", wd), lang, { weekday: "short" }).slice(0, 2), full: say(plus("2027-01-03", wd), lang, { weekday: "long" }) })), [lang]);
  const flip = (l: number[], wd: number) => (l.includes(wd) ? l.filter((x) => x !== wd) : [...l, wd]);
  function make(e: FormEvent) {
    e.preventDefault();
    const all = [...new Set([...runs, long])];
    if (all.length < 2) return setError(t.few);
    if (!f.race || f.race <= today) return setError(t.past);
    setError(""); setPlan(buildPlan({ from: c.now < 600 ? today : plus(today, 1),   // after ten in the morning, start tomorrow
      race: f.race, km: n(f.km), weekly: n(f.weekly), longest: n(f.longest), runs: all, long, strength: strong })); scrollTo(0, 0);
  }
  function start() {
    const id = crypto.randomUUID();
    send([{ t: "goal", id, name: f.name.trim() || t.race, day: f.race, km: Math.round(n(f.km) * 10) / 10, who: f.who }, ...plan!.sessions.map((s): Op => ({ t: "session", id: crypto.randomUUID(), goal: id, who: f.who, ...s, km: Math.round(s.km * 10) / 10 }))]);
    done(id);
  }
  if (plan) return (
    <section className="look"><p>{t.sum(plan.weeks, km(plan.peakLong), km(plan.peakWeek))}</p>{!plan.enough && <p className="hint">{t.short}</p>}<p className="mute">{t.care}</p>
      <button className="main" onClick={start}>{t.start}</button><button className="link" onClick={() => setPlan(null)}>{t.again}</button></section>
  );
  return (
    <form className="setup" onSubmit={make}>
      <p>{t.noGoalMore}</p>
      <button type="button" className="pickrace" onClick={() => setF({ ...f, name: t.ctm.split(",")[0], race: "2027-05-23", km: "42.2" })}>{t.ctm}</button>
      {names.length > 1 && <fieldset><legend>{t.forWho}</legend><div className="who">{names.map((p) => <button type="button" key={p} aria-pressed={p === f.who} onClick={() => setF({ ...f, who: p })}>{p}</button>)}</div></fieldset>}
      <label>{t.race}<input value={f.name} onChange={set("name")} maxLength={120} required /></label>
      <div className="two"><label>{t.raceDay}<input type="date" value={f.race} onChange={set("race")} required /></label><label>{t.dist}<input inputMode="decimal" value={f.km} onChange={set("km")} required /></label></div>
      <div className="two"><label>{t.nowWeek}<input inputMode="decimal" value={f.weekly} onChange={set("weekly")} required /></label><label>{t.nowLong}<input inputMode="decimal" value={f.longest} onChange={set("longest")} required /></label></div>
      {([[t.runDays, runs, setRuns], [t.strong, strong, setStrong]] as const).map(([label, list, put]) => <fieldset key={label}><legend>{label}</legend><div className="wd">{days.map((d) => <button type="button" key={d.wd} aria-label={d.full} aria-pressed={list.includes(d.wd)} onClick={() => put(flip(list, d.wd))}>{d.short}</button>)}</div></fieldset>)}
      <label>{t.longDay}<select value={long} onChange={(e) => setLong(+e.target.value)}>{days.map((d) => <option key={d.wd} value={d.wd}>{d.full}</option>)}</select></label>
      {error && <p className="hint" role="alert">{error}</p>}
      <button className="main">{t.make}</button>
    </form>
  );
}
