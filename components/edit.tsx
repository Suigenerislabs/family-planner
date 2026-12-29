import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { CATS } from "@/lib/groceries";
import type { Kind } from "@/lib/plan";
import { plus } from "@/lib/days";
import type { Event, Habit, Item, Op, Rep, Session, Todo } from "@/lib/types";
import { flip } from "./habits";
import { say as word, type Ctx } from "./planner";

export type Editing = { t: "item"; row: Item } | { t: "event"; row: Event; day: string; fresh?: boolean } | { t: "todo"; row: Todo } | { t: "session"; row: Session; fresh?: boolean } | { t: "habit"; row: Habit; fresh?: boolean };
const REMIND = [null, 0, 10, 30, 60, 120, 1440];
const LONG = [15, 30, 45, 60, 90, 120, 180, 240, 360, 480];

export function Edit({ what, close, t, people, send, say, ...c }: Ctx & { what: Editing; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null), [ask, setAsk] = useState(false), { row } = what;
  const own = what.t === "todo" || what.t === "habit" ? what.row : null, [mine, setMine] = useState(!!own?.mine), self = people.includes(c.me) ? c.me : "", [place, setPlace] = useState(what.t === "event" ? what.row.place ?? "" : ""), [prio, setPrio] = useState(what.t === "todo" ? what.row.prio ?? 0 : 0);
  /** iPhones make a chosen date hard to clear, so there is a button for it. */
  const noDate = (e: MouseEvent<HTMLButtonElement>) => { const f = e.currentTarget.form!; for (const k of ["day", "time", "rep"]) (f.elements.namedItem(k) as HTMLInputElement).value = ""; };
  useEffect(() => { box.current?.showModal(); }, []);
  const shut = () => box.current?.close();
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), g = (k: string) => String(f.get(k) ?? "").trim(), name = g("name"), id = row.id;
    if (what.t === "session") {
      const s = what.row;
      send([{ t: "session", id, kind: g("kind") as Kind, day: g("day"), time: g("time").slice(0, 5) || null, km: Math.round((parseFloat(g("km")) || 0) * 10) / 10, mins: Math.round(+g("mins") || 0), note: g("note"), who: what.fresh || people.length ? g("who") || s.who : s.who, ...(what.fresh ? { goal: s.goal } : {}), ...(s.on ? { felt: +g("felt") || null, said: g("said") } : {}) }]);
      return shut();
    }
    if (!name) return;
    if (what.t === "habit") send([{ t: "habit", id, name, mine, who: mine ? self : people.length ? g("who") : what.row.who, ...(what.fresh ? { day: what.row.day } : {}) }]);
    else if (what.t === "item") send([{ t: "item", id, name, qty: g("qty"), cat: g("cat") }]);
    else if (what.t === "todo") { const time = g("time").slice(0, 5) || null, rep = g("rep") as Rep; send([{ t: "todo", id, name, day: g("day") || (time || rep ? c.today : null), time, rep, remind: time && g("remind") ? +g("remind") : null, prio, mine, who: mine ? self : people.length ? g("who") : what.row.who }]); }
    else { const time = g("time").slice(0, 5) || null, moved = g("day") !== what.row.day; send([{ t: "event", id, name, day: g("day"), time, mins: +g("mins"), remind: g("remind") && time ? +g("remind") : null, rep: g("rep") as Rep, who: g("who"), note: g("note"), place, ...(moved ? { skip: [] } : {}) }]); }
    shut();
  }
  function remove() {
    const { by, ran, ...rest } = row as typeof row & { ran?: number };
    const label = what.t === "session" ? t.kindsRun[what.row.kind] : what.row.name;
    send([{ t: what.t, id: row.id, gone: true } as Op]); say(t.removed(label), () => send([{ t: what.t, ...rest, gone: false } as Op])); shut();
  }
  function skip() {
    if (what.t !== "event") return;
    const old = what.row.skip; send([{ t: "event", id: row.id, skip: [...old, what.day] }]); say(t.removed(what.row.name), () => send([{ t: "event", id: row.id, skip: old }])); shut();
  }
  const who = (v: string, none = t.all) => people.length > 0 && <label>{t.who}<select name="who" defaultValue={v}><option value="">{none}</option>{[...new Set([...people, ...(v ? [v] : [])])].map((p) => <option key={p}>{p}</option>)}</select></label>;
  // Only whoever made a thing can keep it to themselves, so that nothing disappears from the other phone.
  const sees = own && (own.mine || own.by === c.me || ("fresh" in what && what.fresh)) && <fieldset><legend>{t.seenBy}</legend><div className="views">{[true, false].map((v) => <button type="button" key={String(v)} aria-pressed={v === mine} onClick={() => setMine(v)}>{v ? t.onlyYou : t.bothOfUs}</button>)}</div></fieldset>;
  const repeat = (v: Rep) => <label>{t.rep}<select name="rep" defaultValue={v}>{(["", "day", "week", "month", "year"] as const).map((r) => <option key={r} value={r}>{t.reps[r]}</option>)}</select></label>;
  const remind = (v: number | null, zero = t.reminds(0)) => <label>{t.remind}<select name="remind" defaultValue={v ?? ""}>{[...new Set([...REMIND, v])].sort((a, b) => (a ?? -1) - (b ?? -1)).map((m) => <option key={String(m)} value={m ?? ""}>{m === 0 ? zero : t.reminds(m)}</option>)}</select></label>;
  const e = what.t === "event" ? what.row : null;
  return (
    <dialog ref={box} onClose={close} onClick={(x) => { if (x.target === box.current) shut(); }}>
      <form onSubmit={save}>
        {what.t !== "session" ? <label>{t.name}<input name="name" defaultValue={what.row.name} maxLength={120} required /></label> : <>
          <label>{t.kind}<select name="kind" defaultValue={what.row.kind}>{Object.entries(t.kindsRun).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <div className="two"><label>{t.day}<input type="date" name="day" defaultValue={what.row.day} required /></label><label>{t.time}<input type="time" name="time" defaultValue={what.row.time ?? ""} /></label></div>
          <div className="two"><label>{t.km}<input name="km" type="number" step="0.1" min="0" max="400" inputMode="decimal" defaultValue={what.row.km || ""} /></label><label>{t.minutes}<input name="mins" type="number" min="0" max="1440" inputMode="numeric" defaultValue={what.row.mins || ""} /></label></div>
          {what.fresh && who(what.row.who)}<label>{t.note}<input name="note" defaultValue={what.row.note} maxLength={500} /></label>
          {what.row.on && <><label>{t.felt}<select name="felt" defaultValue={what.row.felt ?? ""}><option value="" />{t.feels.map((f, i) => <option key={f} value={i + 1}>{f}</option>)}</select></label><label>{t.said} {t.both}<input name="said" defaultValue={what.row.said} maxLength={500} /></label></>}
        </>}
        {what.t === "item" && <><label>{t.qty}<input name="qty" defaultValue={what.row.qty} maxLength={40} /></label><label>{t.aisle}<select name="cat" defaultValue={what.row.cat}>{CATS.map((c) => <option key={c} value={c}>{t.cats[c]}</option>)}</select></label></>}
        {what.t === "todo" && <>
          <fieldset><legend>{t.prio}</legend><div className="views three">{[1, 0, -1].map((n) => <button type="button" key={n} aria-pressed={n === prio} onClick={() => setPrio(n)}>{t.prios[1 - n]}</button>)}</div></fieldset>
          <div className="two"><label>{t.day}<input type="date" name="day" defaultValue={what.row.day ?? ""} /></label><label>{t.time}<input type="time" name="time" defaultValue={what.row.time ?? ""} /></label></div>
          <div className="two">{remind(what.row.time ? what.row.remind : 0, t.atTime)}{repeat(what.row.rep ?? "")}</div>
          <button type="button" className="link nodate" onClick={noDate}>{t.dateOff}</button>
          {sees}{!mine && who(what.row.who)}
        </>}
        {what.t === "habit" && <>{sees}{!mine && who(what.row.who, t.together)}{!what.fresh && <fieldset><legend>{t.last7}</legend><div className="wd">{Array.from({ length: 7 }, (_, i) => plus(c.today, i - 6)).map((d) => <button type="button" key={d} aria-label={word(d, c.lang, { weekday: "long", day: "numeric", month: "long" })} aria-pressed={c.marks.some((m) => m.habit === row.id && m.day === d)} onClick={() => send(flip(c, row.id, d))}>{word(d, c.lang, { weekday: "short" }).slice(0, 2)}</button>)}</div></fieldset>}</>}
        {e && <>
          <div className="two"><label>{t.day}<input type="date" name="day" defaultValue={e.day} required /></label><label>{t.time}<input type="time" name="time" defaultValue={e.time ?? ""} /></label></div>
          <div className="two"><label>{t.long}<select name="mins" defaultValue={e.mins}>{[...new Set([...LONG, e.mins])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{t.mins(m)}</option>)}</select></label>{repeat(e.rep)}</div>
          {remind(e.time ? e.remind : 30)}
          <label>{t.place}<input value={place} onChange={(x) => setPlace(x.target.value)} list="places" maxLength={200} autoComplete="off" placeholder={t.placeHint} /></label>
          <datalist id="places">{[...new Set(c.events.map((x) => x.place).filter(Boolean))].map((x) => <option key={x} value={x} />)}</datalist>
          {place.trim() && <a className="link golink" href={`https://maps.apple.com/?q=${encodeURIComponent(place.trim())}`} target="_blank" rel="noreferrer noopener">{t.openMap}</a>}
          {who(e.who)}<label>{t.note}<input name="note" defaultValue={e.note} maxLength={500} /></label>
        </>}
        <button className="main">{t.save}</button>
        {ask ? <><button type="button" className="off" onClick={skip}>{t.delOne}</button><button type="button" className="off" onClick={remove}>{t.delAll}</button></>
          : !("fresh" in what && what.fresh) && <button type="button" className="off" onClick={() => (e?.rep ? setAsk(true) : remove())}>{what.t === "item" ? t.remove : t.del}</button>}
        <button type="button" className="plain" onClick={shut}>{t.close}</button>
      </form>
    </dialog>
  );
}
