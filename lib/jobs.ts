// Everything that happens after an answer has gone out, or at a later time.
import "server-only";
import * as webpush from "web-push";
import { tidy } from "./auto.ts";
import { moment, today } from "./clock.ts";
import { db } from "./db.ts";
import { date, plus } from "./days.ts";
import { dueBetween, eventText, isFor, jobKey, morningText, stillDue, todoDue, weekText, type Job } from "./remind.ts";
import { newsText, putBack, QUIET, takeNews } from "./news.ts";
import { queue } from "./queue.ts";
import { canSee, readAll, type Query } from "./store.ts";
import { syncWatches, watchKeys } from "./watch.ts";
import type { Lang } from "./words.ts";

const TOPIC = "family", HOUR = 3_600_000;
const q: Query = (s, p) => db().query(s, p);
type Phone = { endpoint: string; user_id?: string; name: string; lang: Lang; keys: { p256dh: string; auth: string } };

/** Puts jobs in the queue for their own time. Asking twice is harmless: each has a key, and `sent` is the last word. */
async function later(jobs: Job[]) {
  for (const j of jobs) {
    const wait = Math.max(0, Math.round((j.due - Date.now()) / 1000));
    if (wait > 6.5 * 86400) continue;
    await queue.send(TOPIC, j, { delaySeconds: wait, retentionSeconds: Math.min(604_800, wait + 7200), idempotencyKey: jobKey(j) });
  }
}
/** The next day and a half of reminders. A nightly job repeats this, and starts the job for the nights after. */
export async function plan() {
  const { events, todos } = await readAll(q, "everyone"), now = Date.now(), t = today();
  await later(dueBetween(events, now, now + 36 * HOUR, todos));
  for (const d of [t, plus(t, 1), plus(t, 2)]) for (const [kind, at] of [["morning", "06:30"], ["tick", "03:10"], ["week", "18:30"]] as const) if (kind !== "week" || date(d).getDay() === 0) if (moment(d, at) > now) await later([{ kind, day: d, due: moment(d, at) }]);
}
/** Someone added something. The others hear once it has been quiet for a moment. */
export const tell = (id: string, by: string) => later([{ kind: "news", id, by, day: today(), due: Date.now() + QUIET * 1000 }]);
const VERSION = process.env.VERCEL_DEPLOYMENT_ID ?? "local";
/** The queue hands a message to the version that sent it. Once a newer version has planned everything itself, the old one keeps quiet. */
async function live(): Promise<boolean> {
  const v = (await q("select value from app_keys where name = 'live'")).rows[0]?.value;
  return !v || v === VERSION;
}
/** Starts the nightly job if it is not running, for instance on the first day, and plans again after each new version. */
let kicked = "";
export async function wake() {
  const t = today();
  if (kicked === t) return;
  kicked = t;
  const { rows } = await q("insert into sent (key) values ($1) on conflict do nothing returning key", [`live-${t}-${VERSION}`]);
  if (rows.length) try { await plan(); await q("insert into app_keys (name, value) values ('live', $1) on conflict (name) do update set value = excluded.value", [VERSION]); } catch (e) { kicked = ""; await q("delete from sent where key = $1", [`live-${t}-${VERSION}`]); throw e; }
}

async function night(): Promise<boolean> {
  const c = await db().connect(), one: Query = (s, p) => c.query(s, p);
  try {
    await one("begin");
    const { rows } = await one("select who from watch_state where error = '' and checked_at > now() - interval '1 hour'");
    const changed = await tidy(one, today(), rows.map((r) => r.who));
    await one("commit");
    return changed;
  } catch (e) { await one("rollback").catch(() => {}); throw e; } finally { c.release(); }
}

let checked = 0;
/** At most every ten minutes, unless a session was changed. */
export async function watches(now = false) {
  if (!watchKeys().size || (!now && Date.now() - checked < 600_000)) return;
  checked = Date.now();
  const c = await db().connect(), one: Query = (s, p) => c.query(s, p);
  try {
    if (!(await one("select pg_try_advisory_lock(727275) as ok")).rows[0].ok) return void (checked = 0);
    try { if (await syncWatches(one, async () => (await readAll(one, "everyone")).sessions)) await one("update list_version set v = v + 1"); }
    finally { await one("select pg_advisory_unlock(727275)"); }
  } finally { c.release(); }
}

