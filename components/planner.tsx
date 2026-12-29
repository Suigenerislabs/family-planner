"use client";
import { SignOutButton, UserButton } from "@clerk/nextjs";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { date, iso, monday, plus } from "@/lib/days";
import { guessCat, parseLines } from "@/lib/groceries";
import { handOver, recipeOf, slotOf } from "@/lib/meals";
import type { Mood } from "@/lib/energy";
import { quick, type Kind } from "@/lib/quick";
import type { Data, Op, Past } from "@/lib/types";
import { useFamily } from "@/lib/use-family";
import { words, type Lang, type Words } from "@/lib/words";
import { Calendar } from "./calendar";
import { Edit, type Editing } from "./edit";
import { Label } from "./label";
import { Meals } from "./meals";
import { Mine, readMood } from "./mine";
import { Shopping } from "./shopping";
import { Today, todayTitle } from "./today";

export type Ctx = Data & {
  t: Words; lang: Lang; today: string; now: number; me: string; onWatch: string[]; watch: { who: string; error: string }[]; people: string[]; helper: boolean; picture: string | null; past: Past; often: { name: string; cat: string }[];
  send: (ops: Op[]) => void; edit: (e: Editing) => void; say: (text: string, undo?: () => void) => void; buy: (raw: string) => void; go: (tab: Tab) => void;
};
export type Tab = "today" | "mine" | "cal" | "meals" | "shop";
const TABS: Tab[] = ["today", "mine", "cal", "meals", "shop"];
const ICONS: Record<Tab, string> = { mine: "M12 3a4.500 4.500 0 1 0 0 9a4.500 4.500 0 0 0 0-9M4 21c0-4 3.500-6.500 8-6.500s8 2.500 8 6.500", meals: "M4 10h16v4a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7zM2 10h20M8 6c0-2 2-2 2-4M14 6c0-2 2-2 2-4", today: "M12 7a5 5 0 1 0 0 10a5 5 0 0 0 0-10M12 1v2M12 21v2M1 12h2M21 12h2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4", cal: "M4 6h16v14H4zM4 11h16M9 3v5M15 3v5", shop: "M4 9h16l-2 11H6zM8 9l4-6 4 6" };

/** The first visit loads before the service worker is running, so hand it the page and its code. */
async function keepForOffline() {
  await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const box = await caches.open("shell-1");   // the same name as in public/sw.js
  const files = performance.getEntriesByType("resource").map((r) => r.name).filter((n) => n.startsWith(`${location.origin}/_next/static/`));
  await Promise.all(["/", ...new Set(files)].map(async (f) => { if (f !== "/" && (await box.match(f))) return; const r = await fetch(f); if (r.ok && !r.redirected) await box.put(f, r); }));
}

export const say = (s: string, lang: Lang, o: Intl.DateTimeFormatOptions) => date(s).toLocaleDateString(lang === "af" ? "af-ZA" : "en-GB", o);

