import { useEffect, useState } from "react";
import { fit, mineToday, prio, type Level, type Mood } from "@/lib/energy";
import type { Op } from "@/lib/types";
import type { Ctx } from "./planner";
import { Habits, Year } from "./habits";
import { AddTo, AddTodo } from "./lists";
import { TodoRow } from "./rows";

const KEY = "mood";
export function readMood(today: string): Mood | null { try { const m = JSON.parse(localStorage.getItem(KEY) ?? "null"); return m?.day === today && m.moved ? m : null; } catch { return null; } }

/** One person's own page: private tasks and habits, and a day that fits their energy. */
export function Mine({ mood, setMood, ...c }: Ctx & { mood: Mood | null; setMood: (m: Mood | null) => void }) {
  const { t, today, todos, send } = c, [open, setOpen] = useState(false), [adding, setAdding] = useState<string | null>(null);   // the day to add for, or none
  useEffect(() => { setMood(readMood(today)); }, [today]);
  const now = mineToday(todos, today), done = todos.filter((d) => d.mine && d.on === today), later = todos.filter((d) => d.mine && !d.on && d.day && d.day > today).sort((a, b) => a.day!.localeCompare(b.day!) || prio(b) - prio(a) || (a.time ?? "99").localeCompare(b.time ?? "99")), some = todos.filter((d) => d.mine && !d.on && !d.day).sort((a, b) => prio(b) - prio(a));
  const shared = todos.filter((d) => !d.mine && !d.on && c.me && d.who === c.me), level = mood?.level ?? null;
  const keep = (m: Mood | null) => { setMood(m); try { if (m) localStorage.setItem(KEY, JSON.stringify(m)); else localStorage.removeItem(KEY); } catch {} };
  function pick(l: Level) {
    const was = mood, old = new Map(todos.map((d) => [d.id, d.day])), { ops, mood: next, count } = fit(l, todos, c.events, today, mood);
    send(ops); keep(next);
    if (ops.length) c.say(l === "full" ? t.moodBack : t.moodMoved(count), () => { send(ops.map((o): Op => ({ t: "todo", id: o.id, day: old.get(o.id) ?? null }))); keep(was); });
  }
  return (
    <>
      <section className="mood"><h2>{t.mood}</h2>
        <div role="group" aria-label={t.mood}>{(["low", "half", "full"] as const).map((l) => <button key={l} aria-pressed={l === level} onClick={() => pick(l)}>{t.moods[l]}</button>)}</div>
        <p className="mute">{level ? t.moodSay[level] : t.moodAsk}</p>
      </section>
      <section><h2>{t.tabs.today}<AddTo label={t.tabs.today} c={c} onClick={() => setAdding(today)} /></h2>{now.length + done.length ? <ul>{[...now, ...done].map((d) => <TodoRow key={d.id} d={d} c={c} own />)}</ul> : <p className="mute">{level === "low" ? t.moodRest : t.mineNone}</p>}</section>
      <section><h2>{t.mineSome}<AddTo label={t.mineSome} c={c} onClick={() => setAdding("")} /></h2>{some.length > 0 ? <ul>{some.map((d) => <TodoRow key={d.id} d={d} c={c} own />)}</ul> : <p className="mute">{t.listMineNone}</p>}</section>
      {later.length > 0 && <section><h2>{t.mineLater}</h2><ul>{(open ? later : later.slice(0, 6)).map((d) => <TodoRow key={d.id} d={d} c={c} own moved={mood?.moved[d.id] === d.day} />)}</ul>{later.length > 6 && !open && <button className="link" onClick={() => setOpen(true)}>{t.mineAll(later.length)}</button>}</section>}
      <Habits {...c} mine />
      {shared.length > 0 && <section><h2>{t.mineShared}</h2><ul>{shared.map((d) => <TodoRow key={d.id} d={d} c={c} />)}</ul></section>}
      {adding !== null && <AddTodo mine day={adding} c={c} close={() => setAdding(null)} />}
      <Year who={c.me} c={c} />
    </>
  );
}