/* ---------- notifications ---------- */
export async function pushKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const read = async () => (await q("select value from app_keys where name = 'push'")).rows[0]?.value as string | undefined;
  let v = await read();
  if (!v) { await q("insert into app_keys (name, value) values ('push', $1) on conflict do nothing", [JSON.stringify(webpush.generateVAPIDKeys())]); v = (await read())!; }
  return JSON.parse(v);
}
export async function notify(p: Phone, msg: { title: string; body: string; url: string; tag: string }) {
  const k = await pushKeys(), host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  try {
    await webpush.sendNotification({ endpoint: p.endpoint, keys: p.keys }, JSON.stringify(msg), { TTL: 3600, urgency: "high", timeout: 10_000, vapidDetails: { subject: host ? `https://${host}` : "https://example.com", ...k } });
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await q("delete from devices where endpoint = $1", [p.endpoint]);   // the phone turned them off
    else throw e;
  }
}
async function news(j: Job & { kind: "news" }) {
  const n = await takeNews(q, j.by);
  if (!n) return;   // still busy adding, and a later job follows, or someone was told already
  const phones = (await q("select endpoint, user_id, name, lang, keys from devices")).rows as (Phone & { user_id: string })[];
  let failed: unknown;
  for (const p of phones) {
    if (n.user ? p.user_id === n.user : p.name === j.by) continue;   // not to the one who added it
    for (const { kind, title, body } of newsText(n, j.by, p.lang)) {
      const tag = `${jobKey(j)}-${kind}`, key = `${tag}-${p.endpoint}`;
      if (!(await q("insert into sent (key) values ($1) on conflict do nothing returning key", [key])).rows.length) continue;
      try { await notify(p, { title, body, url: kind === "shop" ? "/#shop" : "/#cal", tag }); } catch (e) { failed = e; await q("delete from sent where key = $1", [key]); }
    }
  }
  if (failed) { await putBack(q, n.ids); throw failed; }   // the queue tries again, and skips the phones that have it
}
/** Called by the queue at the due time. The queue may call twice, so `sent` decides, one phone at a time. */
export async function run(j: Job) {
  if (j.kind === "news") return news(j);   // half a minute old at most, and only about shared things
  if (!(await live())) return;
  if (j.kind === "tick") { await watches(true); if (await night()) await watches(true); await plan(); await q("delete from sent where at < now() - interval '14 days'"); await q("delete from news where at < now() - interval '14 days'"); return; }
  if (Date.now() - j.due > 2 * HOUR) return;
  const all = await readAll(q, "everyone"), phones = (await q("select endpoint, user_id, name, lang, keys from devices")).rows as Phone[], names = phones.map((p) => p.name);
  const event = j.kind === "event" ? all.events.find((e) => e.id === j.id) : undefined, todo = j.kind === "todo" ? all.todos.find((x) => x.id === j.id) : undefined, thing = event ?? todo;
  if ((j.kind === "event" && !stillDue(j, event)) || (j.kind === "todo" && !todoDue(j, todo))) return;
  let failed: unknown;
  for (const p of phones) {
    const me = { id: p.user_id ?? "", name: p.name }, own = { ...all, todos: all.todos.filter((x) => canSee(x.owner, me)) };   // private to-dos go to nobody else's phone
    if ((todo && !canSee(todo.owner, me)) || (thing && !todo?.mine && !isFor(thing.who, p.name, names))) continue;
    const text = thing ? eventText(thing, j, p.lang) : j.kind === "week" ? weekText(own, j.day, p.name, names, p.lang) : morningText(own, j.day, p.name, names, p.lang);
    if (!text) continue;
    const key = `${jobKey(j)}-${p.endpoint}`;
    if (!(await q("insert into sent (key) values ($1) on conflict do nothing returning key", [key])).rows.length) continue;
    try { await notify(p, { ...text, url: event ? "/#cal" : "/", tag: jobKey(j) }); } catch (e) { failed = e; await q("delete from sent where key = $1", [key]); }
  }
  if (failed) throw failed;   // the queue tries again
}
