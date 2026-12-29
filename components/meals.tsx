import { useEffect, useRef, useState, type FormEvent } from "react";
import { minutes, monday, onDay, plus } from "@/lib/days";
import { again, dayBefore, eatenAgain, after, fill, handOver, ingredients, madeBy, onList, portion, portions, putOn, recipeOf, SLOTS, takeOff, toBuy, type Need, type Row } from "@/lib/meals";
import { dataUrl, small } from "@/lib/photo";
import { fromText, numbered, stepList, type Found } from "@/lib/recipe";
import { STARTERS } from "@/lib/starters";
import type { Meal, Op, Recipe, Slot } from "@/lib/types";
import { say, type Ctx } from "./planner";
import { More, tone } from "./rows";
import { Sheet } from "./sheet";

type Open = { kind: "meal"; row: Meal; fresh?: boolean } | { kind: "recipe"; row: Recipe; fresh?: boolean; paste?: string } | { kind: "view"; id: string } | { kind: "shop"; meals: Meal[] } | null;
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

/** One tap plans the dinner of the evening before for lunch. Gone once that day has a lunch. */
function Again({ day, c, done }: { day: string; c: Ctx; done?: () => void }) {
  const { t, meals, send } = c, was = dayBefore(day, meals), name = was.map((m) => m.name).join(", ");
  if (!day || meals.some((m) => m.day === day && m.slot === "lunch")) return null;
  return <button type="button" className="link again" disabled={!was.length} onClick={() => { const ops = again(day, meals); send(ops); c.say(t.mealLeftOk(name), () => send(ops.map((o): Op => ({ t: "meal", id: o.id, gone: true })))); done?.(); }}>{was.length ? t.mealLeft(name) : t.mealLeftNone}</button>;
}

