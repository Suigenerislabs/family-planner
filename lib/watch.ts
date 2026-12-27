// Puts planned runs on a watch, and reads back what was run.
// `steps` is our own neutral shape. Only the bottom half knows about intervals.icu, which passes workouts on to Garmin.
// If Garmin grants direct access to its Training API, replace the bottom half and keep the rest.
import { createHash } from "node:crypto";
import { plus } from "./days.ts";
import { today } from "./clock.ts";
import type { Query } from "./store.ts";
import type { Session } from "./types.ts";

const RUNS = ["easy", "steady", "long"], AHEAD = 10;
export type Step = { name: string; km: number; zone: "1-2" | "3"; part: "warmup" | "active" | "cooldown" };
const r1 = (n: number) => Math.round(n * 10) / 10;

export function steps(s: Pick<Session, "kind" | "km">): Step[] {
  if (s.kind === "steady" && s.km >= 2) {
    const easy = r1(Math.min(2, Math.max(0.5, s.km / 4)));
    return [{ name: "Easy", km: easy, zone: "1-2", part: "warmup" }, { name: "Comfortably hard", km: r1(s.km - easy * 2), zone: "3", part: "active" }, { name: "Easy", km: easy, zone: "1-2", part: "cooldown" }];
  }
  return [{ name: s.kind === "long" ? "Long and slow" : "Easy", km: r1(s.km), zone: "1-2", part: "active" }];
}
const NAME: Record<string, string> = { easy: "Easy run", steady: "Steady run", long: "Long run" };

/** "Ann=key1,Ben=key2" */
export const watchKeys = (setting = process.env.WATCH_KEYS ?? "") => new Map(setting.split(",").map((p) => p.split("=").map((s) => s.trim())).filter((p) => p.length === 2 && p[0] && p[1]).map(([n, k]) => [n.toLowerCase(), k] as const));

/* ---------- intervals.icu ---------- */
const API = "https://intervals.icu/api/v1/athlete/0";
export const asText = (s: Pick<Session, "kind" | "km">) => steps(s).map((x) => `- ${x.name} ${x.km}km ${x.zone === "3" ? "Z3" : "Z1-Z2"} HR intensity=${x.part}`).join("\n");
export const asEvent = (s: Session) => ({ category: "WORKOUT", type: "Run", external_id: `family-${s.id}`, start_date_local: `${s.day}T${s.time ?? "06:00"}:00`, name: `${NAME[s.kind]} ${String(s.km)} km`, description: asText(s) });
const hash = (s: Session) => createHash("sha256").update(JSON.stringify(asEvent(s))).digest("hex").slice(0, 24);

async function call(key: string, path: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetch(API + path, { ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000), headers: { "Content-Type": "application/json", Authorization: `Basic ${Buffer.from(`API_KEY:${key}`).toString("base64")}` } });
  } catch { throw new Error("away"); }
  if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? "key" : "away");
  return res.json().catch(() => null);
}

/** Brings one person's watch in line with the plan: the next days' runs, changed ones again, dropped ones gone. */
async function push(q: Query, who: string, key: string, sessions: Session[]): Promise<boolean> {
  const from = today(), to = plus(from, AHEAD);
  const want = new Map(sessions.filter((s) => s.who.toLowerCase() === who && !s.on && RUNS.includes(s.kind) && s.km > 0 && s.day >= from && s.day <= to).map((s) => [s.id, s]));
  const have = new Map((await q("select session, hash, to_char(day, 'YYYY-MM-DD') as day from watch_sent where who = $1", [who])).rows.map((r) => [r.session as string, r as { hash: string; day: string }]));
  const send = [...want.values()].filter((s) => have.get(s.id)?.hash !== hash(s)), ran = new Set(sessions.filter((s) => s.on).map((s) => s.id));
  const drop = [...have].filter(([id, h]) => !want.has(id) && h.day >= from && !ran.has(id)).map(([id]) => id);
  if (drop.length) await call(key, "/events/bulk-delete", { method: "PUT", body: JSON.stringify(drop.map((id) => ({ external_id: `family-${id}` }))) });
  if (drop.length) await q("delete from watch_sent where session = any($1::uuid[])", [drop]);
  if (send.length) await call(key, "/events/bulk?upsert=true", { method: "POST", body: JSON.stringify(send.map(asEvent)) });
  for (const s of send) await q("insert into watch_sent (session, who, day, hash) values ($1, $2, $3, $4) on conflict (session) do update set who = $2, day = $3, hash = $4", [s.id, who, s.day, hash(s)]);
  await q("delete from watch_sent where day < $1", [plus(from, -30)]);
  return send.length + drop.length > 0;
}
/** Ticks off runs the watch has recorded. Several runs in a day count together. */
async function pull(q: Query, who: string, key: string, sessions: Session[]): Promise<boolean> {
  const to = today(), from = plus(to, -7), got = await call(key, `/activities?oldest=${from}&newest=${to}T23:59:59`);
  if (!Array.isArray(got)) return false;
  const km = new Map<string, number>();
  for (const a of got) if (/run/i.test(String(a?.type)) && typeof a.distance === "number" && typeof a.start_date_local === "string") km.set(a.start_date_local.slice(0, 10), (km.get(a.start_date_local.slice(0, 10)) ?? 0) + a.distance / 1000);
  let changed = false;
  const used = new Set<string>();
  for (const [day, total] of km) {
    const n = r1(total), theirs = sessions.filter((s) => s.who.toLowerCase() === who && [...RUNS, "race"].includes(s.kind));
    // Without a run planned that day, it counts as a missed one from the day before, or one done a day early.
    const s = theirs.find((s) => s.day === day) ?? [plus(day, -1), plus(day, 1)].map((d) => theirs.find((s) => s.day === d && !s.on && !used.has(s.id) && s.kind !== "race" && n >= s.km * 0.6)).find(Boolean);
    if (!s || n < Math.min(1, s.km / 2) || n > 400 || s.ran === n) continue;
    used.add(s.id);
    await q("update sessions set ran = $2, done_on = coalesce(done_on, $3::date), day = $3::date where id = $1", [s.id, n, day]); changed = true;
  }
  return changed;
}

/** Runs for everyone with a key. Says whether anything on the family's screens changed. */
export async function syncWatches(q: Query, read: () => Promise<Session[]>): Promise<boolean> {
  let changed = false;
  for (const [who, key] of watchKeys()) {
    let error = "";
    try { const ran = await pull(q, who, key, await read()); changed = (await push(q, who, key, await read())) || ran || changed; }
    catch (e) { error = (e as Error).message === "key" ? "key" : "away"; }
    const old = (await q("select error from watch_state where who = $1", [who])).rows[0]?.error ?? "";
    await q("insert into watch_state (who, checked_at, error) values ($1, now(), $2) on conflict (who) do update set checked_at = now(), error = $2", [who, error]);
    changed ||= old !== error;
  }
  return changed;
}
