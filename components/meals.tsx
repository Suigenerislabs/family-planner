import { useRef, useState, type FormEvent } from "react";
import { minutes, monday, onDay, plus } from "@/lib/days";
import { after, fill, handOver, ingredients, madeBy, onList, putOn, recipeOf, SLOTS, takeOff, toBuy, type Need, type Row } from "@/lib/meals";
import { fromText } from "@/lib/recipe";
import { STARTERS } from "@/lib/starters";
import type { Meal, Op, Recipe, Slot } from "@/lib/types";
import { say, type Ctx } from "./planner";
import { More, tone } from "./rows";
import { Sheet } from "./sheet";

type Open = { kind: "meal"; row: Meal; fresh?: boolean } | { kind: "recipe"; row: Recipe; fresh?: boolean } | { kind: "view"; id: string } | { kind: "shop"; meals: Meal[] } | null;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const link = (note: string) => note.match(/https?:\/\/[^\s<>"]+/)?.[0];
const asked = (e: FormEvent<HTMLFormElement>) => ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === "list";

/** One button that puts the ingredients on the list, and takes them off again. */
function ListButton({ rows, c, done }: { rows: Row[]; c: Ctx; done: () => void }) {
  const { t, items } = c, on = new Set(rows.flatMap((r) => onList((r.t === "meal" ? c.meals : c.recipes).find((x) => x.id === r.id)?.list, items).map((l) => l.item))).size;
  if (!on) return <button key="on" className="link" value="list">{t.mealOnList}</button>;   // saves the form first
  return <button key="off" type="button" className="link" onClick={(e) => { e.preventDefault(); const { ops, undo, count } = takeOff(rows, c); c.send(ops); c.say(t.mealOff(count), () => c.send(undo)); done(); }}>{t.mealOffList(on)}</button>;
}
function list(rows: (Row & { name: string; lines: string })[], before: Op[], c: Ctx) {
  const { ops, undo, count } = putOn(rows, after(c, before), c.often);
  c.send([...before, ...ops]); c.say(count ? c.t.mealAdded(count) : c.t.mealAlready, count ? () => c.send(undo) : undefined);
}

/** A meal and what goes into it, in one place. The ingredients are kept for next time under the meal's name. */
function MealSheet({ row, fresh, c, close }: { row: Meal; fresh?: boolean; c: Ctx; close: () => void }) {
  const { t, recipes, send } = c, was = recipeOf(row, recipes), [name, setName] = useState(row.name), [lines, setLines] = useState(was?.lines ?? ""), typed = useRef(false);
  const known = recipes.find((r) => same(r.name, name));
  function rename(v: string) { setName(v); const r = recipes.find((x) => same(x.name, v)); if (r && !typed.current) setLines(r.lines); }
  function save(e: FormEvent<HTMLFormElement>) {
    const f = new FormData(e.currentTarget), n = name.trim(); if (!n) return false;
    const id = known?.id ?? crypto.randomUUID(), text = lines.trim(), called = known?.name ?? n[0].toUpperCase() + n.slice(1);
    const ops: Op[] = !known ? [{ t: "recipe", id, name: called, lines: text }] : known.lines.trim() !== text ? [{ t: "recipe", id, lines: text }] : [];
    const other = !fresh && (id !== row.recipe || !!ops.length), had = other && onList(c.meals.find((m) => m.id === row.id)?.list, c.items).length > 0;   // the list still has the old ingredients
    ops.push({ t: "meal", id: row.id, name: called, day: String(f.get("day")), slot: f.get("slot") as Slot, who: String(f.get("who") ?? row.who), recipe: id, ...(other ? { shopped: false } : {}) }, ...(fresh ? handOver(known, row.id, c.items) : []));
    if (had) { const all = [...takeOff([{ t: "meal", id: row.id }], c).ops, ...ops]; send([...all, ...putOn([{ t: "meal", id: row.id, name: called, lines: text }], after(c, all), c.often).ops]); c.say(t.mealSwap); }
    else if (asked(e) && !ops.some((o) => o.t === "meal" && o.list)) list([{ t: "meal", id: row.id, name: called, lines: text }], ops, c);
    else send(ops);
  }
  function remove() {
    const { by, ...m } = c.meals.find((x) => x.id === row.id) ?? row, off = takeOff([{ t: "meal", id: row.id }], c);
    send([...off.ops, { t: "meal", id: row.id, gone: true }]); c.say(off.count ? t.mealGone(row.name, off.count) : t.removed(row.name), () => send([{ t: "meal", ...m, gone: false }, ...off.undo]));
  }
  return (
    <Sheet submit={save} close={close}>{(shut) => <>
      <label>{t.mealWhat}<input value={name} onChange={(e) => rename(e.target.value)} list="ours" maxLength={120} required autoComplete="off" /></label>
      <datalist id="ours">{recipes.map((r) => <option key={r.id} value={r.name} />)}</datalist>
      <div className="two"><label>{t.day}<input type="date" name="day" defaultValue={row.day} required /></label><label>{t.mealSlot}<select name="slot" defaultValue={row.slot}>{SLOTS.map((s) => <option key={s} value={s}>{t.slots[s]}</option>)}</select></label></div>
      {c.people.length > 0 && <label>{t.who}<select name="who" defaultValue={row.who}><option value="">{t.all}</option>{c.people.map((p) => <option key={p}>{p}</option>)}</select></label>}
      <label>{t.mealLines}<textarea value={lines} onChange={(e) => { typed.current = true; setLines(e.target.value); }} rows={6} maxLength={4000} placeholder={t.mealHint} /></label>
      <button className="main">{t.save}</button>
      {lines.trim() && <ListButton rows={[{ t: "meal", id: row.id }]} c={c} done={shut} />}
      {!fresh && <button type="button" className="off" onClick={() => { remove(); shut(); }}>{t.del}</button>}
      <button type="button" className="plain" onClick={shut}>{t.close}</button>
    </>}</Sheet>
  );
}
/** Adds or changes a recipe. A new one can fill itself in from a link or from copied text. */
function RecipeSheet({ row, fresh, c, close }: { row: Recipe; fresh?: boolean; c: Ctx; close: () => void }) {
  const { t, send } = c, [v, setV] = useState({ name: row.name, lines: row.lines, note: row.note }), [raw, setRaw] = useState(""), [how, setHow] = useState<"" | "busy" | "no" | number>("");
  async function read(text: string) {
    const url = link(text), rest = text.replace(url ?? "", "").trim();
    if (!text.trim()) return;
    let got = fromText(text);
    if (url && rest.length < 200 && !got.lines) {
      setHow("busy");
      try { const r = await fetch("/api/recipe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }), signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(String(r.status)); got = await r.json(); if (!got.lines) throw new Error("none"); }
      catch { setV((o) => ({ ...o, note: o.note || url })); setRaw(""); return setHow("no"); }
    }
    setV((o) => ({ name: got.name || o.name, lines: got.lines || o.lines, note: got.note || o.note })); setRaw(""); setHow(ingredients(got.lines).length);
  }
  function save(e: FormEvent<HTMLFormElement>) {
    const name = v.name.trim(), lines = v.lines.trim(); if (!name) return false;
    const old = fresh ? c.recipes.find((r) => same(r.name, name)) : row, id = old?.id ?? row.id, ops: Op[] = [{ t: "recipe", id, name, lines, note: v.note.trim() }];
    if (asked(e)) list([{ t: "recipe", id, name, lines }], ops, c); else { send(ops); if (fresh) c.say(t.mealSaved(name)); }
  }
  function remove() {
    const { by, ...r } = row, off = takeOff([{ t: "recipe", id: row.id }], c);
    send([...off.ops, { t: "recipe", id: row.id, gone: true }]); c.say(off.count ? t.mealGone(row.name, off.count) : t.removed(row.name), () => send([{ t: "recipe", ...r, gone: false }, ...off.undo]));
  }
  const url = link(v.note);
  return (
    <Sheet submit={save} close={close}>{(shut) => <>
      {fresh && <div className="find"><label>{t.mealFind}<textarea value={raw} onChange={(e) => setRaw(e.target.value)} onPaste={(e) => { const p = e.clipboardData.getData("text"); if (!raw.trim() && p.trim()) { e.preventDefault(); setRaw(p); void read(p); } }} rows={2} maxLength={12000} placeholder={t.mealFindHint} /></label>
        {(raw.trim() || how === "busy") && <button type="button" className="link" disabled={how === "busy"} onClick={() => void read(raw)}>{how === "busy" ? t.mealReading : t.mealRead}</button>}
        <p role="status">{how === "no" ? t.mealReadNo : how === 0 ? t.mealReadNone : typeof how === "number" ? t.mealReadOk(how) : ""}</p></div>}
      <label>{t.mealWhat}<input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} maxLength={120} required /></label>
      <label>{t.mealLines}<textarea value={v.lines} onChange={(e) => setV({ ...v, lines: e.target.value })} rows={7} maxLength={4000} placeholder={t.mealHint} /></label>
      <label>{t.mealNote}<textarea value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} rows={4} maxLength={4000} /></label>
      {url && <a className="link golink" href={url} target="_blank" rel="noreferrer noopener">{t.mealLink}</a>}
      <button className="main">{t.save}</button>
      {v.lines.trim() && fresh && <button className="link" value="list">{t.mealOnList}</button>}
      {!fresh && <button type="button" className="off" onClick={() => { remove(); shut(); }}>{t.del}</button>}
      <button type="button" className="plain" onClick={shut}>{t.close}</button>
    </>}</Sheet>
  );
}
/** A recipe to read while cooking. */
function View({ recipe: r, meal, c, close, plan, change }: { recipe: Recipe; meal?: Meal; c: Ctx; close: () => void; plan?: () => void; change?: () => void }) {
  const { t } = c, url = link(r.note), how = r.note.replace(url ?? "", "").trim(), lines = r.lines.split("\n").filter((l) => l.trim());
  const ahead = meal ? [meal] : c.meals.filter((m) => m.day >= c.today && recipeOf(m, c.recipes)?.id === r.id).sort((a, b) => a.day.localeCompare(b.day));
  const rows: Row[] = [...ahead.map((m): Row => ({ t: "meal", id: m.id })), { t: "recipe", id: r.id }], next = ahead.find((m) => !m.shopped) ?? (meal && ahead[0]);   // a planned meal keeps its own ingredients, so that they are never added twice
  const put = () => list([{ ...(next ? { t: "meal" as const, id: next.id } : { t: "recipe" as const, id: r.id }), name: r.name, lines: r.lines }], [], c);
  return (
    <Sheet submit={put} close={close}>{(shut) => <>
      <h2 className="shopfor">{r.name}</h2>
      {lines.length > 0 ? <div className="read"><h3>{t.mealIn}</h3><ul>{lines.map((l, i) => <li key={i}>{l}</li>)}</ul></div> : <p className="mute">{t.mealNo}</p>}
      {how && <div className="read"><h3>{t.mealHowTo}</h3><p>{how}</p></div>}
      {url && <a className="link golink" href={url} target="_blank" rel="noreferrer noopener">{t.mealLink}</a>}
      {plan && <button type="button" className="main" onClick={plan}>{t.mealDay}</button>}
      {lines.length > 0 && <ListButton rows={rows} c={c} done={shut} />}
      {change && <button type="button" className="plain" onClick={change}>{t.mealChange}</button>}
      <button type="button" className="plain" onClick={shut}>{t.close}</button>
    </>}</Sheet>
  );
}
/** Shows what the meals need before anything goes on the list. */
function ShopSheet({ meals, c, close }: { meals: Meal[]; c: Ctx; close: () => void }) {
  const { t, send } = c, [need] = useState<Need[]>(() => toBuy(meals, c.recipes, c.items, c.often, madeBy(c))), [on, setOn] = useState(() => new Set(need.filter((n) => !n.have).map((n) => n.name)));
  const without = meals.filter((m) => !ingredients(recipeOf(m, c.recipes)?.lines ?? "").length).map((m) => m.name);
  function add() {
    const { ops, undo, count } = putOn(meals.map((m) => ({ t: "meal", id: m.id, name: m.name, lines: recipeOf(m, c.recipes)?.lines ?? "" })), c, c.often, on);
    send(ops); c.say(t.mealAdded(count), () => send(undo));
  }
  return (
    <Sheet submit={add} close={close}>{(shut) => <>
      <h2 className="shopfor">{t.mealShop}</h2>
      {need.length > 0 ? <ul>{need.map((n) => <li key={n.name} className={on.has(n.name) ? "got pick" : "pick"}><button type="button" className="tick" role="checkbox" aria-checked={on.has(n.name)} onClick={() => setOn((s) => { const x = new Set(s); if (!x.delete(n.name)) x.add(n.name); return x; })}><span className="box" aria-hidden="true" /><span className="nm">{n.name}{n.have && <small>{t.mealHave}</small>}</span>{n.qty && <b>{n.qty}</b>}</button></li>)}</ul> : null}
      {without.length > 0 && <p className="mute">{t.mealWithout([...new Set(without)].join(", "))}</p>}
      {need.length > 0 && <button className="main" disabled={!on.size}>{t.mealPut(on.size)}</button>}
      <button type="button" className="plain" onClick={shut}>{t.close}</button>
    </>}</Sheet>
  );
}

export function Meals({ day, pick, ...c }: Ctx & { day: string; pick: (d: string) => void }) {
  const { t, lang, today, meals, recipes, send } = c, [open, setOpen] = useState<Open>(null), start = monday(day), days = Array.from({ length: 7 }, (_, i) => plus(start, i)), ahead = days.filter((d) => d >= today);
  const week = meals.filter((m) => m.day >= start && m.day <= days[6]), shop = week.filter((m) => m.day >= today && !m.shopped), empty = ahead.filter((d) => !week.some((m) => m.day === d && m.slot === "dinner"));
  const blank = (d: string, slot: Slot = "dinner"): Meal => ({ id: crypto.randomUUID(), name: "", day: d, slot, recipe: null, who: "", shopped: false, list: [], by: "" });
  const last = (r: Recipe) => meals.filter((m) => m.day < today && recipeOf(m, recipes)?.id === r.id).map((m) => m.day).sort().at(-1);
  function plan() {
    const ids: string[] = [], ops = fill(ahead, meals, recipes).flatMap(({ day, recipe }): Op[] => { const id = crypto.randomUUID(); ids.push(id); return [{ t: "meal", id, name: recipe.name, day, slot: "dinner", recipe: recipe.id }]; });
    send(ops); c.say(t.mealFilled(ops.length), () => send(ids.map((id): Op => ({ t: "meal", id, gone: true }))));
  }
  const add = () => setOpen({ kind: "recipe", fresh: true, row: { id: crypto.randomUUID(), name: "", lines: "", note: "", list: [], by: "" } });
  const planOne = (r: Recipe) => { const d = empty[0] ?? (start > today ? start : today); setOpen({ kind: "meal", fresh: true, row: { ...blank(d), name: r.name, recipe: r.id } }); };
  const short = (d: string) => say(d, lang, { day: "numeric", month: "short" });
  const seen = open?.kind === "view" ? recipes.find((r) => r.id === open.id) : undefined;
  return (
    <>
      <div className="month">
        <button onClick={() => pick(plus(day, -7))} aria-label={t.prev}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
        <h2>{short(start)} – {short(days[6])}{start !== monday(today) && <button onClick={() => pick(today)}>{t.week}</button>}</h2>
        <button onClick={() => pick(plus(day, 7))} aria-label={t.nxt}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
      </div>
      <div className="week">{days.map((d) => {
        const rows = week.filter((m) => m.day === d).sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot)), late = onDay(c.events, d).filter((e) => e.time && minutes(e.time) + e.mins > 1020 && minutes(e.time) < 1230), full = say(d, lang, { weekday: "long", day: "numeric", month: "long" });
        return (
          <div key={d} className={d === today ? "now" : d < today ? "past" : ""}>
            <div className="d">{say(d, lang, { weekday: "short" }).replace(".", "")}<b>{+d.slice(8)}</b></div>
            <div className="list">
              {rows.map((m) => <button key={m.id} className="ent" onClick={() => setOpen({ kind: "meal", row: m })}><i className={tone(c.people, m.who)} aria-hidden="true" /><span>{m.name}{(m.slot !== "dinner" || m.who) && <small>{[m.slot !== "dinner" ? t.slots[m.slot] : "", m.who].filter(Boolean).join(", ")}</small>}</span>{m.shopped && <svg className="wrist" viewBox="0 0 24 24" role="img" aria-label={t.mealShopped}><path d="M4 9h16l-2 11H6zM8 9l4-6 4 6" /></svg>}</button>)}
              {!rows.some((m) => m.slot === "dinner") && (d < today ? <p>–</p> : <button className="ent none" onClick={() => setOpen({ kind: "meal", row: blank(d), fresh: true })}>{t.mealPick}</button>)}
              {late.length > 0 && <small>{late.map((e) => `${e.name} ${e.time}`).join(", ")}</small>}
            </div>
            <button className="plus" aria-label={t.addOn(full)} onClick={() => setOpen({ kind: "meal", row: blank(d, rows.some((m) => m.slot === "dinner") ? "lunch" : "dinner"), fresh: true })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
          </div>
        );
      })}</div>
      <div className="acts">
        {shop.length > 0 && <button className="main" onClick={() => setOpen({ kind: "shop", meals: shop })}>{t.mealShopDo(shop.length)}</button>}
        {empty.length > 0 && recipes.length > 0 && <button className="link" onClick={plan}>{t.mealFill(empty.length)}</button>}
        <button className="link" onClick={add}>{t.mealSaveNew}</button>
      </div>
      <section><h2>{t.mealBox}<button onClick={add}>{t.mealNew}</button></h2>
        {recipes.length ? <ul>{[...recipes].sort((a, b) => a.name.localeCompare(b.name)).map((r) => { const n = ingredients(r.lines).length, l = last(r); return (
          <li key={r.id}><button className="ev" onClick={() => setOpen({ kind: "view", id: r.id })}><span className="nm">{r.name}<small>{[n ? t.mealHas(n) : t.mealNo, l ? t.mealLast(short(l)) : ""].filter(Boolean).join(". ")}</small></span></button><More label={`${t.edit}: ${r.name}`} onClick={() => setOpen({ kind: "recipe", row: r })} /></li>); })}</ul>
          : <><p className="mute">{t.mealStart}</p><button className="main" onClick={() => send(STARTERS[lang].map(([name, lines]): Op => ({ t: "recipe", id: crypto.randomUUID(), name, lines })))}>{t.mealStartDo}</button></>}
      </section>
      {open?.kind === "meal" && <MealSheet key={open.row.id} row={open.row} fresh={open.fresh} c={c} close={() => setOpen(null)} />}
      {seen && <View key={seen.id} recipe={seen} c={c} close={() => setOpen((o) => (o?.kind === "view" ? null : o))} plan={() => planOne(seen)} change={() => setOpen({ kind: "recipe", row: seen })} />}
      {open?.kind === "recipe" && <RecipeSheet key={open.row.id} row={open.row} fresh={open.fresh} c={c} close={() => setOpen(null)} />}
      {open?.kind === "shop" && <ShopSheet meals={open.meals} c={c} close={() => setOpen(null)} />}
    </>
  );
}

/** What is for supper, on Today. */
export function Tonight(c: Ctx) {
  const { t } = c, on = c.meals.filter((m) => m.day === c.today).sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot)), none = !on.some((m) => m.slot === "dinner"), [open, setOpen] = useState<string | null>(null), meal = on.find((m) => m.id === open), recipe = meal && recipeOf(meal, c.recipes);
  if (!c.recipes.length && !on.length) return null;
  return <section><h2>{t.mealToday}<button onClick={() => c.go("meals")}>{none ? t.mealPlan : t.mealSee}</button></h2>{on.length ? <ul>{on.map((m) => <li key={m.id}><button className="ev" disabled={!recipeOf(m, c.recipes)} onClick={() => setOpen(m.id)}><span className="nm">{m.name}<small>{[t.slots[m.slot], m.who].filter(Boolean).join(", ")}</small></span></button></li>)}</ul> : <p className="mute">{t.mealNone}</p>}{meal && recipe && <View recipe={recipe} meal={meal} c={c} close={() => setOpen(null)} />}</section>;
}
