// What the planner does by itself each night. Every step is safe to run twice.
import { plus } from "./days.ts";
import type { Query } from "./store.ts";

/** Things ticked off long ago leave the list. */
const trolley = async (q: Query) => (await q("update items set gone_at = now() where gone_at is null and done_at < now() - interval '12 hours' returning id")).rows.length;

/** The day a thing is due again, from the days it was bought. Null without a clear habit. */
export function nextBuy(days: string[]): string | null {
  const d = [...new Set(days)].sort(), gaps = d.slice(1).map((x, i) => (Date.parse(x) - Date.parse(d[i])) / 864e5).slice(-8);
  if (gaps.length < 3) return null;
  const mid = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)], steady = gaps.filter((g) => Math.abs(g - mid) <= Math.max(2, mid * 0.4)).length;
  return mid >= 3 && mid <= 60 && steady >= gaps.length * 0.6 ? plus(d.at(-1)!, Math.round(mid)) : null;
}
/** Puts back what is bought at regular times. Taking it off the list keeps it off until it is bought again. */
async function usual(q: Query, today: string) {
  const { rows } = await q(`select (array_agg(name order by created_at desc))[1] as name, (array_agg(cat order by created_at desc))[1] as cat, (array_agg(qty order by created_at desc))[1] as qty,
      array_agg(to_char(done_at at time zone 'Africa/Johannesburg', 'YYYY-MM-DD')) filter (where done_at is not null) as days
    from items where created_at > now() - interval '300 days' group by lower(name)
    having count(done_at) >= 4 and not bool_or(done_at is null and gone_at is null) and max(created_at) <= max(done_at)`);
  let n = 0;
  for (const r of rows) {
    const due = nextBuy(r.days);
    if (!due || due > today || plus(due, 30) < today) continue;   // long overdue: the habit has ended
    await q("insert into items (id, name, qty, cat, added_by) values (gen_random_uuid(), $1, $2, $3, 'auto')", [r.name, r.qty, r.cat]); n++;
  }
  return n;
}

/** A long run missed yesterday moves to today, once, if today is clear and tomorrow is not a hard day.
 *  Only for people whose watch reported in tonight: for anyone else it may simply not have been ticked. Other missed runs are let go, never stacked up. */
async function longRun(q: Query, today: string, who: string[]) {
  const yesterday = plus(today, -1);
  const { rows } = await q(`select s.id from sessions s where s.kind = 'long' and s.day = $1 and s.done_on is null and s.gone_at is null and lower(s.who) = any($3::text[])
      and not exists (select 1 from sent where key = 'moved-' || s.id)
      and not exists (select 1 from sessions o where o.gone_at is null and lower(o.who) = lower(s.who) and (
        (o.day = $2::date and o.kind in ('easy', 'steady', 'long', 'race')) or (o.day = $2::date + 1 and o.kind in ('steady', 'long')) or (o.kind = 'race' and o.day between $2::date and $2::date + 13)))`, [yesterday, today, who]);
  for (const { id } of rows) { await q("insert into sent (key) values ($1) on conflict do nothing", [`moved-${id}`]); await q("update sessions set day = $2 where id = $1", [id, today]); }
  return rows.length;
}

/** Call inside a transaction. Says whether anything changed. */
export async function tidy(q: Query, today: string, watched: string[]): Promise<boolean> {
  await q("select v from list_version for update");   // takes turns with the phones
  const n = (await trolley(q)) + (await usual(q, today)) + (await longRun(q, today, watched));
  if (n) await q("update list_version set v = v + 1");
  return n > 0;
}
