import { CATS } from "@/lib/groceries";
import type { Item } from "@/lib/types";
import type { Ctx } from "./planner";
import { More } from "./rows";

export function Shopping({ t, items, send, edit, say, helper, me }: Ctx) {
  const open = items.filter((i) => !i.done), done = items.filter((i) => i.done);
  const aisles = CATS.map((c) => ({ c, rows: open.filter((i) => i.cat === c || (c === "other" && !CATS.includes(i.cat as never))) })).filter((a) => a.rows.length);
  const row = (i: Item) => (
    <li key={i.id} className={i.done ? "got" : ""}>
      {helper ? <span className="tick plainrow"><span className="nm">{i.name}</span>{i.qty && <b>{i.qty}</b>}</span>
        : <button className="tick" role="checkbox" aria-checked={i.done} onClick={() => send([{ t: "item", id: i.id, done: !i.done }])}>
          <span className="box" aria-hidden="true" /><span className="nm">{i.name}</span>{(i.by === "auto" || i.by.startsWith("+")) && !i.done && <small>{i.by === "auto" ? t.usual : i.by.slice(1)}</small>}{i.qty && <b>{i.qty}</b>}
        </button>}
      {(!helper || i.by === `+${me}`) && <More label={`${t.edit}: ${i.name}`} onClick={() => edit({ t: "item", row: i })} />}
    </li>
  );
  const clear = () => {
    send(done.map((i) => ({ t: "item", id: i.id, gone: true })));
    say(t.cleared, () => send(done.map(({ by, ...i }) => ({ t: "item", ...i, gone: false }))));
  };
  return (
    <>
      {!items.length && <p className="empty">{t.empty}</p>}
      {aisles.map(({ c, rows }) => <section key={c}><h2>{t.cats[c]}</h2><ul>{rows.map(row)}</ul></section>)}
      {done.length > 0 && <section className="trolley"><h2>{t.trolley}<button onClick={clear}>{t.clear}</button></h2><ul>{done.map(row)}</ul></section>}
    </>
  );
}
