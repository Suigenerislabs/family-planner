import { ends, nextTime } from "@/lib/days";
import type { Event, Session, Todo } from "@/lib/types";
import { say, type Ctx } from "./planner";

export const tone = (people: string[], who: string) => `p${who ? (people.indexOf(who) + 1) % 5 : 0}`;
const More = ({ label, onClick }: { label: string; onClick: () => void }) => <button className="more" onClick={onClick} aria-label={label}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" /></svg></button>;
export { More };

export function EventRow({ e, day, c }: { e: Event; day: string; c: Ctx }) {
  return (
    <li><button className="ev" onClick={() => c.edit({ t: "event", row: e, day })}>
      <span className={`dot ${tone(c.people, e.who)}`} aria-hidden="true" />
      <span className="at">{e.time ? <>{e.time}<small>{ends(e)}</small></> : c.t.allDay}</span>
      <span className="nm">{e.name}{(e.who || e.note) && <small>{[e.who, e.note].filter(Boolean).join(". ")}</small>}</span>
    </button></li>
  );
}
export const Bell = ({ label }: { label: string }) => <svg className="wrist" viewBox="0 0 24 24" role="img" aria-label={label}><path d="M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 22h4" /></svg>;
const Lock = ({ label }: { label: string }) => <svg className="wrist" viewBox="0 0 24 24" role="img" aria-label={label}><path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3" /></svg>;
/** `star`: on someone's own page, where one tap says a task must happen. Elsewhere a lock shows that nobody else sees it. */
export function TodoRow({ d, c, star = false, moved = false }: { d: Todo; c: Ctx; star?: boolean; moved?: boolean }) {
  function tick() {
    if (!d.rep || d.on) return c.send([{ t: "todo", id: d.id, on: d.on ? null : c.today }]);
    const day = nextTime(d, c.today);
    c.send([{ t: "todo", id: d.id, day }]); c.say(c.t.againOn(say(day, c.lang, { weekday: "long", day: "numeric", month: "long" })), () => c.send([{ t: "todo", id: d.id, day: d.day }]));
  }
  const small = [d.mine ? "" : d.who, moved ? c.t.mineMoved : "", d.day && d.day !== c.today ? say(d.day, c.lang, { weekday: "short", day: "numeric", month: "short" }) : "", d.rep ? c.t.reps[d.rep] : ""].filter(Boolean).join(", ");
  return (
    <li className={d.on ? "got" : ""}>
      <button className="tick" role="checkbox" aria-checked={!!d.on} onClick={tick}>
        <span className="box" aria-hidden="true" /><span className="nm">{d.name}{small && <small>{small}</small>}</span>{d.mine && !star && <Lock label={c.t.onlyYou} />}{!d.on && d.time && d.remind != null && <Bell label={c.t.reminded} />}{d.time && <b>{d.time}</b>}
      </button>
      {star && !d.on && <button className="more star" aria-pressed={!!d.must} aria-label={`${c.t.must}: ${d.name}`} onClick={() => c.send([{ t: "todo", id: d.id, must: !d.must }])}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.500l2.600 5.500 6 .8-4.400 4.200 1.100 6-5.300-2.900L6.700 20l1.100-6L3.400 9.800l6-.8z" /></svg></button>}
      <More label={`${c.t.edit}: ${d.name}`} onClick={() => c.edit({ t: "todo", row: d })} />
    </li>
  );
}

export const km = (n: number) => (n % 1 ? n.toFixed(1).replace(".", ",") : String(n));
/** One training session. Ticking it asks how it felt, right there in the row. */
export function SessionRow({ s, c, named = false }: { s: Session; c: Ctx; named?: boolean }) {
  const { t } = c, late = !s.on && s.day < c.today, much = s.km ? `${km(s.km)} km` : s.mins ? t.mins(s.mins) : "";
  return (
    <li className={`run ${s.on ? "got" : ""}`}>
      <button className="tick" role="checkbox" aria-checked={!!s.on} onClick={() => c.send([{ t: "session", id: s.id, on: s.on ? null : c.today > s.day ? s.day : c.today, ...(s.on ? { felt: null } : {}) }])}>
        <span className="box" aria-hidden="true" />
        <span className="nm">{named && s.who ? `${s.who}: ` : ""}{t.kindsRun[s.kind]}<small>{[named ? "" : say(s.day, c.lang, { weekday: "long" }) + (s.time ? ` ${s.time}` : ""), s.ran && s.ran !== s.km ? t.ran(km(s.km)) : "", s.on ? (s.felt ? t.feels[s.felt - 1] : "") : late ? "" : s.note || (named ? "" : t.how[s.kind])].filter(Boolean).join(". ")}{s.on && s.said ? `. ${s.said}` : ""}</small></span>
        {!s.on && c.onWatch.includes(s.id) && <svg className="wrist" viewBox="0 0 24 24" role="img" aria-label={t.onWatch}><path d="M8 7l1-5h6l1 5M8 17l1 5h6l1-5" /><circle cx="12" cy="12" r="6.5" /></svg>}{much && <b>{s.ran ? `${km(s.ran)} km` : much}</b>}
      </button>
      <More label={`${t.edit}: ${t.kindsRun[s.kind]}`} onClick={() => c.edit({ t: "session", row: s })} />
      {s.on && !s.felt && <div className="felt" role="group" aria-label={t.felt}><span>{t.felt}</span>{t.feels.map((f, i) => <button key={f} onClick={() => c.send([{ t: "session", id: s.id, felt: i + 1 }])}>{f}</button>)}</div>}
    </li>
  );
}
