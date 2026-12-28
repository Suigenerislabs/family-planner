import { useId, useState, type FormEvent, type ReactNode } from "react";
import { guessKind, jarState, KINDS } from "@/lib/jars";
import type { Jar, JarKind } from "@/lib/types";
import { say, type Ctx } from "./planner";
import { More } from "./rows";
import { Sheet } from "./sheet";

export const rand = (n: number) => `${n < 0 ? "-" : ""}R\u00a0${String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")}`;
const whole = (s: string) => Math.round(parseFloat(s.replace(/[\sR]/gi, "").replace(",", ".")) || 0);

/** What the jar is for, drawn on its label. Each fits a 24 by 24 square. */
const SIGN: Record<JarKind, ReactNode> = {
  trip: <path d="M2,14l3,-1l3,2l4,-2L6,5l2.500,-.6L16,11l4,-1.500q2.500,-.6 3,.8q.2,1.400 -2,2.200L7,18.500q-1.500,.4 -2.400,-.8Z" />,
  home: <path d="M12,3L22,12H19V21H14V15H10V21H5V12H2Z" />,
  car: <path d="M5,7H15L19,12H22V17H20a2.500,2.500 0 0 1 -5,0H9a2.500,2.500 0 0 1 -5,0H2V12Z" />,
  child: <path d="M12,2.500a4.500,4.500 0 1 1 0,9a4.500,4.500 0 0 1 0,-9M5,21q0,-8 7,-8t7,8Z" />,
  rainy: <path d="M12,3a10,9 0 0 1 10,9q-2.500,-2 -5,0q-2.500,-2 -4,0v6a3,3 0 0 1 -6,0h2a1,1 0 0 0 2,0v-6q-1.500,-2 -4,0q-2.500,-2 -5,0a10,9 0 0 1 10,-9Z" />,
  other: <path d="M12,2l3,6.500l7,.8l-5.200,4.800l1.400,7L12,17.600L5.800,21.100l1.400,-7L2,9.300l7,-.8Z" />,
};
const Sign = ({ kind }: { kind: JarKind }) => <svg className="sign" viewBox="0 0 24 24" aria-hidden="true">{SIGN[kind]}</svg>;
const COINS = [[20, 6], [44, 10], [70, 4], [32, 22], [58, 24], [82, 20], [18, 38], [46, 40], [72, 38], [30, 56], [60, 56], [84, 54], [20, 74], [48, 74], [74, 72]];

