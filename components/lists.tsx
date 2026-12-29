import { useRef, useState, type FormEvent } from "react";
import { prio } from "@/lib/energy";
import type { Todo } from "@/lib/types";
import type { Ctx } from "./planner";
import { Lock, TodoRow } from "./rows";
import { Sheet } from "./sheet";

const FEW = 5;   // a long list that is seen every day is soon not read any more

/** The button that belongs to a list. */
export const AddTo = ({ label, c, onClick }: { label: string; c: Ctx; onClick: () => void }) => <button className="addto" aria-label={`${c.t.addB}: ${label}`} onClick={onClick}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>{c.t.addB}</button>;

/** Adds to-dos, one after the other. It stays open until someone closes it, and asks for nothing but a name. */
export function AddTodo({ mine: first, day = "", c, close }: { mine: boolean; day?: string; c: Ctx; close: () => void }) {
  const { t, people } = c, [mine, setMine] = useState(first), [rank, setRank] = useState(0), [name, setName] = useState(""), [added, setAdded] = useState<string[]>([]), box = useRef<HTMLInputElement>(null);
  function save(e: FormEvent<HTMLFormElement>) {
    const f = new FormData(e.currentTarget), plain = name.trim().replace(/\s*!+$/, "");
    if (plain) {
      const called = plain[0].toUpperCase() + plain.slice(1);
      c.send([{ t: "todo", id: crypto.randomUUID(), name: called, day: String(f.get("day") ?? "") || null, mine, who: mine ? (people.includes(c.me) ? c.me : "") : String(f.get("who") ?? ""), prio: /!\s*$/.test(name) ? 1 : rank }]);
      setAdded((a) => [called, ...a]); setName(""); setRank(0);
    }
    box.current?.focus();
    return false;
  }
  return (
    <Sheet submit={save} close={close}>{(shut) => <>
      <label htmlFor="addtodo">{t.addWhat}</label>
      <div className="line"><input id="addtodo" ref={box} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" enterKeyHint="done" placeholder={mine ? t.addMineHint : t.addOursHint} /><button className="main">{t.addB}</button></div>
      <p className="mute addedlist" role="status">{added.length > 0 ? `${t.addedNow}: ${added.slice(0, 3).join(", ")}${added.length > 3 ? `, +${added.length - 3}` : ""}` : ""}</p>
      <fieldset><legend>{t.whichList}</legend><div className="views">{[false, true].map((v) => <button type="button" key={String(v)} aria-pressed={v === mine} onClick={() => setMine(v)}>{v ? t.onlyYou : t.family}</button>)}</div></fieldset>
      <fieldset><legend>{t.prio}</legend><div className="views three">{[1, 0, -1].map((n) => <button type="button" key={n} aria-pressed={n === rank} onClick={() => setRank(n)}>{t.prios[1 - n]}</button>)}</div></fieldset>
      <div className="two"><label>{t.dayMaybe}<input type="date" name="day" defaultValue={day} /></label>{!mine && people.length > 0 && <label>{t.who}<select name="who" defaultValue=""><option value="">{t.all}</option>{people.map((p) => <option key={p}>{p}</option>)}</select></label>}</div>
      <button type="button" className={added.length ? "main" : "plain"} onClick={shut}>{added.length ? t.addDone : t.close}</button>
    </>}</Sheet>
  );
}

/** What is due comes first, then what matters most. What has a later day waits at the end. */
export function inOrder(todos: Todo[], today: string): Todo[] {
  const turn = (d: Todo) => (d.day ? (d.day <= today ? 0 : 2) : 1);
  return [...todos].sort((a, b) => turn(a) - turn(b) || (turn(a) === 2 ? a.day!.localeCompare(b.day!) : 0) || prio(b) - prio(a) || (a.time ?? "99").localeCompare(b.time ?? "99"));
}
/** The standing list on Today: the family's, or one person's own. */
export function TodoList({ mine, c }: { mine: boolean; c: Ctx }) {
  const { t, today, todos } = c, [all, setAll] = useState(false), [adding, setAdding] = useState(false), name = mine ? t.listMine : t.listOurs;
  const open = inOrder(todos.filter((d) => !d.on && !!d.mine === mine && (mine ? !d.day || d.day <= today : !d.day || d.day >= today)), today), done = todos.filter((d) => d.on === today && !!d.mine === mine);
  const due = open.filter((d) => d.day && d.day <= today).length, most = Math.max(FEW, due), few = all || open.length <= most + 1 ? open : open.slice(0, most);
  return (
    <section className="todos"><h2><b>{name}{mine && <Lock label={t.onlyYouSee} />}</b><AddTo label={name} c={c} onClick={() => setAdding(true)} /></h2>
      {open.length + done.length ? <ul>{[...few, ...done].map((d) => <TodoRow key={d.id} d={d} c={c} own />)}</ul> : <p className="mute">{mine ? t.listMineNone : t.listOursNone}</p>}
      {(few.length < open.length || (all && open.length > most + 1)) && <button className="link" onClick={() => setAll(!all)}>{all ? t.showFew : t.mineAll(open.length)}</button>}
      {adding && <AddTodo mine={mine} c={c} close={() => setAdding(false)} />}
    </section>
  );
}
