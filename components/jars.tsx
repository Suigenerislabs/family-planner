import { useId, useState } from "react";
import type { Jar } from "@/lib/types";
import type { Ctx } from "./planner";
import { More } from "./rows";

export const rand = (n: number) => `${n < 0 ? "-" : ""}R\u00a0${String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")}`;

/** A jar of preserved oranges. It fills as the money goes in. */
function Glass({ part }: { part: number }) {
  const id = useId(), top = 112 - part * 78;
  return (
    <svg viewBox="0 0 100 124" aria-hidden="true">
      <clipPath id={id}><path d="M14,40C14,32 22,30 24,24H76C78,30 86,32 86,40V104A10,10 0 0 1 76,114H24A10,10 0 0 1 14,104Z" /></clipPath>
      <g clipPath={`url(#${id})`}>
        <rect width="100" height="124" className="glass" />
        <g className="fill" style={{ transform: `translateY(${top}px)` }}><path d="M0,0Q25,-5 50,0T100,0V100H0Z" fill="#f58220" /><g fill="#ffc94d"><circle cx="30" cy="22" r="13" /><circle cx="66" cy="34" r="14" /><circle cx="34" cy="60" r="14" /><circle cx="72" cy="74" r="13" /></g><g stroke="#d9610f" strokeWidth="2"><path d="M30,11v22M20.500,16.500l19,11M20.500,27.500l19,-11M66,22v24M55.600,28l20.800,12M55.600,40l20.800,-12M34,48v24M23.600,54l20.800,12M23.600,66l20.800,-12M72,63v22M62.500,68.500l19,11M62.500,79.500l19,-11" /></g></g>
        <path d="M14,24H24V114H14Z" fill="#fff" opacity=".22" />
      </g>
      <path d="M20,8H80V24H20Z" className="lid" /><path d="M20,18H80V24H20Z" fill="#000" opacity=".16" />
    </svg>
  );
}
function One({ jar, c }: { jar: Jar; c: Ctx }) {
  const { t, send } = c, [text, setText] = useState(""), has = c.puts.filter((p) => p.jar === jar.id).reduce((n, p) => n + p.amount, 0), n = Math.round(parseFloat(text.replace(/[\sR]/gi, "").replace(",", ".")) || 0);
  function put(sign: 1 | -1) {
    if (n <= 0 || n > 1e8) return;
    const id = crypto.randomUUID();
    send([{ t: "put", id, jar: jar.id, amount: n * sign, day: c.today }]); setText("");
    c.say(sign > 0 ? t.wentIn(rand(n)) : t.wentOut(rand(n)), () => send([{ t: "put", id, gone: true }]));
  }
  return (
    <div className="jar">
      <Glass part={Math.max(0, Math.min(1, has / jar.goal))} />
      <div><h3>{jar.name}<More label={`${t.edit}: ${jar.name}`} onClick={() => c.edit({ t: "jar", row: jar })} /></h3>
        <p><b>{rand(has)}</b> {has >= jar.goal ? t.full : t.ofRand(rand(jar.goal))}</p>
        <form onSubmit={(e) => { e.preventDefault(); put(1); }}><input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder={t.amount} aria-label={t.amount} maxLength={12} autoComplete="off" /><button className="main">{t.putIn}</button></form>
        {n > 0 && has > 0 && <button className="link" onClick={() => put(-1)}>{t.takeOut}</button>}
      </div>
    </div>
  );
}
export function Jars(c: Ctx) {
  const add = () => c.edit({ t: "jar", fresh: true, row: { id: crypto.randomUUID(), name: "", goal: 0, by: "" } });
  return <section><h2>{c.t.jars}</h2>{c.jars.map((j) => <One key={j.id} jar={j} c={c} />)}<button className="link" onClick={add}>{c.t.jarNew}</button></section>;
}
