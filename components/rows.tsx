import { ends } from "@/lib/days";
import type { Event, Todo } from "@/lib/types";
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
export function TodoRow({ d, c }: { d: Todo; c: Ctx }) {
  return (
    <li className={d.on ? "got" : ""}>
      <button className="tick" role="checkbox" aria-checked={!!d.on} onClick={() => c.send([{ t: "todo", id: d.id, on: d.on ? null : c.today }])}>
        <span className="box" aria-hidden="true" /><span className="nm">{d.name}{(d.who || (d.day && d.day !== c.today)) && <small>{[d.who, d.day && d.day !== c.today ? say(d.day, c.lang, { weekday: "short", day: "numeric", month: "short" }) : ""].filter(Boolean).join(", ")}</small>}</span>
      </button>
      <More label={`${c.t.edit}: ${d.name}`} onClick={() => c.edit({ t: "todo", row: d })} />
    </li>
  );
}
