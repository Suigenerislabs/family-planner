import { useEffect, useRef, useState, type FormEvent } from "react";
import { CATS } from "@/lib/groceries";
import type { Event, Item, Op, Rep, Todo } from "@/lib/types";
import type { Ctx } from "./planner";

export type Editing = { t: "item"; row: Item } | { t: "event"; row: Event; day: string } | { t: "todo"; row: Todo };
const LONG = [15, 30, 45, 60, 90, 120, 180, 240, 360, 480];

export function Edit({ what, close, t, people, send, say }: Ctx & { what: Editing; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null), [ask, setAsk] = useState(false), { row } = what;
  useEffect(() => { box.current?.showModal(); }, []);
  const shut = () => box.current?.close();
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), g = (k: string) => String(f.get(k) ?? "").trim(), name = g("name"), id = row.id;
    if (!name) return;
    if (what.t === "item") send([{ t: "item", id, name, qty: g("qty"), cat: g("cat") }]);
    else if (what.t === "todo") send([{ t: "todo", id, name, day: g("day") || null, who: g("who") }]);
    else { const time = g("time").slice(0, 5) || null, moved = g("day") !== what.row.day; send([{ t: "event", id, name, day: g("day"), time, mins: +g("mins"), rep: g("rep") as Rep, who: g("who"), note: g("note"), ...(moved ? { skip: [] } : {}) }]); }
    shut();
  }
  function remove() {
    const { by, ...rest } = row;
    send([{ t: what.t, id: row.id, gone: true } as Op]); say(t.removed(row.name), () => send([{ t: what.t, ...rest, gone: false } as Op])); shut();
  }
  function skip() {
    if (what.t !== "event") return;
    const old = what.row.skip; send([{ t: "event", id: row.id, skip: [...old, what.day] }]); say(t.removed(row.name), () => send([{ t: "event", id: row.id, skip: old }])); shut();
  }
  const who = (v: string) => people.length > 0 && <label>{t.who}<select name="who" defaultValue={v}><option value="">{t.all}</option>{[...new Set([...people, ...(v ? [v] : [])])].map((p) => <option key={p}>{p}</option>)}</select></label>;
  const e = what.t === "event" ? what.row : null;
  return (
    <dialog ref={box} onClose={close} onClick={(x) => { if (x.target === box.current) shut(); }}>
      <form onSubmit={save}>
        <label>{t.name}<input name="name" defaultValue={row.name} maxLength={120} required /></label>
        {what.t === "item" && <><label>{t.qty}<input name="qty" defaultValue={what.row.qty} maxLength={40} /></label><label>{t.aisle}<select name="cat" defaultValue={what.row.cat}>{CATS.map((c) => <option key={c} value={c}>{t.cats[c]}</option>)}</select></label></>}
        {what.t === "todo" && <><label>{t.day}<input type="date" name="day" defaultValue={what.row.day ?? ""} /></label>{who(what.row.who)}</>}
        {e && <>
          <div className="two"><label>{t.day}<input type="date" name="day" defaultValue={e.day} required /></label><label>{t.time}<input type="time" name="time" defaultValue={e.time ?? ""} /></label></div>
          <div className="two"><label>{t.long}<select name="mins" defaultValue={e.mins}>{[...new Set([...LONG, e.mins])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{t.mins(m)}</option>)}</select></label><label>{t.rep}<select name="rep" defaultValue={e.rep}>{(["", "day", "week", "month", "year"] as const).map((r) => <option key={r} value={r}>{t.reps[r]}</option>)}</select></label></div>
          {who(e.who)}<label>{t.note}<input name="note" defaultValue={e.note} maxLength={500} /></label>
        </>}
        <button className="main">{t.save}</button>
        {ask ? <><button type="button" className="off" onClick={skip}>{t.delOne}</button><button type="button" className="off" onClick={remove}>{t.delAll}</button></>
          : <button type="button" className="off" onClick={() => (e?.rep ? setAsk(true) : remove())}>{what.t === "item" ? t.remove : t.del}</button>}
        <button type="button" className="plain" onClick={shut}>{t.close}</button>
      </form>
    </dialog>
  );
}