/** A meal and what goes into it, in one place. The ingredients are kept for next time under the meal's name. */
function MealSheet({ row, fresh, c, close, find }: { row: Meal; fresh?: boolean; c: Ctx; close: () => void; find: (text: string) => void }) {
  const { t, recipes, send } = c, was = recipeOf(row, recipes), [name, setName] = useState(row.name), [lines, setLines] = useState(was?.lines ?? ""), typed = useRef(false), [day, setDay] = useState(row.day);
  const left = row.leftover && same(row.name, name), kids = fresh ? [] : eatenAgain(row, c.meals);
  const known = recipes.find((r) => same(r.name, name));
  const isLink = (v: string) => /https?:\/\/\S{6,}/.test(v);   // someone pastes a recipe where the name goes
  function rename(v: string) { if (isLink(v)) return find(v); setName(v); const r = recipes.find((x) => same(x.name, v)); if (r && !typed.current) setLines(r.lines); }
  function save(e: FormEvent<HTMLFormElement>) {
    const f = new FormData(e.currentTarget), n = name.trim(); if (!n) return false;
    const id = known?.id ?? crypto.randomUUID(), text = lines.trim(), called = known?.name ?? n[0].toUpperCase() + n.slice(1);
    const ops: Op[] = !known ? [{ t: "recipe", id, name: called, lines: text }] : known.lines.trim() !== text ? [{ t: "recipe", id, lines: text }] : [];
    const other = !fresh && (id !== row.recipe || !!ops.length), had = other && onList(c.meals.find((m) => m.id === row.id)?.list, c.items).length > 0;   // the list still has the old ingredients
    ops.push({ t: "meal", id: row.id, name: called, day, slot: f.get("slot") as Slot, who: String(f.get("who") ?? row.who), recipe: id, ...(other ? { shopped: false } : {}), ...(row.leftover && !left ? { leftover: false } : {}) }, ...kids.map((k): Op => ({ t: "meal", id: k.id, name: called, day: plus(day, 1), recipe: id })), ...(fresh ? handOver(known, row.id, c.items) : []));
    if (had) { const all = [...takeOff([{ t: "meal", id: row.id }], c).ops, ...ops]; send([...all, ...putOn([{ t: "meal", id: row.id, name: called, lines: text }], after(c, all), c.often).ops]); c.say(t.mealSwap); }
    else if (asked(e) && !ops.some((o) => o.t === "meal" && o.list)) list([{ t: "meal", id: row.id, name: called, lines: text }], ops, c);
    else send(ops);
  }
  function remove() {
    const { by, ...m } = c.meals.find((x) => x.id === row.id) ?? row, off = takeOff([{ t: "meal", id: row.id }], c);
    send([...off.ops, { t: "meal", id: row.id, gone: true }, ...kids.map((k): Op => ({ t: "meal", id: k.id, gone: true }))]); c.say(off.count ? t.mealGone(row.name, off.count) : t.removed(row.name), () => send([{ t: "meal", ...m, gone: false }, ...kids.map(({ by, ...k }): Op => ({ t: "meal", ...k, gone: false })), ...off.undo]));
  }
  return (
    <Sheet submit={save} close={close}>{(shut) => <>
      {fresh && <Again day={day} c={c} done={shut} />}
      <label>{t.mealWhat}<input value={name} onChange={(e) => rename(e.target.value)} list="ours" maxLength={120} required autoComplete="off" /></label>
      <datalist id="ours">{recipes.map((r) => <option key={r.id} value={r.name} />)}</datalist>
      <div className="two"><label>{t.day}<input type="date" name="day" value={day} onChange={(e) => setDay(e.target.value)} required /></label><label>{t.mealSlot}<select name="slot" defaultValue={row.slot}>{SLOTS.map((s) => <option key={s} value={s}>{t.slots[s]}</option>)}</select></label></div>
      {c.people.length > 0 && <label>{t.who}<select name="who" defaultValue={row.who}><option value="">{t.all}</option>{c.people.map((p) => <option key={p}>{p}</option>)}</select></label>}
      {left ? <p className="mute">{t.mealLeftInfo}</p> : <label>{t.mealLines}<textarea value={lines} onChange={(e) => { if (isLink(e.target.value)) return find(e.target.value); typed.current = true; setLines(e.target.value); }} rows={6} maxLength={4000} placeholder={t.mealHint} /></label>}
      <button className="main">{t.save}</button>
      {!left && lines.trim() && <ListButton rows={[{ t: "meal", id: row.id }]} c={c} done={shut} />}
      {!fresh && <button type="button" className="off" onClick={() => { remove(); shut(); }}>{t.del}</button>}
      <button type="button" className="plain" onClick={shut}>{t.close}</button>
    </>}</Sheet>
  );
}
type Reading = "" | "busy" | "page" | "none" | "steps" | "nosteps" | "failed" | number;
/** Adds or changes a recipe. A new one can fill itself in from photos, a link or copied text. */
function RecipeSheet({ row, fresh, paste = "", c, close }: { row: Recipe; fresh?: boolean; paste?: string; c: Ctx; close: () => void }) {
  const { t, send } = c, [v, setV] = useState({ name: row.name, lines: row.lines, steps: numbered(row.steps ?? ""), serves: row.serves ? String(row.serves) : "", note: row.note }), [raw, setRaw] = useState(paste), [how, setHow] = useState<Reading>(""), [was, setWas] = useState(row.serves ?? 0), once = useRef(false);
  const lacks = !!v.lines.trim() && !v.steps.trim();   // then the next link, photo or text only adds the method
  const fillIn = (got: Found, url = "") => {
    if (lacks) {
      if (!got.steps) return setHow("nosteps");
      setV((o) => ({ ...o, steps: numbered(got.steps), serves: o.serves || (got.serves ? String(got.serves) : ""), note: o.note || got.note || url }));
      setRaw(""); return setHow("steps");
    }
    setV((o) => ({ name: got.name || o.name, lines: got.lines || o.lines, steps: numbered(got.steps) || o.steps, serves: got.serves ? String(got.serves) : o.serves, note: got.note || url || o.note }));
    if (got.serves) setWas(got.serves);   // the amounts are for this many
    if (got.lines || got.steps) { setRaw(""); setHow(ingredients(got.lines).length); } else setHow("none");
  };
  async function ask(body: object, url: string, spare?: Found) {
    setHow("busy");
    try {
      const r = await fetch("/api/recipe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(70_000) });
      if (r.ok) return fillIn(await r.json(), url);
      if (r.status === 422) { setV((o) => ({ ...o, note: o.note || url })); setRaw(""); return setHow("page"); }
      throw new Error(String(r.status));
    } catch { if (spare?.lines && !lacks) fillIn(spare, url); else { if (url) setV((o) => ({ ...o, note: o.note || url })); setHow("failed"); } }
  }
  function read(text: string) {
    const url = link(text) ?? "", rest = text.replace(url, "").trim();
    if (!text.trim() || how === "busy") return;
    const got = fromText(text);
    if (got.steps && (got.lines || lacks)) return fillIn(got, url);
    void ask(url && rest.length < 120 ? { url } : { text: rest.slice(0, 20_000) }, url, got);
  }
  /** Something pasted starts by itself. An iPhone hands over a link in a way that only shows as a jump in the text. */
  function typed(now: string) { const jump = now.length - raw.length; setRaw(now); if ((link(now) && jump > 8) || jump > 60) read(now); }
  async function photos(files: File[]) {
    if (!files.length) return;
    setHow("busy");
    try { await ask({ photos: await Promise.all(files.slice(0, 4).map(async (f) => dataUrl(await small(f, [1800, 1500, 1200, 900], files.length > 2 ? 700_000 : 1_300_000)))) }, ""); } catch { setHow("failed"); }
  }
  useEffect(() => { if (paste && !once.current) { once.current = true; read(paste); } }, []);
  function save(e: FormEvent<HTMLFormElement>) {
    const name = v.name.trim(), lines = v.lines.trim(), n = Math.round(+v.serves); if (!name) return false;
    const old = fresh ? c.recipes.find((r) => same(r.name, name)) : row, id = old?.id ?? row.id, ops: Op[] = [{ t: "recipe", id, name, lines, steps: stepList(v.steps).join("\n"), serves: n >= 1 && n <= 100 ? n : null, note: v.note.trim() }];
    if (asked(e)) list([{ t: "recipe", id, name, lines }], ops, c); else { send(ops); if (fresh) c.say(t.mealSaved(name)); }
  }
  function remove() {
    const { by, ...r } = row, off = takeOff([{ t: "recipe", id: row.id }], c);
    send([...off.ops, { t: "recipe", id: row.id, gone: true }]); c.say(off.count ? t.mealGone(row.name, off.count) : t.removed(row.name), () => send([{ t: "recipe", ...r, gone: false }, ...off.undo]));
  }
  const url = link(v.note), busy = how === "busy", now = Math.round(+v.serves), other = was > 0 && now >= 1 && now <= 100 && now !== was && !!v.lines.trim();
  const tall = (s: string) => Math.max(5, Math.min(60, s.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 34)), 1)));   // all of it in sight, so that only the window scrolls
  return (
    <Sheet submit={save} close={close}>{(shut) => <>
      {(fresh || !row.steps?.trim()) && <div className="find">
        <label className="main pickpic" aria-busy={busy}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h4l1.500-3h5L16 8h4v11H4z" /><circle cx="12" cy="13" r="3.500" /></svg>{t.mealPhoto}<input type="file" accept="image/*" multiple disabled={busy} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; void photos(f); }} /></label>
        <label>{t.mealFind}<textarea value={raw} onChange={(e) => typed(e.target.value)} disabled={busy} rows={2} maxLength={20000} placeholder={t.mealFindHint} /></label>
        {raw.trim() && !busy && <button type="button" className="link" onClick={() => read(raw)}>{t.mealRead}</button>}
        <p role="status">{busy ? t.mealReading : how === "page" ? t.mealReadNo : how === "none" ? t.mealReadNone : how === "failed" ? t.mealReadFail : how === "steps" ? t.mealStepsOk : how === "nosteps" ? t.mealStepsNone : typeof how === "number" && !lacks ? t.mealReadOk(how) : lacks ? t.mealLacks(typeof how === "number" ? how : 0) : ""}</p>
        {lacks && !busy && v.name.trim() && <a className="link golink" href={`https://www.google.com/search?q=${encodeURIComponent(`${v.name.trim()} ${t.mealSearch}`)}`} target="_blank" rel="noreferrer noopener">{t.mealLook}</a>}</div>}
      <div className="two wide"><label>{t.mealWhat}<input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} maxLength={120} required /></label><label>{t.mealServes}<input value={v.serves} onChange={(e) => setV({ ...v, serves: e.target.value.replace(/\D/g, "").slice(0, 3) })} inputMode="numeric" /></label></div>
      {other && <button type="button" className="link again" onClick={() => { setV({ ...v, lines: portions(v.lines, now / was) }); setWas(now); }}>{t.mealScale(was, now)}</button>}
      <label>{t.mealLines}<textarea value={v.lines} onChange={(e) => setV({ ...v, lines: e.target.value })} rows={tall(v.lines)} maxLength={4000} placeholder={t.mealHint} /></label>
      <label>{t.mealSteps}<textarea value={v.steps} onChange={(e) => setV({ ...v, steps: e.target.value })} rows={tall(v.steps)} maxLength={8000} placeholder={t.mealStepsHint} /></label>
      <label>{t.mealNote}<input value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} maxLength={2000} inputMode="url" autoComplete="off" /></label>
      <button className="main" disabled={busy}>{t.save}</button>
      {v.lines.trim() && fresh && <button className="link" value="list" disabled={busy}>{t.mealOnList}</button>}
      {!fresh && url && <a className="link golink" href={url} target="_blank" rel="noreferrer noopener">{t.mealLink}</a>}
      {!fresh && <button type="button" className="off" onClick={() => { remove(); shut(); }}>{t.del}</button>}
      <button type="button" className="plain" onClick={shut}>{t.close}</button>
    </>}</Sheet>
  );
}
/** A recipe to cook from: for as many people as there are tonight, with ingredients and steps to tick off. */
function View({ recipe: r, meal, c, close, plan, change }: { recipe: Recipe; meal?: Meal; c: Ctx; close: () => void; plan?: () => void; change?: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const { t } = c, url = link(r.note), extra = r.note.replace(url ?? "", "").trim(), [people, setPeople] = useState(r.serves ?? 0), times = r.serves ? people / r.serves : 1, [done, setDone] = useState<Set<string>>(new Set());
  const lines = r.lines.split("\n").filter((l) => l.trim()), steps = stepList(r.steps ?? ""), head = (l: string) => /:$/.test(l.trim()), parts = lines.map((l) => (head(l) ? null : portion(l, times)));
  const flip = (k: string) => setDone((s) => { const x = new Set(s); if (!x.delete(k)) x.add(k); return x; });
  const ahead = meal ? [meal] : c.meals.filter((m) => m.day >= c.today && !m.leftover && recipeOf(m, c.recipes)?.id === r.id).sort((a, b) => a.day.localeCompare(b.day));
  const rows: Row[] = [...ahead.map((m): Row => ({ t: "meal", id: m.id })), { t: "recipe", id: r.id }], next = ahead.find((m) => !m.shopped) ?? (meal && ahead[0]);   // a planned meal keeps its own ingredients, so that they are never added twice
  const put = () => list([{ ...(next ? { t: "meal" as const, id: next.id } : { t: "recipe" as const, id: r.id }), name: r.name, lines: lines.map((l, i) => { const p = parts[i]; return p ? `${p.qty} ${p.rest}`.trim() : l; }).join("\n") }], [], c);
  let nr = 0;
  return (
    <Sheet submit={put} close={close}>{(shut) => <>
      <h2 className="shopfor" ref={title} tabIndex={-1}>{r.name}</h2>
      {r.serves ? <div className="serves"><span>{t.mealFor(people)}</span><button type="button" aria-label={t.fewer} disabled={people <= 1} onClick={() => setPeople(people - 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button><button type="button" aria-label={t.more} disabled={people >= 50} onClick={() => setPeople(people + 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button></div> : null}
      <div className="read"><h3>{t.mealIn}</h3>{lines.length > 0 ? <ul>{lines.map((l, i) => { const p = parts[i]; return p ? <li key={i}><button type="button" role="checkbox" aria-checked={done.has(`i${i}`)} onClick={() => flip(`i${i}`)}><b>{p.qty}</b><span>{p.rest}</span></button></li> : <li key={i} className="part">{l.trim().slice(0, -1)}</li>; })}</ul> : <p className="mute">{t.mealNo}</p>}</div>
      <div className="read"><h3>{t.mealHowTo}</h3>{steps.length > 0 ? <ol>{steps.map((l, i) => (head(l) ? <li key={i} className="part">{l.trim().slice(0, -1)}</li> : <li key={i}><button type="button" role="checkbox" aria-checked={done.has(`s${i}`)} onClick={() => flip(`s${i}`)}><b>{++nr}</b><span>{l}</span></button></li>))}</ol> : <p className="mute">{t.mealNoSteps}</p>}{extra && <p>{extra}</p>}</div>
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

export function Meals({ day, pick, found, clear, ...c }: Ctx & { day: string; pick: (d: string) => void; found: string; clear: () => void }) {
  const { t, lang, today, meals, recipes, send } = c, [open, setOpen] = useState<Open>(null), start = monday(day), days = Array.from({ length: 7 }, (_, i) => plus(start, i)), ahead = days.filter((d) => d >= today);
  const week = meals.filter((m) => m.day >= start && m.day <= days[6]), shop = week.filter((m) => m.day >= today && !m.shopped && !m.leftover), empty = ahead.filter((d) => !week.some((m) => m.day === d && m.slot === "dinner"));
  const blank = (d: string, slot: Slot = "dinner"): Meal => ({ id: crypto.randomUUID(), name: "", day: d, slot, recipe: null, who: "", shopped: false, leftover: false, list: [], by: "" });
  const last = (r: Recipe) => meals.filter((m) => m.day < today && recipeOf(m, recipes)?.id === r.id).map((m) => m.day).sort().at(-1);
  function plan() {
    const ids: string[] = [], ops = fill(ahead, meals, recipes).flatMap(({ day, recipe }): Op[] => { const id = crypto.randomUUID(); ids.push(id); return [{ t: "meal", id, name: recipe.name, day, slot: "dinner", recipe: recipe.id }]; });
    send(ops); c.say(t.mealFilled(ops.length), () => send(ids.map((id): Op => ({ t: "meal", id, gone: true }))));
  }
  const add = (paste = "") => setOpen({ kind: "recipe", fresh: true, paste, row: { id: crypto.randomUUID(), name: "", lines: "", steps: "", serves: null, note: "", list: [], by: "" } });
  useEffect(() => { if (found) { add(found); clear(); } }, [found]);   // a link typed at the bottom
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
              {rows.map((m) => <button key={m.id} className="ent" onClick={() => setOpen({ kind: "meal", row: m })}><i className={tone(c.people, m.who)} aria-hidden="true" /><span>{m.name}{(m.slot !== "dinner" || m.who) && <small>{[m.slot !== "dinner" ? t.slots[m.slot] : "", m.leftover ? t.mealLeftTag : "", m.who].filter(Boolean).join(", ")}</small>}</span>{m.shopped && <svg className="wrist" viewBox="0 0 24 24" role="img" aria-label={t.mealShopped}><path d="M4 9h16l-2 11H6zM8 9l4-6 4 6" /></svg>}</button>)}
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
        <button className="link" onClick={() => add()}>{t.mealSaveNew}</button>
      </div>
      <section><h2>{t.mealBox}<button onClick={() => add()}>{t.mealNew}</button></h2>
        {recipes.length ? <ul>{[...recipes].sort((a, b) => a.name.localeCompare(b.name)).map((r) => { const n = ingredients(r.lines).length, l = last(r); return (
          <li key={r.id}><button className="ev" onClick={() => setOpen({ kind: "view", id: r.id })}><span className="nm">{r.name}<small>{[n ? t.mealHas(n) : t.mealNo, l ? t.mealLast(short(l)) : ""].filter(Boolean).join(". ")}</small></span></button><More label={`${t.edit}: ${r.name}`} onClick={() => setOpen({ kind: "recipe", row: r })} /></li>); })}</ul>
          : <><p className="mute">{t.mealStart}</p><button className="main" onClick={() => send(STARTERS[lang].map(([name, lines]): Op => ({ t: "recipe", id: crypto.randomUUID(), name, lines })))}>{t.mealStartDo}</button></>}
      </section>
      {open?.kind === "meal" && <MealSheet key={open.row.id} row={open.row} fresh={open.fresh} c={c} close={() => setOpen((o) => (o?.kind === "meal" ? null : o))} find={add} />}
      {seen && <View key={seen.id} recipe={seen} c={c} close={() => setOpen((o) => (o?.kind === "view" ? null : o))} plan={() => planOne(seen)} change={() => setOpen({ kind: "recipe", row: seen })} />}
      {open?.kind === "recipe" && <RecipeSheet key={open.row.id} row={open.row} fresh={open.fresh} paste={open.paste} c={c} close={() => setOpen(null)} />}
      {open?.kind === "shop" && <ShopSheet meals={open.meals} c={c} close={() => setOpen(null)} />}
    </>
  );
}

/** What is for supper, on Today. */
export function Tonight(c: Ctx) {
  const { t } = c, on = c.meals.filter((m) => m.day === c.today).sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot)), none = !on.some((m) => m.slot === "dinner"), [open, setOpen] = useState<string | null>(null), meal = on.find((m) => m.id === open), recipe = meal && recipeOf(meal, c.recipes);
  if (!c.recipes.length && !on.length) return null;
  return <section><h2>{t.mealToday}<button onClick={() => c.go("meals")}>{none ? t.mealPlan : t.mealSee}</button></h2>{on.length ? <ul>{on.map((m) => <li key={m.id}><button className="ev" disabled={!recipeOf(m, c.recipes)} onClick={() => setOpen(m.id)}><span className="nm">{m.name}<small>{[t.slots[m.slot], m.leftover ? t.mealLeftTag : "", m.who].filter(Boolean).join(", ")}</small></span></button></li>)}</ul> : <p className="mute">{t.mealNone}</p>}{new Date().getHours() < 15 && <Again day={c.today} c={c} />}{meal && recipe && <View recipe={recipe} meal={meal.leftover ? undefined : meal} c={c} close={() => setOpen(null)} />}</section>;
}