function Glass({ part, kind }: { part: number; kind: JarKind }) {
  const id = useId(), top = 114 - part * 82;
  return (
    <svg viewBox="0 0 100 124" aria-hidden="true">
      <clipPath id={id}><path d="M14,40C14,32 22,30 24,24H76C78,30 86,32 86,40V104A10,10 0 0 1 76,114H24A10,10 0 0 1 14,104Z" /></clipPath>
      <g clipPath={`url(#${id})`}>
        <rect width="100" height="124" className="glass" />
        {part > 0 && <g className="fill" style={{ transform: `translateY(${top}px)` }}><path d="M0,3H100V110H0Z" fill="#eda92c" />{COINS.map(([x, y]) => <g key={`${x}${y}`}><ellipse cx={x} cy={y + 3} rx="13" ry="7" fill="#c98a1c" /><ellipse cx={x} cy={y} rx="13" ry="7" fill="#ffc94d" /></g>)}</g>}
        <path d="M14,24H23V114H14Z" fill="#fff" opacity=".24" />
      </g>
      <path d="M20,8H80V24H20Z" className="lid" /><path d="M20,18H80V24H20Z" fill="#000" opacity=".16" />
      <path d="M30,56H70V92H30Z" fill="#fdf3d8" /><g transform="translate(37 61) scale(1.08)" fill="#12573a">{SIGN[kind]}</g>
    </svg>
  );
}
function Setup({ row, fresh, c, close }: { row: Jar; fresh?: boolean; c: Ctx; close: () => void }) {
  const { t, send } = c, [name, setName] = useState(row.name), [chosen, setChosen] = useState<JarKind | null>(fresh ? null : row.kind), kind = chosen ?? guessKind(name);
  function save(e: FormEvent<HTMLFormElement>) {
    const f = new FormData(e.currentTarget), goal = whole(String(f.get("goal"))), n = name.trim();
    if (!n || goal < 1 || goal > 1e8) return false;
    send([{ t: "jar", id: row.id, name: n, goal, due: String(f.get("due") ?? "") || null, kind }]);
  }
  return (
    <Sheet submit={save} close={close}>{(shut) => <>
      <label className="ask">{t.jarWhat}<input value={name} onChange={(e) => setName(e.target.value)} placeholder={t.jarSuch} maxLength={120} required autoComplete="off" /></label>
      <div className="signs" role="group" aria-label={t.jarKind}>{KINDS.map((k) => <button type="button" key={k} aria-pressed={k === kind} onClick={() => setChosen(k)}><Sign kind={k} />{t.jarKinds[k]}</button>)}</div>
      <div className="two"><label>{t.jarGoal}<input name="goal" inputMode="numeric" defaultValue={row.goal || ""} maxLength={12} required /></label><label>{t.jarDue}<input type="date" name="due" min={c.today} defaultValue={row.due ?? ""} /></label></div>
      <button className="main">{t.save}</button>
      {!fresh && <button type="button" className="off" onClick={() => { const { by, ...j } = row; send([{ t: "jar", id: row.id, gone: true }]); c.say(t.removed(row.name), () => send([{ t: "jar", ...j, gone: false }])); shut(); }}>{t.del}</button>}
      <button type="button" className="plain" onClick={shut}>{t.close}</button>
    </>}</Sheet>
  );
}
function One({ jar, c, change }: { jar: Jar; c: Ctx; change: () => void }) {
  const { t, send } = c, [text, setText] = useState(""), { has, month, need, steps } = jarState(jar, c.puts, c.today), n = whole(text);
  function put(amount: number) {
    if (!amount || Math.abs(amount) > 1e8) return;
    const id = crypto.randomUUID();
    send([{ t: "put", id, jar: jar.id, amount, day: c.today }]); setText("");
    c.say(amount > 0 ? t.wentIn(rand(amount)) : t.wentOut(rand(-amount)), () => send([{ t: "put", id, gone: true }]));
  }
  return (
    <div className="jar">
      <div className="jartop"><Glass part={Math.max(0, Math.min(1, has / jar.goal))} kind={jar.kind ?? "other"} />
        <div><h3>{jar.name}<More label={`${t.edit}: ${jar.name}`} onClick={change} /></h3>
          <p><b>{rand(has)}</b> {has >= jar.goal ? t.full : t.ofRand(rand(jar.goal))}</p>
          {need != null && jar.due && <p>{month >= need ? t.jarOnTrack : t.jarNeed(rand(need), say(jar.due, c.lang, { day: "numeric", month: "long", year: "numeric" }))}{month > 0 && month < need ? ` ${t.jarMonth(rand(month))}` : ""}</p>}
          {!jar.due && has < jar.goal && <p><button className="textlink" onClick={change}>{t.jarNoDue}</button></p>}
        </div>
      </div>
      <div className="steps">{steps.map((s) => <button key={s} onClick={() => put(s)}>+{rand(s)}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); if (n > 0) put(n); }}><input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder={t.amount} aria-label={t.amount} maxLength={12} autoComplete="off" /><button className="main">{t.putIn}</button></form>
      {n > 0 && has > 0 && <button className="link" onClick={() => put(-n)}>{t.takeOut}</button>}
    </div>
  );
}
export function Jars(c: Ctx) {
  const [open, setOpen] = useState<{ row: Jar; fresh?: boolean } | null>(null);
  return (
    <section><h2>{c.t.jars}</h2>{c.jars.map((j) => <One key={j.id} jar={j} c={c} change={() => setOpen({ row: j })} />)}
      <button className="link" onClick={() => setOpen({ fresh: true, row: { id: crypto.randomUUID(), name: "", goal: 0, due: null, kind: "other", by: "" } })}>{c.t.jarNew}</button>
      {open && <Setup {...open} c={c} close={() => setOpen(null)} />}
    </section>
  );
}
