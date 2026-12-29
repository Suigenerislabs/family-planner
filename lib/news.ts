// Tells the others when someone adds to the shopping list or the calendar. No sending happens here, so all of it can be tested.
import type { Query } from "./store.ts";
import type { Op } from "./types.ts";
import { words, type Lang } from "./words.ts";

export const QUIET = 30;   // seconds without a new thing before the others hear, so that ten things make one message
const of = (ops: Op[], t: Op["t"]) => [...new Set(ops.filter((o) => o.t === t).map((o) => o.id))];

/** Call before the changes are made, in the same transaction. What it gives back is called after them, and says whether there is news. */
export async function watchFor(q: Query, ops: Op[], by: string, user = ""): Promise<() => Promise<boolean>> {
  const items = of(ops, "item"), days = [...of(ops, "event"), ...of(ops, "todo")];
  if (!items.length && !days.length) return async () => false;
  await q("select v from list_version for update");   // two phones take turns
  // New is new, or a bought thing that is needed again. A tick taken back at once is neither, and nor is an undo.
  const { rows } = await q(`select id from items where id = any($1::uuid[]) and (gone_at is not null or done_at is null or done_at > now() - interval '2 minutes')
    union all select id from events where id = any($2::uuid[]) union all select id from todos where id = any($2::uuid[])`, [items, days]);
  const old = new Set(rows.map((r) => r.id)), fresh = [...items, ...days].filter((x) => !old.has(x));
  return async () => fresh.length > 0 && (await q(`insert into news (id, kind, who, user_id)
      select id, 'item', $2, $3 from items where id = any($1::uuid[]) and gone_at is null and done_at is null
      union all select id, 'event', $2, $3 from events where id = any($1::uuid[]) and gone_at is null
      union all select id, 'todo', $2, $3 from todos where id = any($1::uuid[]) and gone_at is null and done_on is null and day is not null and owner = ''
    on conflict (id) do update set who = $2, user_id = $3, at = clock_timestamp(), told = null returning id`, [fresh, by, user])).rows.length > 0;
}

export type News = { ids: string[]; user: string; items: { name: string; qty: string }[]; days: { name: string; day: string; time: string | null; place: string }[] };
/** Takes what is still untold, once that person has been quiet for a while. What was taken off again in the meantime is left out. */
export async function takeNews(q: Query, by: string): Promise<News | null> {
  const { rows } = await q(`update news set told = now() where who = $1 and told is null and not exists
      (select 1 from news n where n.who = $1 and n.told is null and n.at > now() - make_interval(secs => $2) and not exists (select 1 from news o where o.who = $1 and o.told is null and o.at < now() - interval '5 minutes'))
    returning id, user_id, at > now() - interval '12 hours' as fresh`, [by, QUIET - 5]);
  if (!rows.length) return null;
  const ids = rows.filter((r) => r.fresh).map((r) => r.id);
  const { rows: items } = await q("select i.name, i.qty from items i join news n on n.id = i.id where i.id = any($1::uuid[]) and i.gone_at is null and i.done_at is null order by n.at, i.created_at", [ids]);
  const { rows: days } = await q(`select name, to_char(day, 'YYYY-MM-DD') as day, to_char(at, 'HH24:MI') as time, place from events where id = any($1::uuid[]) and gone_at is null
    union all select name, to_char(day, 'YYYY-MM-DD'), to_char(at, 'HH24:MI'), '' from todos where id = any($1::uuid[]) and gone_at is null and done_on is null and day is not null and owner = '' order by 2, 3 nulls first`, [ids]);
  return { ids: rows.map((r) => r.id), user: rows[0].user_id, items, days };
}
export const putBack = (q: Query, ids: string[]) => q("update news set told = null where id = any($1::uuid[])", [ids]);

export function newsText(n: Pick<News, "items" | "days">, by: string, lang: Lang): { kind: "shop" | "cal"; title: string; body: string }[] {
  const t = words[lang], who = by.replace(/^\+/, ""), some = (l: string[], most: number, glue: string) => [...l.slice(0, most), ...(l.length > most ? [`+${l.length - most}`] : [])].join(glue);
  const date = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(lang === "af" ? "af-ZA" : "en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(/[.,]/g, "");
  return [
    ...(n.items.length ? [{ kind: "shop" as const, title: t.newsShop(who), body: some(n.items.map((i) => (i.qty ? `${i.name} (${i.qty})` : i.name)), 10, ", ") }] : []),
    ...(n.days.length ? [{ kind: "cal" as const, title: t.newsCal(who), body: some(n.days.map((d) => `${date(d.day)}${d.time ? ` ${d.time}` : ""}: ${d.name}${d.place ? ` (${d.place})` : ""}`), 5, "\n") }] : []),
  ];
}
