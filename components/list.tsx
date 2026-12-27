"use client";
import { UserButton, SignOutButton } from "@clerk/nextjs";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CATS, guessCat, parseLines } from "@/lib/groceries";
import type { Item } from "@/lib/types";
import { useList } from "@/lib/use-list";
import { words, type Lang } from "@/lib/words";
import { Label } from "./label";

/** The first visit loads before the service worker is running, so hand it the page and its code. */
async function keepForOffline() {
  await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const box = await caches.open("shell-1");   // the same name as in public/sw.js
  const files = performance.getEntriesByType("resource").map((r) => r.name).filter((n) => n.startsWith(`${location.origin}/_next/static/`));
  await Promise.all(["/", ...new Set(files)].map(async (f) => { if (f !== "/" && (await box.match(f))) return; const r = await fetch(f); if (r.ok && !r.redirected) await box.put(f, r); }));
}

export function List() {
  const { state, items, waiting, problem, stranger, send } = useList();
  const [lang, setLang] = useState<Lang>("en"), [text, setText] = useState(""), [edit, setEdit] = useState<Item | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null), timer = useRef(0);
  const t = words[lang];

  useEffect(() => {
    let l = navigator.language.startsWith("af") ? "af" : "en";
    try { l = localStorage.getItem("lang") ?? l; } catch {}
    setLang(l === "af" ? "af" : "en");
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") keepForOffline().catch(() => {});
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { if (edit) dialog.current?.showModal(); }, [edit]);

  const say = (text: string, undo?: () => void) => { clearTimeout(timer.current); setToast({ text, undo }); timer.current = window.setTimeout(() => setToast(null), 6000); };
  const open = items.filter((i) => !i.done), done = items.filter((i) => i.done);
  const aisles = CATS.map((c) => ({ c, rows: open.filter((i) => i.cat === c || (c === "other" && !CATS.includes(i.cat as never))) })).filter((a) => a.rows.length);
  const typed = text.split(/\n|,/).pop()!.trim().toLowerCase();
  const chips = useMemo(() => {
    const on = new Set(items.map((i) => i.name.toLowerCase()));
    return (state?.often ?? []).filter((o) => !on.has(o.name.toLowerCase()) && (!typed || o.name.toLowerCase().includes(typed))).slice(0, 6);
  }, [state, items, typed]);

  function add(raw: string) {
    let said = false;
    const now = [...items];
    send(parseLines(raw).flatMap(({ name, qty }) => {
      const same = now.find((i) => i.name.toLowerCase() === name.toLowerCase());
      if (same && !same.done) { if (!qty || qty === same.qty) { said = true; say(t.dup(same.name)); return []; } return [{ id: same.id, qty }]; }
      if (same) return [{ id: same.id, done: false, qty }];
      const it = { id: crypto.randomUUID(), name, qty, cat: guessCat(name, state?.often) };
      now.push({ ...it, by: "", done: false });
      return [it];
    }));
    if (!said) setToast(null);
  }
  const back = (rows: Item[]) => () => { send(rows.map(({ by, ...i }) => ({ ...i, gone: false }))); setToast(null); };
  const submit = (e: FormEvent) => { e.preventDefault(); if (text.trim()) { add(text); setText(""); } };
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), name = String(f.get("name")).trim();
    if (edit && name) send([{ id: edit.id, name, qty: String(f.get("qty")).trim(), cat: String(f.get("cat")) }]);
    dialog.current?.close();
  }
  const row = (i: Item) => (
    <li key={i.id} className={i.done ? "got" : ""}>
      <button className="tick" role="checkbox" aria-checked={i.done} onClick={() => send([{ id: i.id, done: !i.done }])}>
        <span className="box" aria-hidden="true" /><span className="nm">{i.name}</span>{i.qty && <b>{i.qty}</b>}
      </button>
      <button className="more" onClick={() => setEdit(i)} aria-label={`${t.edit}: ${i.name}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" /></svg></button>
    </li>
  );

  if (stranger != null) return <main className="door"><div><h1>{t.notFamily}</h1><p>{t.notFamilyMore(stranger)}</p><SignOutButton><button className="main">{t.out}</button></SignOutButton></div></main>;
  return (
    <>
      <header>
        <Label />
        <div className="top"><button className="lang" onClick={() => { const l = lang === "en" ? "af" : "en"; setLang(l); try { localStorage.setItem("lang", l); } catch {} }}>{t.lang}</button><UserButton /></div>
        <h1>{t.title}</h1>
        <p>{state ? (open.length ? t.left(open.length) : t.none) : "\u00a0"}</p>
      </header>
      <main>
        <p className="note" role="status">{problem === "offline" ? t.offline : problem === "trouble" ? t.trouble : problem === "refused" ? t.refused : ""}{waiting > 0 && problem ? ` ${t.waiting(waiting)}.` : ""}</p>
        {state && !items.length && <p className="empty">{t.empty}</p>}
        {aisles.map(({ c, rows }) => <section key={c}><h2>{t.cats[c]}</h2><ul>{rows.map(row)}</ul></section>)}
        {done.length > 0 && <section className="trolley"><h2>{t.trolley}<button onClick={() => { send(done.map((i) => ({ id: i.id, gone: true }))); say(t.cleared, back(done)); }}>{t.clear}</button></h2><ul>{done.map(row)}</ul></section>}
      </main>
      <footer>
        {toast && <div className="toast" role="status"><span>{toast.text}</span>{toast.undo && <button onClick={toast.undo}>{t.undo}</button>}</div>}
        {chips.length > 0 && <div className="chips" aria-label={t.often}>{chips.map((c) => <button key={c.name} onClick={() => { add(c.name); setText(""); }}>{c.name}</button>)}</div>}
        <form onSubmit={submit}><input value={text} onChange={(e) => setText(e.target.value)} placeholder={t.add} aria-label={t.add} enterKeyHint="done" autoComplete="off" maxLength={2000} /><button className="main">{t.addB}</button></form>
      </footer>
      <dialog ref={dialog} onClose={() => setEdit(null)} onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }}>
        {edit && <form onSubmit={save} key={edit.id}>
          <label>{t.name}<input name="name" defaultValue={edit.name} maxLength={120} required /></label>
          <label>{t.qty}<input name="qty" defaultValue={edit.qty} maxLength={40} /></label>
          <label>{t.aisle}<select name="cat" defaultValue={edit.cat}>{CATS.map((c) => <option key={c} value={c}>{t.cats[c]}</option>)}</select></label>
          <button className="main">{t.save}</button>
          <button type="button" className="off" onClick={() => { send([{ id: edit.id, gone: true }]); say(t.removed(edit.name), back([edit])); dialog.current?.close(); }}>{t.remove}</button>
          <button type="button" className="plain" onClick={() => dialog.current?.close()}>{t.close}</button>
        </form>}
      </dialog>
    </>
  );
}