export function Planner() {
  const { state, data, waiting, problem, stranger, send } = useFamily();
  const [lang, setLang] = useState<Lang>("en"), [chosen, setTab] = useState<Tab>("today"), [clock, setClock] = useState<Date | null>(null);
  const [text, setText] = useState(""), [pick, setPick] = useState<Kind | null>(null), [on, setOn] = useState<number | null>(null), [rank, setRank] = useState<number | null>(null), [found, setFound] = useState(""), [own, setOwn] = useState<boolean | null>(null), [day, setDay] = useState(""), [editing, setEditing] = useState<Editing | null>(null), [mood, setMood] = useState<Mood | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null), timer = useRef(0);
  const helper = !!state?.helper, tab: Tab = helper ? "shop" : chosen;   // a helper only ever sees the list
  const t = words[lang];

  useEffect(() => {
    let l = navigator.language.startsWith("af") ? "af" : "en";
    try { l = localStorage.getItem("lang") ?? l; } catch {}
    setLang(l === "af" ? "af" : "en");
    const hash = () => { const h = location.hash.slice(1); setTab(TABS.includes(h as Tab) ? (h as Tab) : "today"); scrollTo(0, 0); };
    hash(); addEventListener("hashchange", hash);
    const tick = () => setClock(new Date()); tick(); const c = setInterval(tick, 30_000); document.addEventListener("visibilitychange", tick);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") keepForOffline().catch(() => {});
    return () => { removeEventListener("hashchange", hash); clearInterval(c); document.removeEventListener("visibilitychange", tick); };
  }, []);
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dataset.tab = tab; }, [lang, tab]);

  const people = state?.people ?? [], often = state?.often ?? [], today = clock ? iso(clock) : "", items = data.items;
  const tell = (text: string, undo?: () => void) => { clearTimeout(timer.current); setToast({ text, undo: undo && (() => { undo(); setToast(null); }) }); timer.current = window.setTimeout(() => setToast(null), 6000); };
  const guess = useMemo(() => (tab !== "shop" && text.trim() && clock ? quick(text.replace(/\s*!+\s*$/, "") || text, people, clock) : null), [text, tab, clock, state]);
  const kind: Kind = tab === "shop" ? "item" : pick ?? guess?.kind ?? "todo";

  const me = state?.me.name ?? "";
  useEffect(() => { if (today) setMood(readMood(today)); }, [today]);

  function buy(raw: string) {
    let said = false;
    const now = [...items];
    send(parseLines(raw).flatMap(({ name, qty }): Op[] => {
      const same = now.find((i) => (!helper || !i.done) && i.name.toLowerCase() === name.toLowerCase());
      if (same && !same.done) { if (!qty || qty === same.qty || (helper && same.by !== `+${state?.me.name}`)) { said = true; tell(t.dup(same.name)); return []; } return [{ t: "item", id: same.id, qty }]; }
      if (same) return [{ t: "item", id: same.id, done: false, qty }];
      const it = { id: crypto.randomUUID(), name, qty, cat: guessCat(name, often) };
      now.push({ ...it, by: "", done: false });
      return [{ t: "item", ...it }];
    }));
    if (!said) setToast(null);
  }
  const when = guess?.dated ? guess.day! : tab === "cal" && day ? day : guess?.day ?? today;   // on the calendar, no day typed means the day being looked at
  const loose = !!guess && !guess.dated && !guess.time && !guess.rep, due = !loose ? when : on === null ? null : plus(today, on), prio = rank ?? (/!\s*$/.test(text) ? 1 : 0);   // a to-do needs no day
  const clear = () => { setPick(null); setOn(null); setRank(null); setOwn(null); };
  const mine = own ?? tab === "mine";
  const linked = tab === "meals" && /https?:\/\/\S{6,}/.test(text);
  const supper = tab === "meals" && guess && !linked ? slotOf(guess.name) : null, evening = day && day >= today ? day : today;
  const mealDay = guess?.dated ? guess.day! : Array.from({ length: 14 }, (_, i) => plus(monday(evening) > today ? monday(evening) : today, i)).find((d) => !data.meals.some((m) => m.day === d && m.slot === (supper?.slot ?? "dinner"))) ?? today;
  function cook(name: string) {
    const known = recipeOf({ recipe: null, name }, data.recipes), id = crypto.randomUUID(), rid = known?.id ?? crypto.randomUUID();
    send([...(known ? [] : [{ t: "recipe" as const, id: rid, name }]), { t: "meal", id, name: known?.name ?? name, day: mealDay, slot: supper?.slot ?? "dinner", who: guess?.who ?? "", recipe: rid }, ...handOver(known, id, items)]);
    tell(t.mealOn(known?.name ?? name, say(mealDay, lang, { weekday: "long" })), () => send([{ t: "meal", id, gone: true }]));
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    if (linked) { setFound(text.trim()); return setText(""); }
    if (supper) { cook(supper.name); return setText(""); }
    if (kind === "item") buy(guess?.kind === "item" ? guess.name : text.replace(/^(buy|get|koop|kry)\s+/i, ""));
    else if (guess) {
      const id = crypto.randomUUID(), { time, mins, rep } = guess, plain = text.trim().replace(/\s*!+$/, ""), name = guess.kind === "item" ? plain[0]?.toUpperCase() + plain.slice(1) || guess.name : kind === "event" ? guess.name : guess.whole, self = (kind === "todo" ? mine : tab === "mine") && people.includes(me) ? me : "", who = guess.who || self;
      if (kind === "event") send([{ t: "event", id, name, day: when, time, mins, rep, who, place: guess.place, remind: time && rep !== "day" ? 30 : null }]);
      else send([{ t: "todo", id, name, day: due, time, rep, remind: time ? 0 : null, who, prio, mine }]);
    }
    setText(""); clear();
  }
  const ctx: Ctx = { t, lang, today, now: clock ? clock.getHours() * 60 + clock.getMinutes() : 0, ...data, me: state?.me.name ?? "", onWatch: state?.onWatch ?? [], watch: state?.watch ?? [], people, helper, picture: state?.picture ?? null, past: state?.past ?? { from: "", of: {} }, often, send, edit: setEditing, say: tell, buy, go: (x) => { location.hash = x === "today" ? "" : x; } };
  const typed = text.split(/\n|,/).pop()!.trim().toLowerCase(), listed = new Set(items.filter((i) => !i.done).map((i) => i.name.toLowerCase()));
  const chips = tab === "shop" ? often.filter((o) => !listed.has(o.name.toLowerCase()) && (!typed || o.name.toLowerCase().includes(typed))).slice(0, 6) : [];
  const ideas = tab === "meals" && text.trim() ? data.recipes.filter((r) => r.name.toLowerCase().includes((supper?.name ?? "").toLowerCase()) && r.name.toLowerCase() !== supper?.name.toLowerCase()).slice(0, 5) : [];
  const left = items.filter((i) => !i.done).length;

  const ours = tab === "today" && state?.picture;
  if (stranger != null) return <main className="door"><div><h1>{t.notFamily}</h1><p>{t.notFamilyMore(stranger)}</p><SignOutButton><button className="main">{t.out}</button></SignOutButton></div></main>;
  return (
    <>
      <header className={ours ? `${tab} ours` : tab}>
        {!ours && <Label tab={tab} hour={clock?.getHours() ?? 9} level={mood?.level} />}
        <div className="top"><button className="lang" onClick={() => { const l = lang === "en" ? "af" : "en"; setLang(l); try { localStorage.setItem("lang", l); } catch {} }}>{t.lang}</button><UserButton /></div>
        <h1>{!state || !today ? "\u00a0" : tab === "today" ? todayTitle(ctx) : tab === "cal" ? t.tabs.cal : tab === "meals" ? t.tabs.meals : tab === "mine" ? t.tabs.mine : t.title}</h1>
        <p>{!state || !today ? "\u00a0" : tab === "shop" ? (left ? t.left(left) : t.none) : tab === "mine" ? t.onlyYouSee : say(today, lang, { weekday: "long", day: "numeric", month: "long" })}</p>
        {ours && <img className="fam" src={`/api/picture?v=${state.picture}`} alt="" />}
      </header>
      <main>
        <p className="note" role="status">{problem === "offline" ? t.offline : problem === "trouble" ? t.trouble : problem === "refused" ? t.refused : ""}{waiting > 0 && problem ? ` ${t.waiting(waiting)}.` : ""}</p>
        {state && today && (tab === "today" ? <Today {...ctx} /> : tab === "mine" ? <Mine {...ctx} mood={mood} setMood={setMood} /> : tab === "cal" ? <Calendar {...ctx} day={day || today} pick={setDay} /> : tab === "meals" ? <Meals {...ctx} day={day || today} pick={setDay} found={found} clear={() => setFound("")} /> : <Shopping {...ctx} />)}
      </main>
      <footer>
        {toast && <div className="toast" role="status"><span>{toast.text}</span>{toast.undo && <button onClick={toast.undo}>{t.undo}</button>}</div>}
        {supper && <div className="guess"><p><b>{supper.name}</b><span>{say(mealDay, lang, { weekday: "short", day: "numeric", month: "short" })}</span><span>{t.slots[supper.slot]}</span>{guess?.who && <span>{guess.who}</span>}</p></div>}
        {ideas.length > 0 && <div className="chips">{ideas.map((r) => <button key={r.id} onClick={() => { cook(r.name); setText(""); }}>{r.name}</button>)}</div>}
        {guess && !supper && !linked && <div className="guess">
          <p><b>{guess.kind === "item" && kind !== "item" ? text.trim().replace(/\s*!+$/, "") : kind === "event" ? guess.name : guess.whole}</b>{kind !== "item" && [kind === "event" ? when : due].filter(Boolean).map((d) => <span key="d">{say(d!, lang, { weekday: "short", day: "numeric", month: "short" })}</span>)}{kind !== "item" && (guess.time || kind === "event") && <span>{guess.time ?? t.allDay}</span>}{kind !== "item" && guess.rep && <span>{t.reps[guess.rep]}</span>}{kind === "event" && guess.place && <span>{guess.place}</span>}{kind !== "item" && guess.who && <span>{guess.who}</span>}</p>
          <div>{(["event", "todo", "item"] as const).map((k) => <button key={k} type="button" aria-pressed={k === kind} onClick={() => setPick(k)}>{t.kinds[k]}</button>)}</div>
          {kind === "todo" && loose && <div role="group" aria-label={t.day}>{([null, 0, 1] as const).map((n) => <button key={String(n)} type="button" aria-pressed={n === on} onClick={() => setOn(n)}>{n === null ? t.noDate : n ? t.tomorrow : t.tabs.today}</button>)}</div>}
          {kind === "todo" && <div role="group" aria-label={t.prio}>{[1, 0, -1].map((n) => <button key={n} type="button" aria-pressed={n === prio} onClick={() => setRank(n)}>{t.prios[1 - n]}</button>)}</div>}
          {kind === "todo" && <div className="pair" role="group" aria-label={t.whichList}>{[false, true].map((v) => <button key={String(v)} type="button" aria-pressed={v === mine} onClick={() => setOwn(v)}>{v ? t.onlyYou : t.family}</button>)}</div>}
          {tab === "mine" && kind !== "todo" && <p className="sees">{t.bothSee}</p>}
        </div>}
        {chips.length > 0 && <div className="chips" aria-label={t.often}>{chips.map((c) => <button key={c.name} onClick={() => { buy(c.name); setText(""); }}>{c.name}</button>)}</div>}
        <form onSubmit={submit}><input value={text} onChange={(e) => { setText(e.target.value); if (!e.target.value) clear(); }} placeholder={tab === "shop" ? t.add : tab === "meals" ? t.mealType : tab === "mine" ? t.mineType : t.any} aria-label={tab === "shop" ? t.add : tab === "meals" ? t.mealType : tab === "mine" ? t.mineType : t.any} enterKeyHint="done" autoComplete="off" maxLength={tab === "shop" ? 2000 : 300} /><button className="main">{t.addB}</button></form>
        {!helper && <nav>{TABS.map((k) => <a key={k} href={k === "today" ? "#" : `#${k}`} aria-current={k === tab ? "page" : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[k]} /></svg>{t.tabs[k]}{k === "shop" && left > 0 && <i>{left}</i>}</a>)}</nav>}
      </footer>
      {editing && <Edit {...ctx} what={editing} close={() => setEditing(null)} />}
    </>
  );
}
