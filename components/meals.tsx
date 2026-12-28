import { useRef, useState, type FormEvent } from "react";
import { minutes, monday, onDay, plus } from "@/lib/days";
import { fill, ingredients, recipeOf, SLOTS, toBuy, type Need } from "@/lib/meals";
import { STARTERS } from "@/lib/starters";
import type { Meal, Op, Recipe, Slot } from "@/lib/types";
import { say, type Ctx } from "./planner";
import { More, tone } from "./rows";
import { Sheet } from "./sheet";

type Open = { kind: "meal"; row: Meal; fresh?: boolean } | { kind: "recipe"; row: Recipe; fresh?: boolean } | { kind: "shop"; meals: Meal[] } | null;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A meal and what goes into it, in one place. The ingredients are kept for next time under the meal's name. */
function MealSheet({ row, fresh, c, close }: { row: Meal; fresh?: boolean; c: Ctx; close: () => void }) {
  const { t, recipes, send } = c, was = recipeOf(row, recipes), [name, setName] = useState(row.name), [lines, setLines] = useState(was?.lines ?? ""), typed = useRef(false);
  const known = recipes.find((r) => same(r.name, name));
  function rename(v: string) { setName(v); const r = recipes.find((x) => same(x.name, v)); if (r && !typed.current) setLines(r.lines); }
  function save(e: FormEvent<HTMLFormElement>) {
    const f = new FormData(e.currentTarget), n = name.trim(); if (!n) return false;
    const id = known?.id ?? crypto.randomUUID(), text = lines.trim();
    const ops: Op[] = !known ? [{ t: "recipe", id, name: n[0].toUpperCase() + n.slice(1), lines: text }] : known.lines.trim() !== text ? [{ t: "recipe", id, lines: text }] : [];
    const other = id !== row.recipe || (known && known.lines.trim() !== text);
    send([...ops, { t: "meal", id: row.id, name: known?.name ?? n[0].toUpperCase() + n.slice(1), day: String(f.get("day")), slot: f.get("slot") as Slot, who: String(f.get("who") ?? row.who), recipe: id, ...(other && !fresh ? { shopped: false } : {}) }]);
  }
  return (
    <Sheet submit={save} close={close}>{(shut) => <>
      <label>{t.mealWhat}<input value={name} onChange={(e) => rename(e.target.value)} list="ours" maxLength={120} required autoComplete="off" /></label>
      <datalist id="ours">{recipes.map((r) => <option key={r.id} value={r.name} />)}</datalist>
      <div className="two"><label>{t.day}<input type="date" name="day" defaultValue={row.day} required /></label><label>{t.mealSlot}<select name="slot" defaultValue={row.slot}>{SLOTS.map((s) => <option key={s} value={s}>{t.slots[s]}</option>)}</select></label></div>
      {c.people.length > 0 && <label>{t.who}<select name="who" defaultValue={row.who}><option value="">{t.all}</option>{c.people.map((p) => <option key={p}>{p}</option>)}</select></label>}
      <label>{t.mealLines}<textarea value={lines} onChange={(e) => { typed.current = true; setLines(e.target.value); }} rows={6} maxLength={4000} placeholder={t.mealHint} /></label>
      <button className="main">{t.save}</button>
      {!fresh && <button type="button" className="off" onClick={() => { const { by, ...m } = row; send([{ t: "meal", id: row.id, gone: true }]); c.say(t.removed(row.name), () => send([{ t: "meal", ...m, gone: false }])); shut(); }}>{t.del}</button>}
      <button type="button" className="plain" onClick={shut}>{t.close}</button>
    </>}</Sheet>
  );
}
function RecipeSheet({ row, fresh, c, close }: { row: Recipe; fresh?: boolean; c: Ctx; close: () => void }) {
  const { t, send } = c, link = row.note.match(/https?:\/\/\S+/)?.[0];
  function save(e: FormEvent<HTMLFormElement>) { const f = new FormData(e.currentTarget), g = (k: string) => String(f.get(k) ?? "").trim(); if (!g("name")) return false; send([{ t: "recipe", id: row.id, name: g("name"), lines: g("lines"), note: g("note") }]); }
  return (
    <Sheet submit={save} close={close}>{(shut) => <>
      <label>{t.mealWhat}<input name="name" defaultValue={row.name} maxLength={120} required /></label>
      <label>{t.mealLines}<textarea name="lines" defaultValue={row.lines} rows={7} maxLength={4000} placeholder={t.mealHint} /></label>
      <label>{t.mealNote}<textarea name="note" defaultValue={row.note} rows={4} maxLength={4000} /></label>
      {link && <a className="link golink" href={link} target="_blank" rel="noreferrer noopener">{t.mealLink}</a>}
      <button className="main">{t.save}</button>
      {!fresh && <button type="button" className="off" onClick={() => { const { by, ...r } = row; send([{ t: "recipe", id: row.id, gone: true }]); c.say(t.removed(row.name), () => send([{ t: "recipe", ...r, gone: false }])); shut(); }}>{t.del}</button>}
      <button type="button" className="plain" onClick={shut}>{t.close}</button>
    </>}</Sheet>
  );
}
/** Shows what the meals need before anything goes on the list. */
function ShopSheet({ meals, c, close }: { meals: Meal[]; c: Ctx; close: () => void }) {
  const { t, send } = c, [need] = useState<Need[]>(() => toBuy(meals, c.recipes, c.items, c.often)), [on, setOn] = useState(() => new Set(need.filter((n) => !n.have).map((n) => n.name)));
  const without = meals.filter((m) => !ingredients(recipeOf(m, c.recipes)?.lines ?? "").length).map((m) => m.name);
  function add() {
    const ops: Op[] = [], undo: Op[] = [];
    for (const n of need) if (on.has(n.name)) {
      const old = c.items.find((i) => same(i.name, n.name));
      if (old) { ops.push({ t: "item", id: old.id, done: false, qty: n.qty || old.qty }); undo.push({ t: "item", id: old.id, done: old.done, qty: old.qty }); }
      else { const id = crypto.randomUUID(); ops.push({ t: "item", id, name: n.name, qty: n.qty, cat: n.cat }); undo.push({ t: "item", id, gone: true }); }
    }
    const count = ops.length;
    for (const m of meals) if (!without.includes(m.name)) { ops.push({ t: "meal", id: m.id, shopped: true }); undo.push({ t: "meal", id: m.id, shopped: false }); }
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
  const blank = (d: string, slot: Slot = "dinner"): Meal => ({ id: crypto.randomUUID(), name: "", day: d, slot, recipe: null, who: "", shopped: false, by: "" });
  const last = (r: Recipe) => meals.filter((m) => m.day < today && recipeOf(m, recipes)?.id === r.id).map((m) => m.day).sort().at(-1);
  function plan() {
    const ids: string[] = [], ops = fill(ahead, meals, recipes).map(({ day, recipe }): Op => { const id = crypto.randomUUID(); ids.push(id); return { t: "meal", id, name: recipe.name, day, slot: "dinner", recipe: recipe.id }; });
    send(ops); c.say(t.mealFilled(ops.length), () => send(ids.map((id): Op => ({ t: "meal", id, gone: true }))));
  }
  const short = (d: string) => say(d, lang, { day: "numeric", month: "short" });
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
      </div>
      <section><h2>{t.mealBox}<button onClick={() => setOpen({ kind: "recipe", fresh: true, row: { id: crypto.randomUUID(), name: "", lines: "", note: "", by: "" } })}>{t.mealNew}</button></h2>
        {recipes.length ? <ul>{[...recipes].sort((a, b) => a.name.localeCompare(b.name)).map((r) => { const n = ingredients(r.lines).length, l = last(r); return (
          <li key={r.id}><button className="ev" onClick={() => { const d = empty[0] ?? (start > today ? start : today); setOpen({ kind: "meal", fresh: true, row: { ...blank(d), name: r.name, recipe: r.id } }); }}><span className="nm">{r.name}<small>{[n ? t.mealHas(n) : t.mealNo, l ? t.mealLast(short(l)) : ""].filter(Boolean).join(". ")}</small></span></button><More label={`${t.edit}: ${r.name}`} onClick={() => setOpen({ kind: "recipe", row: r })} /></li>); })}</ul>
          : <><p className="mute">{t.mealStart}</p><button className="main" onClick={() => send(STARTERS[lang].map(([name, lines]): Op => ({ t: "recipe", id: crypto.randomUUID(), name, lines })))}>{t.mealStartDo}</button></>}
      </section>
      {open?.kind === "meal" && <MealSheet key={open.row.id} row={open.row} fresh={open.fresh} c={c} close={() => setOpen(null)} />}
      {open?.kind === "recipe" && <RecipeSheet row={open.row} fresh={open.fresh} c={c} close={() => setOpen(null)} />}
      {open?.kind === "shop" && <ShopSheet meals={open.meals} c={c} close={() => setOpen(null)} />}
    </>
  );
}

/** What is for supper, on Today. */
export function Tonight(c: Ctx) {
  const { t } = c, on = c.meals.filter((m) => m.day === c.today).sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot)), none = !on.some((m) => m.slot === "dinner");
  if (!c.recipes.length && !on.length) return null;
  return <section><h2>{t.mealToday}<button onClick={() => c.go("meals")}>{none ? t.mealPlan : t.mealSee}</button></h2>{on.length ? <ul>{on.map((m) => <li key={m.id} className="supper"><span>{m.name}<small>{[t.slots[m.slot], m.who].filter(Boolean).join(", ")}</small></span></li>)}</ul> : <p className="mute">{t.mealNone}</p>}</section>;
}
