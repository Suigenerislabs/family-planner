import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { onDay } from "../lib/days.ts";
import { isFamily } from "../lib/family.ts";
import { guessCat, parseLines } from "../lib/groceries.ts";
import { quick } from "../lib/quick.ts";
import { moment, today } from "../lib/clock.ts";
import { dueBetween, eventText, isFor, morningText, oneOf, stillDue, todoDue, weekText } from "../lib/remind.ts";
import { nextBuy, tidy } from "../lib/auto.ts";
import { bits, kept, pastDays, streak, yearOf } from "../lib/habits.ts";
import { guessKind, jarState } from "../lib/jars.ts";
import { addUp, after, fill, handOver, ingredients, portion, putOn, slotOf, takeAway, takeOff, toBuy, again, eatenAgain, portions } from "../lib/meals.ts";
import { fit } from "../lib/energy.ts";
import { newsText, putBack, takeNews, watchFor } from "../lib/news.ts";
import { fromPage, fromText, numbered, pageText, stepList } from "../lib/recipe.ts";
import { readRecipe } from "../lib/read.ts";
import { STARTERS } from "../lib/starters.ts";
import { seen, toAdd, toChange } from "../lib/claude.ts";
import { nextTime, plus, todosOn } from "../lib/days.ts";
import { asText, syncWatches, watchKeys } from "../lib/watch.ts";
import { applyOps, canSee, helperMay, opsSchema, readAll, readList, type Query } from "../lib/store.ts";
import { buildPlan } from "../lib/plan.ts";
import { applyOp, EMPTY, type Data, type Event, type Op, type Todo } from "../lib/types.ts";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
async function fresh(): Promise<Query> {
  const pg = new PGlite(), dir = new URL("../db/", import.meta.url);
  for (const f of (await readdir(dir)).sort()) await pg.exec(await readFile(new URL(f, dir), "utf8"));
  return (s, p) => pg.query(s, p as any[]);
}
const ANN = { id: "", name: "Ann" };
const D = new Date().toISOString().slice(0, 10);
const OPS: Op[] = [
  { t: "item", id: id(1), name: "Milk", cat: "dairy", qty: "2" }, { t: "item", id: id(2), name: "Eggs" }, { t: "item", id: id(1), done: true }, { t: "item", id: id(2), qty: "12" }, { t: "item", id: id(3), done: true },
  { t: "event", id: id(4), name: "Dentist", day: D, time: "16:00", mins: 45, who: "A" }, { t: "event", id: id(4), time: null, note: "bring card" }, { t: "event", id: id(5), name: "Swim", day: D, rep: "week", skip: ["2027-01-05"] }, { t: "event", id: id(6), name: "No day" }, { t: "event", id: id(5), until: "2030-01-01" }, { t: "event", id: id(5), until: null },
  { t: "todo", id: id(7), name: "Pay", day: D }, { t: "todo", id: id(7), day: null, on: D }, { t: "todo", id: id(8), name: "Call", on: D }, { t: "todo", id: id(8), on: null }, { t: "todo", id: id(9), name: "Gone" }, { t: "todo", id: id(9), gone: true }, { t: "todo", id: id(21), name: "Bins", day: D, time: "07:00", rep: "week", remind: 0, who: "A" }, { t: "todo", id: id(21), remind: 10 },
  { t: "goal", id: id(10), name: "Race", day: "2027-05-23", km: 42.2, who: "A" }, { t: "session", id: id(11), goal: id(10), kind: "long", day: D, km: 12.5 }, { t: "session", id: id(11), on: D, felt: 4, said: "hot" }, { t: "session", id: id(12), kind: "strength", day: D, mins: 30 }, { t: "session", id: id(12), felt: 3 }, { t: "session", id: id(12), felt: null }, { t: "session", id: id(13), day: D },
  { t: "habit", id: id(14), name: "Water", day: D, who: "A" }, { t: "habit", id: id(14), name: "2 litres" }, { t: "habit", id: id(30), name: "Read", day: D, mine: true }, { t: "mark", id: id(31), habit: id(30), day: D }, { t: "todo", id: id(32), name: "Gift", mine: true, prio: 1 }, { t: "todo", id: id(33), name: "Was mine", mine: true }, { t: "todo", id: id(33), mine: false }, { t: "mark", id: id(15), habit: id(14), day: D }, { t: "mark", id: id(16), habit: id(14), day: D }, { t: "mark", id: id(16), gone: true }, { t: "mark", id: id(17), day: D },
  { t: "jar", id: id(18), name: "Trip", goal: 40000 }, { t: "jar", id: id(18), due: "2027-08-01", kind: "trip" }, { t: "recipe", id: id(22), name: "Tacos", lines: "500 g mince\n2 tomatoes", steps: "Fry.\nServe.", serves: 4 }, { t: "meal", id: id(23), name: "Tacos", day: D, recipe: id(22) }, { t: "meal", id: id(23), shopped: true, list: [{ item: id(1), qty: "500 g", made: true }] }, { t: "recipe", id: id(22), list: [{ item: id(2), qty: "", made: false }] }, { t: "recipe", id: id(22), list: [] }, { t: "meal", id: id(24), name: "No day" }, { t: "meal", id: id(34), name: "Tacos", day: D, slot: "lunch", recipe: id(22), leftover: true }, { t: "put", id: id(19), jar: id(18), amount: 500, day: D }, { t: "put", id: id(20), jar: id(18), amount: -200, day: D },
];
test("the phone predicts the server, and sending twice changes nothing", async () => {
  assert.equal(opsSchema.safeParse({ ops: OPS }).success, true);
  const q = await fresh(), pick = ({ items, events, todos, goals, sessions, habits, marks, jars, puts, recipes, meals }: Data) => Object.fromEntries(Object.entries({ items, events, todos, goals, sessions, habits, marks, jars, puts, recipes, meals }).map(([k, v]) => [k, [...(v as { id: string }[])].sort((a, b) => a.id.localeCompare(b.id))]));
  await applyOps(q, OPS, "A"); const one = pick(await readAll(q, { id: "", name: "A" }));
  await applyOps(q, OPS, "A"); assert.deepEqual(pick(await readAll(q, { id: "", name: "A" })), one);
  assert.deepEqual(pick(OPS.reduce<Data>((d, o) => applyOp(d, o, "A"), EMPTY)), one);
  assert.equal((one.events as unknown[]).length, 2);
});
test("undo brings a deleted thing back whole", async () => {
  const q = await fresh(); await applyOps(q, OPS, "A");
  const e = (await readAll(q, ANN)).events.find((x) => x.name === "Swim")!, { by, ...rest } = e;
  await applyOps(q, [{ t: "event", id: e.id, gone: true }], "B"); assert.equal((await readAll(q, ANN)).events.length, 1);
  await applyOps(q, [{ t: "event", ...rest, gone: false }], "B"); assert.deepEqual((await readAll(q, ANN)).events.find((x) => x.id === e.id), e);
});
test("an event can have a place", async () => {
  const now = new Date(2026, 11, 27, 21, 0), at = (s: string) => { const r = quick(s, ["Ann"], now); return [r.kind, r.name, r.place, r.time].join("|"); };
  for (const [a, b] of [["vaccines today 10am at Dischem Northridge", "event|Vaccines|Dischem Northridge|10:00"], ["vaccines at Dischem Northridge tue 10:00", "event|Vaccines|Dischem Northridge|10:00"], ["braai saturday @ the club", "event|Braai|The club|"], ["inentings môre 10:00 by Dischem", "event|Inentings|Dischem|10:00"], ["dinner 7pm at 12 Main Road", "event|Dinner|12 Main Road|19:00"], ["piano by ear fri 3pm", "event|Piano by ear||15:00"], ["braai Saturday at 6", "event|Braai||18:00"], ["call bank at home tue 4pm", "todo|Call bank at home||16:00"]]) assert.equal(at(a), b, a);
  const q = await fresh(); await applyOps(q, [{ t: "event", id: id(1), name: "Vaccines", day: D, time: "10:00", place: "Dischem" }], "Ann"); const d = await readAll(q, ANN);
  assert.equal(d.events[0].place, "Dischem"); assert.equal(morningText(d, D, "Ann", ["Ann"], "en")!.body, "10:00 Vaccines (Dischem)"); assert.match(eventText(d.events[0], { day: D }, "en", moment(D, "09:00")).body, /Dischem/);
  assert.equal(newsText({ items: [], days: [{ name: "Vaccines", day: "2027-01-05", time: "10:00", place: "Dischem" }] }, "Ann", "en")[0].body, "Tue 5 Jan 10:00: Vaccines (Dischem)");
});
test("bad changes are refused", () => {
  for (const o of [{}, { t: "item", id: "1" }, { t: "x", id: id(1) }, { t: "event", id: id(1), day: "2027-02-30" }, { t: "event", id: id(1), time: "25:00" }, { t: "event", id: id(1), rep: "hour" }, { t: "todo", id: id(1), added_by: "z" }, { t: "item", id: id(1), name: "x".repeat(121) }, { t: "put", id: id(1), jar: id(2), amount: 0, day: D }, { t: "put", id: id(1), jar: id(2), amount: 1.5, day: D }]) assert.equal(opsSchema.safeParse({ ops: [o] }).success, false, JSON.stringify(o));
});
test("repeats land on the right days", () => {
  const e = (o: Partial<Event>): Event[] => [{ id: "1", name: "x", day: "2027-01-31", time: null, mins: 60, who: "", rep: "", until: null, skip: [], note: "", place: "", remind: null, by: "", ...o }];
  const on = (ev: Event[], d: string) => onDay(ev, d).length === 1;
  assert.ok(on(e({ rep: "month" }), "2027-02-28") && on(e({ rep: "month" }), "2027-03-31") && !on(e({ rep: "month" }), "2027-03-30"));
  assert.ok(on(e({ rep: "week" }), "2027-02-07") && !on(e({ rep: "week" }), "2027-02-08") && !on(e({ rep: "week" }), "2027-01-24"));
  assert.ok(on(e({ day: "2028-02-29", rep: "year" }), "2029-02-28") && !on(e({ rep: "year" }), "2028-02-29"));
  assert.ok(!on(e({ rep: "day", until: "2027-02-02" }), "2027-02-03") && !on(e({ rep: "day", skip: ["2027-02-01"] }), "2027-02-01"));
});
test("understands what is typed", () => {
  const now = new Date(2026, 11, 27, 21, 0), q = (s: string) => { const r = quick(s, ["Ann", "Bo"], now); return [r.kind, r.name, r.day, r.time, r.mins, r.rep, r.who].join("|"); };
  const T: [string, string][] = [
    ["dentist tue 4pm", "event|Dentist|2026-12-29|16:00|60||"], ["tandarts Dinsdag 16:00", "event|Tandarts|2026-12-29|16:00|60||"], ["nap 1-3 every day for Bo", "event|Nap|2026-12-27|13:00|120|day|Bo"],
    ["Bo swimming every thursday 9:30-10:15", "event|Bo swimming|2026-12-31|09:30|45|week|Bo"], ["Ouma verjaarsdag 14 Maart", "event|Ouma verjaarsdag|2027-03-14||60|year|"], ["braai Saturday at 6", "event|Braai|2027-01-02|18:00|60||"],
    ["meeting next tuesday 10h00", "event|Meeting|2026-12-29|10:00|60||"], ["dinner 7pm", "event|Dinner|2026-12-28|19:00|60||"], ["dinner 10pm", "event|Dinner|2026-12-27|22:00|60||"], ["lunch 11-1pm tomorrow", "event|Lunch|2026-12-28|11:00|120||"],
    ["call the bank tomorrow", "todo|Call the bank|2026-12-28||60||"], ["renew passport", "todo|Renew passport|||60||"], ["koop melk, 2 brood", "item|Melk, 2 brood|||60||"], ["milk", "item|Milk|||60||"], ["buy sun cream", "item|Sun cream|||60||"],
    ["leave 5/1", "event|Leave|2027-01-05||60||"], ["vlug môre 06:15", "event|Vlug|2026-12-28|06:15|60||"], ["wash the car", "todo|Wash the car|||60||"], ["fix 2 lights", "todo|Fix 2 lights|||60||"], ["31 feb thing", "todo|31 feb thing|||60||"], ["remind me to pay school fees friday 8am", "todo|Pay school fees|2027-01-01|08:00|60||"], ["take out the bins thu 7am every week", "todo|Take out the bins|2026-12-31|07:00|60|week|"], ["call mom 5pm", "todo|Call mom|2026-12-28|17:00|60||"], ["water the plants every monday", "todo|Water the plants|2026-12-28||60|week|"], ["herinner my om melk te koop môre 10:00", "todo|Melk te koop|2026-12-28|10:00|60||"], ["check in 14-15:00 tomorrow", "event|Check in|2026-12-28|14:00|60||"], ["one more thing", "todo|One more thing|||60||"],
  ];
  for (const [s, want] of T) assert.equal(q(s), want, s);
});
test("only the family gets in", () => {
  assert.ok(isFamily("A@x.com", " a@x.com, b@x.com"));
  for (const [e, s] of [["c@x.com", "a@x.com"], ["a@x.com", undefined], ["", ","], ["a@x.co", "a@x.com"]] as const) assert.equal(isFamily(e, s), false);
});
test("reads amounts and guesses the aisle in both languages", () => {
  assert.deepEqual(parseLines("2 milk, brood\n1,5 kg mince, eggs x12, 7up"), [{ name: "Milk", qty: "2" }, { name: "Brood", qty: "" }, { name: "Mince", qty: "1,5 kg" }, { name: "Eggs", qty: "12" }, { name: "7up", qty: "" }]);
  for (const [n, c] of [["Melk", "dairy"], ["Baby wipes", "baby"], ["Frozen fish", "frozen"], ["Doeke", "baby"], ["Olive oil", "pantry"], ["Uie", "fruit"], ["Toilet paper", "home"]]) assert.equal(guessCat(n), c, n);
});

test("plans build up gently, ease off, and end on race day", () => {
  const base = { from: "2026-12-28", race: "2027-05-23", km: 42.2, runs: [2, 4, 6], long: 0, strength: [1, 5] };
  for (const o of [{}, { longest: 5, weekly: 10 }, { longest: 16, weekly: 35 }, { longest: 0, weekly: 0 }, { runs: [3], longest: 8, weekly: 12 }, { from: "2026-12-30" }, { km: 21.1, race: "2027-03-14" }, { km: 10, race: "2027-02-14", longest: 3, weekly: 6 }, { runs: [1, 2, 3, 4, 5], longest: 10, weekly: 30 }, { long: 6, runs: [2, 4] }, { longest: 30, weekly: 32 }, { longest: 30, weekly: 32, runs: [2, 4] }]) {
    const p = { ...base, longest: 8, weekly: 15, ...o }, r = buildPlan(p), s = r.sessions, name = JSON.stringify(o);
    assert.deepEqual([s.at(-1)!.kind, s.at(-1)!.day], ["race", p.race], name);
    assert.ok(s.every((x) => x.day >= p.from && x.day <= p.race && x.km >= 0 && (x.km > 0 || x.mins > 0)), name);
    const longs = s.filter((x) => x.kind === "long").map((x) => x.km); let best = longs[0];
    for (const l of longs) { assert.ok(l <= best + 2.5, `${name} long ${best} to ${l}`); best = Math.max(best, l); }
    const wk = new Map<number, number>(); s.filter((x) => x.kind !== "race").forEach((x) => { const w = Math.floor((Date.parse(x.day) - Date.parse("2026-12-28")) / 6048e5); wk.set(w, (wk.get(w) ?? 0) + x.km); });
    let top = Math.max(...[...wk.values()].slice(0, 2)); for (const v of wk.values()) { assert.ok(v <= Math.max(top * 1.16, top + 4), `${name} week ${top} to ${v}`); top = Math.max(top, v); }
    assert.ok(longs.at(-1)! < best * 0.7, `${name} eases off`);
    assert.ok(!s.some((x) => x.kind !== "race" && x.day === new Date(Date.parse(p.race) - 864e5).toISOString().slice(0, 10)), `${name} rest before the race`);
  }
  // One 30 km outing on 32 km a week must not become a 30 km run every week.
  const big = buildPlan({ ...base, longest: 30, weekly: 32 }), l30 = big.sessions.filter((x) => x.kind === "long").map((x) => x.km);
  assert.ok(l30[0] <= 18 && l30.filter((x) => x >= 28).length <= 4 && big.peakWeek <= 60 && big.enough, `${l30} ${big.peakWeek}`);
  const m = buildPlan({ ...base, longest: 8, weekly: 15 }); assert.ok(m.enough && m.peakLong >= 26 && m.peakLong <= 30, `${m.peakLong}`);
  assert.equal(buildPlan({ ...base, longest: 5, weekly: 10, race: "2027-02-14" }).enough, false);
});

const EV: Event = { id: "e", name: "Dentist", day: "2027-01-05", time: "09:00", mins: 60, who: "", rep: "", until: null, skip: [], note: "bring card", place: "", remind: 30, by: "" };
test("reminders are due at the right moment, and only while the event stands", () => {
  const from = moment("2027-01-05", "00:30"), to = from + 36 * 3_600_000, [j] = dueBetween([EV], from, to);
  assert.equal(new Date(j.due).toISOString(), "2027-01-05T06:30:00.000Z");
  assert.equal(today(new Date("2027-01-04T22:30:00Z")), "2027-01-05");
  if (j.kind !== "event") throw 0;
  assert.ok(stillDue(j, EV) && !stillDue(j, { ...EV, time: "10:00" }) && !stillDue(j, { ...EV, day: "2027-01-06" }) && !stillDue(j, undefined) && !stillDue(j, { ...EV, remind: null }));
  assert.equal(dueBetween([{ ...EV, remind: null }, { ...EV, time: null }], from, to).length, 0);
  assert.equal(dueBetween([{ ...EV, day: "2027-01-08", remind: 4320 }], from, to).length, 1);
  assert.equal(dueBetween([{ ...EV, rep: "day" }], from, to).length, 2);
  assert.deepEqual(eventText(EV, j, "en", j.due), { title: "Dentist", body: "In 30 minutes. bring card" });
  assert.ok(isFor("", "Ann", ["Ann", "Ben"]) && isFor("lee", "Ann", ["Ann", "Ben"]) && isFor("ann", "Ann", ["Ann", "Ben"]) && !isFor("Ben", "Ann", ["Ann", "Ben"]));
  const day = { events: [EV, { ...EV, name: "Nap", rep: "day" as const }], todos: [], sessions: [] };
  assert.deepEqual(morningText(day, "2027-01-05", "Ann", ["Ann"], "af"), { title: "Vandag", body: "09:00 Dentist" });
  assert.equal(morningText(day, "2027-01-06", "Ann", ["Ann"], "en"), null);
  const L = (name: string, o: object = {}) => ({ id: name, name, day: null, time: null, who: "", rep: "" as const, remind: null, on: null, mine: false, prio: 0, by: "", ...o }), list = [L("Gate", { prio: 1 }), L("Gutters"), L("Paint"), L("Lamp")], says = (todos: Todo[], d = "2027-01-06") => morningText({ events: [], sessions: [], todos }, d, "Ann", ["Ann", "Ben"], "en")?.body;
  assert.match(says(list)!, /^4 things on the family list\. One for today: \w+$/); assert.equal(says([L("Gift", { mine: true })]), "Still on your own list: Gift"); assert.equal(says([L("Shed", { who: "Ben" })]), undefined);
  const week = Array.from({ length: 6 }, (_, i) => oneOf(list, `2027-01-0${i + 1}`)!.name); assert.deepEqual([week.filter((x) => x === "Gate").length, new Set(week).size], [3, 4]); assert.equal(oneOf([], D), undefined);
});
test("the watch follows the plan and ticks off runs", async () => {
  const q = await fresh(), T = today(), calls: { path: string; method: string; body: any; auth: string }[] = [], real = globalThis.fetch; let runs: object[] = [], status = 200;
  process.env.WATCH_KEYS = "Ann=secret, Ben="; assert.equal(watchKeys().size, 1);
  globalThis.fetch = (async (u: string, i: RequestInit = {}) => { const x = new URL(u); assert.equal(x.hostname, "intervals.icu"); calls.push({ path: x.pathname.split("/0")[1], method: i.method ?? "GET", body: i.body && JSON.parse(String(i.body)), auth: new Headers(i.headers).get("authorization")! }); return Response.json(x.pathname.endsWith("activities") ? runs : {}, { status }); }) as typeof fetch;
  const sync = () => { calls.length = 0; return syncWatches(q, async () => (await readAll(q, ANN)).sessions); }, S = (o: object) => ({ t: "session", who: "Ann", kind: "easy", day: T, km: 5, ...o }) as Op;
  try {
    await applyOps(q, [S({ id: id(1) }), S({ id: id(2), kind: "steady", km: 8 }), S({ id: id(3), who: "Ben" }), S({ id: id(4), kind: "strength", km: 0, mins: 30 }), S({ id: id(5), day: "2099-01-01" })], "A");
    assert.equal(await sync(), true);
    assert.deepEqual(calls.at(-1)!.body.map((e: any) => e.external_id).sort(), [`family-${id(1)}`, `family-${id(2)}`]);
    assert.equal(Buffer.from(calls[0].auth.slice(6), "base64").toString(), "API_KEY:secret");
    assert.equal(asText({ kind: "steady", km: 8 }), "- Easy 2km Z1-Z2 HR intensity=warmup\n- Comfortably hard 4km Z3 HR intensity=active\n- Easy 2km Z1-Z2 HR intensity=cooldown");
    assert.equal(await sync(), false); assert.equal(calls.filter((c) => c.method !== "GET").length, 0);
    await applyOps(q, [{ t: "session", id: id(1), km: 6 }, { t: "session", id: id(2), gone: true }], "A"); await sync();
    assert.deepEqual(calls.filter((c) => c.method !== "GET").map((c) => [c.path, c.body.length]), [["/events/bulk-delete", 1], ["/events/bulk", 1]]);
    runs = [{ type: "Run", distance: 4210, start_date_local: `${T}T06:00:00` }, { type: "Run", distance: 2000, start_date_local: `${T}T17:00:00` }, { type: "Ride", distance: 40000, start_date_local: `${T}T10:00:00` }];
    assert.equal(await sync(), true); const s = (await readAll(q, ANN)).sessions.find((x) => x.id === id(1))!; assert.deepEqual([s.on, s.ran], [T, 6.2]);
    assert.equal(calls.filter((c) => c.method !== "GET").length, 0, "a finished run stays on the calendar"); assert.equal(await sync(), false);
    status = 401; assert.equal(await sync(), true); assert.deepEqual((await readAll(q, ANN)).watch, [{ who: "ann", error: "key" }]);
  } finally { globalThis.fetch = real; }
});

test("a run on the wrong day still counts, once", async () => {
  const q = await fresh(), T = today(), Y = plus(T, -1), real = globalThis.fetch;
  process.env.WATCH_KEYS = "Ann=k";
  globalThis.fetch = (async (u: string) => Response.json(String(u).includes("/activities") ? [{ type: "Run", distance: 14800, start_date_local: `${T}T06:00:00` }] : {})) as typeof fetch;
  try {
    await applyOps(q, [{ t: "session", id: id(1), who: "Ann", kind: "long", day: Y, km: 15 }], "A");
    await syncWatches(q, async () => (await readAll(q, ANN)).sessions); await syncWatches(q, async () => (await readAll(q, ANN)).sessions);
    const [s] = (await readAll(q, ANN)).sessions; assert.deepEqual([s.day, s.on, s.ran], [T, T, 14.8]);
  } finally { globalThis.fetch = real; }
});
test("the usual shopping comes back by itself, and stays off when taken off", async () => {
  assert.equal(nextBuy(["2027-01-01", "2027-01-08", "2027-01-15", "2027-01-23"]), "2027-01-30");
  assert.equal(nextBuy(["2027-01-01", "2027-01-08", "2027-01-15"]), null); assert.equal(nextBuy(["2027-01-01", "2027-01-05", "2027-02-20", "2027-02-23", "2027-04-30"]), null);
  const q = await fresh(), T = today(), bought = (name: string, days: number[]) => Promise.all(days.map((d) => q("insert into items (id, name, qty, cat, created_at, done_at, gone_at) values (gen_random_uuid(), $1, '2', 'dairy', now() - make_interval(days => $2::int, hours => 5), now() - make_interval(days => $2::int), now() - make_interval(days => $2::int))", [name, d])));
  await bought("Milk", [28, 21, 14, 7]); await bought("Eggs", [30, 20, 10, 2]); await bought("Cake", [90, 60, 5]);
  await q("insert into items (id, name, done_at) values (gen_random_uuid(), 'Bread', now() - interval '1 day'), (gen_random_uuid(), 'Tea', now() - interval '1 hour')");
  assert.equal(await tidy(q, T, []), true);
  let l = (await readAll(q, ANN)).items; assert.deepEqual(l.map((i) => [i.name, i.qty, i.by]), [["Tea", "", ""], ["Milk", "2", "auto"]].sort((a, b) => l.findIndex((x) => x.name === a[0]) - l.findIndex((x) => x.name === b[0])));
  assert.equal(await tidy(q, T, []), false);
  await applyOps(q, [{ t: "item", id: l.find((i) => i.name === "Milk")!.id, gone: true }], "A"); assert.equal(await tidy(q, T, []), false);
});
test("only a missed long run moves, only one day, and only when that is known to be safe", async () => {
  const T = today(), Y = plus(T, -1), M = plus(T, 1), S = (n: number, o: object) => ({ t: "session", id: id(n), who: "Ann", kind: "long", day: Y, km: 14, ...o }) as Op;
  const after = async (ops: Op[], watched = ["ann"]) => { const q = await fresh(); await applyOps(q, ops, "A"); await tidy(q, T, watched); await tidy(q, plus(T, 1), watched); return (await readAll(q, ANN)).sessions.find((s) => s.id === id(1))!.day; };
  assert.equal(await after([S(1, {}), S(2, { kind: "strength", day: T, km: 0 }), S(3, { kind: "easy", day: M, km: 5 })]), T);
  for (const [ops, w] of [[[S(1, {})], []], [[S(1, { on: Y })]], [[S(1, { kind: "easy" })]], [[S(1, {}), S(2, { kind: "easy", day: T })]], [[S(1, {}), S(2, { kind: "steady", day: M })]], [[S(1, {}), S(2, { kind: "race", day: plus(T, 10) })]]] as [Op[], string[]?][]) assert.equal(await after(ops, w), Y);
});
test("Sunday evening sums up the week", () => {
  const s = (o: object) => ({ id: "1", goal: null, who: "Ann", time: null, kind: "easy", km: 5, mins: 0, note: "", on: null, felt: null, said: "", ran: null, by: "", ...o }) as Data["sessions"][number];
  const d = { events: [{ ...EV, day: "2027-01-11" }], todos: [{ id: "t", name: "x", day: null, time: null, rep: "" as const, remind: null, who: "", on: "2027-01-06", mine: false, prio: 0, by: "" }], sessions: [s({ day: "2027-01-05", on: "2027-01-05", ran: 5.2 }), s({ day: "2027-01-07" }), s({ day: "2027-01-17", kind: "long", km: 12 })] };
  assert.deepEqual(weekText(d, "2027-01-10", "Ann", ["Ann"], "en"), { title: "This week", body: "Ann: 5,2 of 10 km\n1 to-do done\nNext week:\nMon 09:00 Dentist\nSun Long run 12 km" });
  assert.equal(weekText({ events: [], todos: [], sessions: [] }, "2027-01-10", "Ann", ["Ann"], "af"), null);
});

test("Claude adds once, changes only what exists, and sees no more than it needs", async () => {
  const q = await fresh(), P = ["Ann", "Ben"], a = { shopping: [{ name: "2 milk" }, { name: "milk" }, { name: "rye bread", qty: "1" }], events: [{ name: "Dentist", day: "2027-01-05", time: "09:00", who: "ann" }], todos: [{ name: "Call bank" }], training: [{ kind: "easy" as const, day: "2027-01-05", km: 5.04, who: "Ben" }] };
  const one = toAdd(a, await readAll(q, ANN), P); assert.equal(one.ops.length, 5); assert.equal(opsSchema.safeParse({ ops: one.ops }).success, true);
  await applyOps(q, one.ops, "Ann"); const d = await readAll(q, ANN);
  assert.deepEqual([toAdd(a, d, P).ops.length, toAdd(a, d, P).there.length], [0, 5]);
  assert.deepEqual([d.events[0].who, d.events[0].remind, d.items.find((i) => i.name === "Milk")!.qty], ["Ann", 30, "2"]);
  assert.throws(() => toAdd({ todos: [{ name: "x", who: "Zed" }] }, d, P), /Ann, Ben/);
  const T = "2027-01-06", c = (o: object) => toChange({ changes: [o as any] }, d, P, T);
  assert.throws(() => c({ id: id(99), done: true }), /Nothing has/); assert.throws(() => c({ id: d.events[0].id, done: true }), /does not apply/); assert.throws(() => c({ id: d.events[0].id }), /Say what/);
  const ops = [...c({ id: d.sessions[0].id, done: true, felt: 2 }), ...c({ id: d.todos[0].id, done: true }), ...c({ id: d.events[0].id, day: "2027-01-07" }), ...c({ id: d.items[0].id, remove: true })];
  assert.equal(opsSchema.safeParse({ ops }).success, true); await applyOps(q, ops, "Ben"); const e = await readAll(q, ANN);
  assert.deepEqual([e.sessions[0].on, e.sessions[0].felt, e.events[0].day, e.items.length], ["2027-01-05", 2, "2027-01-07", 1]);
  const v = seen(e, "2027-01-05", 3, P, T); assert.deepEqual(v.calendar.map((x) => [x.day, x.events.length, x.training.length]), [["2027-01-05", 0, 1], ["2027-01-07", 1, 0]]); assert.ok(!JSON.stringify(v).includes('"by"'));
});

test("a row of days survives a miss only with a rest day saved", () => {
  const T = "2027-03-20", S = (...ago: number[]) => { const r = streak(new Set(ago.map((n) => plus(T, -n))), T); return [r.n, r.rest, r.rested.size]; }, to = (a: number, b: number) => Array.from({ length: a - b + 1 }, (_, i) => a - i);
  assert.deepEqual(S(), [0, 0, 0]); assert.deepEqual(S(0), [1, 0, 0]); assert.deepEqual(S(2, 1), [2, 0, 0]); assert.deepEqual(S(3, 2), [0, 0, 0]); assert.deepEqual(S(3, 2, 0), [1, 0, 0]);
  assert.deepEqual(S(...to(8, 2)), [7, 0, 1]); assert.deepEqual(S(...to(9, 3)), [0, 0, 1]); assert.deepEqual(S(...to(30, 1)), [30, 2, 0]); assert.deepEqual(S(...to(20, 5), 2, 1, 0), [19, 0, 2]);
});
test("older days come back whole from their short form", async () => {
  assert.equal(bits(["2027-01-01", "2027-01-03", "2028-01-01"], "2027-01-01", 4), "1010"); assert.deepEqual(pastDays({ from: "2027-01-01", of: { x: "0101" } }, "x"), ["2027-01-02", "2027-01-04"]);
  const q = await fresh(), days = Array.from({ length: 301 }, (_, i) => plus(D, -i)); await applyOps(q, [{ t: "habit", id: id(1), name: "Read", day: days.at(-1)! }], "A");
  for (let i = 0; i < days.length; i += 100) await applyOps(q, days.slice(i, i + 100).map((day, k): Op => ({ t: "mark", id: id(1000 + i + k), habit: id(1), day })), "A");
  await applyOps(q, [250, 100, 5].map((n, i): Op => ({ t: "session", id: id(50 + i), who: "Ann", kind: "easy", day: plus(D, -n), on: plus(D, -n), km: 5 })), "A");
  const d = await readAll(q, ANN); assert.ok(d.marks.length === 61); assert.deepEqual([...kept(id(1), d, d.past)].sort(), [...days].sort()); assert.equal(streak(kept(id(1), d, d.past), D).n, 301);
  const both = new Map([D.slice(0, 4), String(+D.slice(0, 4) - 1)].flatMap((y) => [...yearOf(y, "Ann", d, d.past)])); assert.equal(both.size, 301); for (const n of [250, 100, 5]) assert.equal(both.get(plus(D, -n)), 2);
});
test("Claude can add a habit and tick it, once a day", async () => {
  const q = await fresh(), P = ["Ann", "Ben"], T = today(), a = { habits: [{ name: "Water", who: "ann" }] };
  await applyOps(q, toAdd(a, await readAll(q, ANN), P).ops, "Ann"); let d = await readAll(q, ANN); assert.deepEqual(toAdd(a, d, P).there, ["Water"]);
  const h = d.habits[0].id, c = (o: object) => toChange({ changes: [{ id: h, ...o } as any] }, d, P, T);
  await applyOps(q, c({ done: true }), "Ann"); d = await readAll(q, ANN); assert.equal(c({ done: true }).length, 0); assert.equal(seen(d, T, 1, P, T).habits[0].doneToday, true);
  assert.throws(() => c({ done: true, day: plus(T, 1) }), /today or the past/); assert.throws(() => c({ km: 5 }), /A habit has/); await applyOps(q, c({ done: false }), "Ann"); assert.equal((await readAll(q, ANN)).marks.length, 0); assert.deepEqual(c({ remove: true }), [{ t: "habit", id: h, gone: true }]);
});

test("a to-do reminds once at its time, and a repeating one moves on", async () => {
  const x = { id: "t", name: "Bins", day: "2027-01-04", time: "07:00", who: "", rep: "week" as const, remind: 10, on: null, mine: false, prio: 0, by: "" }, from = moment("2027-01-04", "00:30"), [j] = dueBetween([], from, from + 36 * 3_600_000, [x]);
  if (j.kind !== "todo") throw 0;
  assert.equal(new Date(j.due).toISOString(), "2027-01-04T04:50:00.000Z"); assert.deepEqual(eventText(x, j, "en", j.due), { title: "Bins", body: "In 10 minutes" });
  assert.ok(todoDue(j, x) && !todoDue(j, { ...x, on: "2027-01-04" }) && !todoDue(j, { ...x, day: "2027-01-11" }) && !todoDue(j, { ...x, remind: null }) && !todoDue(j, undefined));
  assert.equal(dueBetween([], from, from + 36 * 3_600_000, [{ ...x, time: null }, { ...x, remind: null }, { ...x, on: "2027-01-04" }, { ...x, day: null }]).length, 0);
  for (const [day, now, rep, want] of [["2027-01-04", "2027-01-04", "week", "2027-01-11"], ["2027-01-04", "2027-01-20", "week", "2027-01-25"], ["2027-01-04", "2027-01-03", "week", "2027-01-11"], ["2027-01-31", "2027-02-01", "month", "2027-02-28"], ["2027-01-04", "2027-01-06", "day", "2027-01-07"]] as const) assert.equal(nextTime({ day, rep }, now), want);
  assert.deepEqual(["2027-01-04", "2027-01-05", "2027-01-11"].map((d) => todosOn([x], d).length), [1, 0, 1]);
  const q = await fresh(), T = today(), P = ["Ann"]; await applyOps(q, toAdd({ todos: [{ name: "Tablets", time: "08:00", repeat: "day" }] }, await readAll(q, ANN), P).ops, "Ann"); const d = await readAll(q, ANN), t = d.todos[0]; assert.deepEqual([t.day, t.time, t.rep, t.remind], [T, "08:00", "day", 0]);
  await applyOps(q, toChange({ changes: [{ id: t.id, done: true }] }, d, P, T), "Ann"); assert.deepEqual((await readAll(q, ANN)).todos.map((y) => [y.day, y.on]), [[plus(T, 1), null]]);
});

test("a week of meals becomes one list", () => {
  assert.deepEqual([addUp(["500 g", "1 kg"]), addUp(["2", "3"]), addUp(["", "1"]), addUp(["250 ml", "1,5 l"]), addUp(["2", "500 g"]), addUp(["a few", "a few"])], ["1,5 kg", "5", "1", "1,75 l", "2 + 500 g", "a few"]);
  assert.deepEqual(ingredients("500 g mince\n\n1 onion, chopped\nCheese"), [{ name: "Mince", qty: "500 g" }, { name: "Onion", qty: "1" }, { name: "Cheese", qty: "" }]);
  const R = (n: number, name: string, lines: string) => ({ id: id(n), name, lines, steps: "", serves: null, note: "", list: [], by: "" }), M = (n: number, r: number | null, day: string, name = "x") => ({ id: id(n), name, day, slot: "dinner" as const, recipe: r ? id(r) : null, who: "", shopped: false, leftover: false, list: [], by: "" });
  const rs = [R(1, "Tacos", "500 g mince\n2 tomatoes\nSalt"), R(2, "Pie", "500 g mince\nMilk"), R(3, "Soup", "")], items = [{ id: "m", name: "Milk", qty: "", cat: "dairy", by: "", done: false }];
  assert.deepEqual(toBuy([M(9, 1, "2027-01-04"), M(10, null, "2027-01-05", "pie")], rs, items).map((n) => [n.name, n.qty, n.have]), [["Mince", "1 kg", false], ["Tomatoes", "2", false], ["Salt", "", true], ["Milk", "", true]]);
  const eve = [M(9, 1, "2027-01-04", "Tacos")], next = after({ ...EMPTY, meals: eve }, again("2027-01-05", eve)), lunch = next.meals[1];
  assert.deepEqual([lunch.name, lunch.day, lunch.slot, lunch.recipe, lunch.leftover, toBuy([lunch], rs, []), again("2027-01-06", next.meals), again("", eve)], ["Tacos", "2027-01-05", "lunch", id(1), true, [], [], []]);
  assert.deepEqual([eatenAgain(eve[0], next.meals).length, eatenAgain(lunch, next.meals).length], [1, 0]);
  const days = ["2027-01-04", "2027-01-05", "2027-01-06"], got = fill(days, [M(9, 1, "2027-01-04"), M(8, 2, "2026-12-30")], rs); assert.deepEqual(got.map((g) => [g.day, g.recipe.name]), [["2027-01-05", "Soup"], ["2027-01-06", "Pie"]]); assert.deepEqual(fill(days, [], []), []);
  assert.deepEqual([slotOf("lunch: tuna wraps"), slotOf("Tacos"), slotOf("aandete vis")].map((x) => [x.slot, x.name]), [["lunch", "Tuna wraps"], ["dinner", "Tacos"], ["dinner", "Vis"]]);
  for (const l of ["en", "af"] as const) { assert.equal(STARTERS[l].length, 10); for (const [n, lines] of STARTERS[l]) for (const i of ingredients(lines)) assert.notEqual(guessCat(i.name), "other", `${l} ${n}: ${i.name}`); }
});
test("ingredients go on the list and come off again", async () => {
  const start: Op[] = [{ t: "item", id: id(1), name: "Milk", qty: "2", cat: "dairy" }, { t: "item", id: id(2), name: "Cheese", cat: "dairy" }, { t: "recipe", id: id(3), name: "Tacos", lines: "500 g mince\n1 onion\nCheese\nSalt" }, { t: "recipe", id: id(4), name: "Pie", lines: "1 kg mince\n1 litre milk\n2 onions" }, { t: "meal", id: id(5), name: "Tacos", day: D, recipe: id(3) }, { t: "meal", id: id(6), name: "Pie", day: D, recipe: id(4) }];
  const q = await fresh(); await applyOps(q, start, "A"); const d0 = await readAll(q, ANN), row = (d: Data, m: number, r: number) => ({ t: "meal" as const, id: id(m), name: "", lines: d.recipes.find((x) => x.id === id(r))!.lines });
  const see = (d: Data) => Object.fromEntries(d.items.filter((i) => !i.done).map((i) => [i.name, i.qty])), go = async (ops: Op[]) => { assert.equal(ops.length ? opsSchema.safeParse({ ops }).success : true, true); await applyOps(q, ops, "A"); return readAll(q, ANN); };
  const a = putOn([row(d0, 5, 3)], d0), d1 = await go(a.ops); assert.deepEqual([see(d1), a.count, d1.meals.find((m) => m.id === id(5))!.shopped], [{ Milk: "2", Cheese: "", Mince: "500 g", Onion: "1" }, 2, true]);
  assert.deepEqual(see(after(d0, a.ops)), see(d1)); assert.deepEqual(see(after(d1, a.undo)), see(d0));
  const b = putOn([row(d1, 6, 4)], d1, [], new Set(["Mince", "Milk", "Onions"])), d2 = await go(b.ops); assert.deepEqual(see(d2), { Milk: "2 + 1 l", Cheese: "", Mince: "1,5 kg", Onion: "1", Onions: "2" });
  const c = takeOff([{ t: "meal", id: id(5) }], d2), d3 = after(d2, c.ops); assert.deepEqual([see(d3), c.count], [{ Milk: "2 + 1 l", Cheese: "", Mince: "1 kg", Onions: "2" }, 2]); assert.deepEqual(see(after(d3, c.undo)), see(d2));   // the pie still needs its mince
  const e = await go(takeOff([{ t: "meal", id: id(5) }, { t: "meal", id: id(6) }], d2).ops); assert.deepEqual([see(e), e.meals.map((m) => [m.shopped, m.list])], [{ Milk: "2", Cheese: "" }, [[false, []], [false, []]]]);   // what was there before is as it was
  const f = after(e, putOn([row(e, 5, 3)], e).ops), mince = f.items.find((i) => i.name === "Mince")!, g = after(f, [{ t: "item", id: mince.id, done: true }]), h = after(g, takeOff([{ t: "meal", id: id(5) }], g).ops); assert.deepEqual([h.items.find((i) => i.id === mince.id)?.done, see(h)], [true, { Milk: "2", Cheese: "" }]);   // bought is bought
  const r = after(e, putOn([{ t: "recipe", id: id(3), name: "", lines: "500 g mince" }], e).ops), m = after(r, handOver(r.recipes[0], id(5), r.items)); assert.deepEqual([m.recipes[0].list, m.meals[0].list.length, m.meals[0].shopped], [[], 1, true]);
  await applyOps(q, putOn([row(e, 5, 3)], e).ops, "A"); const w = await readAll(q, ANN); assert.deepEqual(see(after(w, toChange({ changes: [{ id: id(5), remove: true }] }, w, [], D))), { Milk: "2", Cheese: "" });   // through Claude too
  assert.deepEqual([takeAway("1,5 kg", "500 g"), takeAway("3", "3"), takeAway("2 + 500 g", "500 g"), takeAway("2", "1 kg"), takeAway("", "1")], ["1 kg", "", "2", "2", ""]);
});
test("a recipe line becomes something to buy", () => {
  const buys = (l: string) => ingredients(l).map((i) => [i.name, i.qty])[0];
  for (const [line, name, qty] of [["1 ½ cups (200 g) onion, finely chopped", "Onion", "1,5 cups"], ["1/2 cup butter, melted", "Butter", "0,5 cup"], ["1 1/2 tablespoons sugar", "Sugar", "1,5 tbsp"], ["2-3 carrots, peeled and sliced", "Carrots", "3"], ["• 500 grams beef mince", "Beef mince", "500 g"], ["3 cloves garlic, crushed", "Garlic", "3 cloves"], ["a pinch of salt", "Salt", ""], ["400g tin chopped tomatoes", "Tin chopped tomatoes", "400 g"], ["2 uie, fyn gekap", "Uie", "2"], ["Salt and pepper to taste", "Salt and pepper", ""], ["250 ml room", "Room", "250 ml"], ["1 tin chopped tomatoes", "Chopped tomatoes", "1 tin"], ["a cup of cream", "Cream", "1 cup"], ["handful spinach", "Spinach", ""], ["2 cups of milk", "Milk", "2 cups"], ["420ml whole milk, separated", "Whole milk", "420 ml"], ["1 sny witbrood", "Witbrood", "1 sny"]]) assert.deepEqual(buys(line), [name, qty], line);
  assert.deepEqual(ingredients("For the sauce:\n1 egg").length, 1);
});
test("a recipe can be read from a page or from copied text", async () => {
  const ld = (o: unknown) => `<html><head><meta property="og:title" content="Best &amp; quick"/><script type="application/ld+json">${JSON.stringify(o)}</script></head></html>`;
  const one = fromPage(ld({ "@graph": [{ "@type": "WebPage" }, { "@type": ["Recipe", "NewsArticle"], name: "Mac &amp; cheese", recipeYield: ["4", "4 servings"], recipeIngredient: ["250 g macaroni", "2 cups  milk"], recipeInstructions: [{ "@type": "HowToSection", name: "Sauce", itemListElement: [{ "@type": "HowToStep", text: "<p>Melt.</p>" }] }, { "@type": "HowToStep", text: "Bake." }] }] }), "https://x.co/a");
  assert.deepEqual(one, { name: "Mac & cheese", lines: "250 g macaroni\n2 cups milk", steps: "Sauce:\nMelt.\nBake.", serves: 4, note: "https://x.co/a" });
  assert.deepEqual(fromPage(`<title>Pap</title><li itemprop="recipeIngredient">1 cup <b>meal</b></li>`, "u"), { name: "Pap", lines: "1 cup meal", steps: "", serves: null, note: "u" }); assert.equal(fromPage(ld("nothing"), "u").lines, "");
  const cap = fromText("Creamy chicken 🍗🔥\n\nSo good!\nIngredients:\n- 500 g chicken\n- 1 cup cream\nMethod\n1. Fry.\n2. Stir.\n#dinner #easy\nhttps://www.instagram.com/p/x/");
  assert.deepEqual(cap, { name: "Creamy chicken", lines: "500 g chicken\n1 cup cream", steps: "Fry.\nStir.", serves: null, note: "https://www.instagram.com/p/x/" });
  assert.deepEqual(fromText("Pannekoek\n2 eiers\n1 koppie meel\nMeng alles en bak."), { name: "Pannekoek", lines: "2 eiers\n1 koppie meel", steps: "Meng alles en bak.", serves: null, note: "" });
  assert.equal(fromText("https://x.co/a").lines, ""); assert.equal(fromText("Pap\nServes 4-6\nIngredients\n1 cup meal\nMethod\nStir").serves, 4);
  assert.match(pageText(`<meta property="og:description" content="Caption &amp; more"><script>var x="no"</script><nav>Menu</nav><h2>Ingredients</h2><li>1 egg</li><li>Salt</li>`), /^Caption & more[\s\S]*Ingredients\n1 egg\nSalt$/);
  const real = globalThis.fetch; let sent: any, answer: unknown = { name: "Bobotie", serves: 6, ingredients: ["1 kg  mince", "For the top:", "2 eggs"], steps: ["1. Fry.", "Step 2: Bake 45 minutes."] }, status = 200;
  globalThis.fetch = (async (_u: string, i: RequestInit) => { sent = { ...JSON.parse(String(i.body)), auth: new Headers(i.headers).get("authorization") }; return Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] }, { status }); }) as typeof fetch;
  try {
    assert.deepEqual(await readRecipe({ photos: ["data:image/jpeg;base64,AA"] }, "tok", "L"), { name: "Bobotie", lines: "1 kg mince\nFor the top:\n2 eggs", steps: "Fry.\nBake 45 minutes.", serves: 6, note: "L" }); assert.equal(sent.auth, "Bearer tok"); assert.equal(sent.messages[1].content[1].image_url.url, "data:image/jpeg;base64,AA");
    answer = { name: "", serves: 0, ingredients: [], steps: [] }; assert.deepEqual(await readRecipe({ text: "hello" }, "t"), { name: "", lines: "", steps: "", serves: null, note: "" });
    answer = { nonsense: 1 }; await assert.rejects(readRecipe({ text: "x" }, "t")); status = 429; await assert.rejects(readRecipe({ text: "x" }, "t"), /429/);
  } finally { globalThis.fetch = real; }
});
test("a method is always shown in steps", () => {
  const long = "Slice the chicken thighs into cubes and set aside. Air-fry at 180 °C for approx. 10 minutes, until cooked through. Then chop the mango, the cucumber and the red onion, and mix them with the lime juice.";
  assert.equal(stepList(long).length, 3); assert.equal(stepList("Fry. Serve.").length, 1);
  assert.equal(numbered("Fry.\nFor the top:\nBake 45 minutes."), "1. Fry.\n\nFor the top:\n\n2. Bake 45 minutes.");
  assert.deepEqual(stepList(numbered("Fry.\n2 eggs go in.\nFor the top:\nBake.")), ["Fry.", "2 eggs go in.", "For the top:", "Bake."]);
  assert.equal(portions("500 g chicken\nFor the salsa:\n0.5 red onion\n4 tsp honey\nSalt", 2), "1000 g chicken\nFor the salsa:\n1 red onion\n8 tsp honey\nSalt");
});
test("a recipe fits the number of people", () => {
  const p = (l: string, k: number) => { const x = portion(l, k); return `${x.qty}|${x.rest}`; };
  for (const [l, k, to] of [["500 g mince", 1, "500 g|mince"], ["500g mince", 2, "1000 g|mince"], ["2 onions, chopped", 1.5, "3|onions, chopped"], ["1 ½ cups milk", 2, "3 cups|milk"], ["1/2 tsp salt", 0.5, "¼ tsp|salt"], ["1 1/2 cups flour", 1, "1 1/2 cups|flour"], ["2-3 carrots", 2, "4–6|carrots"], ["Salt to taste", 3, "|Salt to taste"], ["3 eggs", 0.5, "1 ½|eggs"], ["375 ml melk", 1.5, "565 ml|melk"], ["2 x 400 g tins tomatoes", 2, "4|x 400 g tins tomatoes"], ["7-up", 2, "|7-up"]] as const) assert.equal(p(l, k), to, l);
});
test("the others hear what was added, once, and in one message", async () => {
  const q = await fresh(), add = async (ops: Op[], by = "Ann", user = "u1") => { const n = await watchFor(q, ops, by, user); await applyOps(q, ops, by); return n(); }, quiet = (s = "1 minute") => q(`update news set at = at - interval '${s}'`);
  assert.equal(await add([{ t: "item", id: id(1), name: "Milk", qty: "2" }, { t: "item", id: id(2), name: "Bread" }, { t: "event", id: id(3), name: "Dentist", day: "2027-01-05", time: "16:00" }, { t: "todo", id: id(4), name: "Bins", day: "2027-01-06" }, { t: "todo", id: id(5), name: "No day" }]), true);
  assert.equal(await takeNews(q, "Ann"), null);   // still busy
  await quiet(); await add([{ t: "item", id: id(6), name: "Eggs" }]); assert.equal(await takeNews(q, "Ann"), null); await quiet();
  await applyOps(q, [{ t: "item", id: id(2), gone: true }], "Ann");   // changed their mind
  const n = (await takeNews(q, "Ann"))!; assert.equal(n.user, "u1");
  assert.deepEqual(newsText(n, "Ann", "en"), [{ kind: "shop", title: "Ann added to the shopping list", body: "Milk (2), Eggs" }, { kind: "cal", title: "Ann added to the calendar", body: "Tue 5 Jan 16:00: Dentist\nWed 6 Jan: Bins" }]);
  assert.equal(await takeNews(q, "Ann"), null); await putBack(q, n.ids); assert.equal((await takeNews(q, "Ann"))!.items.length, 2);
  // sent twice, ticked, changed, taken back, moved: no news
  for (const ops of [[{ t: "item", id: id(1), name: "Milk", qty: "2" }], [{ t: "item", id: id(1), done: true }], [{ t: "item", id: id(1), done: false }], [{ t: "item", id: id(2), gone: false }], [{ t: "event", id: id(3), day: "2027-01-07" }], [{ t: "habit", id: id(9), name: "Water", day: D }]] as Op[][]) assert.equal(await add(ops), false, JSON.stringify(ops));
  await q("update items set done_at = now() - interval '1 day' where id = $1", [id(1)]); assert.equal(await add([{ t: "item", id: id(1), done: false }], "+Mo", "u3"), true); await quiet();   // needed again
  assert.equal(newsText((await takeNews(q, "+Mo"))!, "+Mo", "af")[0].title, "Mo het iets op die inkopielys gesit");
  await add([{ t: "item", id: id(7), name: "Rice" }]); await quiet("6 minutes"); await add([{ t: "item", id: id(8), name: "Tea" }]); assert.equal((await takeNews(q, "Ann"))!.items.length, 2);   // a long session does not wait for ever
  await add([{ t: "item", id: id(10), name: "Old" }]); await quiet("20 hours"); assert.deepEqual(newsText((await takeNews(q, "Ann"))!, "Ann", "en"), []);
});
test("private things reach nobody else, and nobody else can change them", async () => {
  const q = await fresh(), ann = { id: "u1", name: "Ann" }, ben = { id: "u2", name: "Ben" }, names = (d: Data) => [...d.todos, ...d.habits].map((x) => x.name).sort();
  await applyOps(q, [{ t: "todo", id: id(1), name: "Gift", day: D, mine: true }, { t: "todo", id: id(2), name: "Bins", day: D }, { t: "habit", id: id(3), name: "Read", day: D, mine: true }, { t: "habit", id: id(4), name: "Walk", day: D }, { t: "mark", id: id(5), habit: id(3), day: D }, { t: "mark", id: id(6), habit: id(4), day: D }], "Ann", "u1");
  await q("insert into marks (id, habit, day) values (gen_random_uuid(), $1, current_date - 100)", [id(3)]);
  const b = await readAll(q, ben), a = await readAll(q, ann); assert.deepEqual([names(b), names(a)], [["Bins", "Walk"], ["Bins", "Gift", "Read", "Walk"]]);
  assert.equal(/Gift|Read|u1/.test(JSON.stringify(b)) || JSON.stringify(b).includes(id(3)), false); assert.equal(JSON.stringify(a).includes("u1"), false); assert.ok(a.past.of[`h:${id(3)}`]);
  assert.deepEqual(a.todos.map((x) => [x.name, x.mine]), [["Gift", true], ["Bins", false]]);
  await applyOps(q, [{ t: "todo", id: id(2), must: true } as unknown as Op], "Ann", "u1"); assert.equal((await readAll(q, ben)).todos[0].prio, 1); assert.equal(opsSchema.safeParse({ ops: [{ t: "todo", id: id(2), must: true }] }).success, true);   // an older page still open on a phone
  // Ben knows the ids and tries anyway
  await applyOps(q, [{ t: "todo", id: id(1), name: "Seen", mine: false }, { t: "todo", id: id(1), gone: true }, { t: "habit", id: id(3), mine: true }, { t: "mark", id: id(5), gone: true }, { t: "mark", id: id(7), habit: id(3), day: "2027-01-05" }, { t: "todo", id: id(2), mine: true }], "Ben", "u2");
  assert.deepEqual(names(await readAll(q, ann)), names(a)); assert.equal((await readAll(q, ann)).marks.length, 2); assert.deepEqual(names(await readAll(q, ben)), names(b));   // and he cannot hide what she shared
  await applyOps(q, [{ t: "todo", id: id(1), mine: false }], "Ann", "u1"); assert.ok(names(await readAll(q, ben)).includes("Gift"));
  await applyOps(q, [{ t: "todo", id: id(1), mine: true }], "Ann", "u1"); assert.ok(!names(await readAll(q, ben)).includes("Gift"));
  const all = (await readAll(q, "everyone")).todos.find((x) => x.name === "Gift")!; assert.deepEqual([canSee(all.owner, ann), canSee(all.owner, ben), canSee("?ann", ann), canSee("?ann", ben), canSee("", ben)], [true, false, true, false, true]);
  const n = await watchFor(q, [{ t: "todo", id: id(9), name: "Secret", day: D, mine: true }], "Ann", "u1"); await applyOps(q, [{ t: "todo", id: id(9), name: "Secret", day: D, mine: true }], "Ann", "u1"); assert.equal(await n(), false);   // and no message about it
  assert.equal(names(await readAll(q, { id: "u3", name: "" })).includes("Gift"), false);
});
test("a low day moves only what can wait, and more energy brings it back", () => {
  const T = "2027-01-05", x = (n: number, o: object = {}) => ({ id: id(n), name: `t${n}`, day: T, time: null, who: "", rep: "" as const, remind: null, on: null, mine: true, prio: 0, by: "", ...o });
  const all = [x(1, { prio: 1 }), x(2), x(3), x(4, { time: "09:00" }), x(5, { mine: false }), x(6, { rep: "week" }), x(7, { day: "2027-01-03" }), x(8, { day: "2027-01-06" }), x(9, { day: null })], put = (l: typeof all, ops: Op[]) => ops.reduce((d, o) => applyOp(d, o, ""), { ...EMPTY, todos: l } as Data).todos as typeof all;
  const low = fit("low", all, [], T, null), after = put(all, low.ops); assert.deepEqual(low.ops.map((o) => o.id).sort(), [id(2), id(3), id(7)]); assert.ok(low.ops.every((o) => (o as { day: string }).day > "2027-01-06"));   // tomorrow has something already
  assert.equal(new Set(low.ops.map((o) => (o as { day: string }).day)).size, 3);
  assert.equal(fit("low", after, [], T, low.mood).ops.length, 0);
  assert.deepEqual(fit("half", [x(1, { prio: -1 }), x(2), x(3), x(4)], [], T, null).ops.map((o) => o.id), [id(1)]);   // what can wait goes first
  const full = fit("full", after, [], T, low.mood); assert.deepEqual(put(after, full.ops).filter((d) => d.mine && d.day === T).length, 6); assert.deepEqual(full.mood.moved, {});
  const few = [x(1), x(2), x(3), x(4), x(5)]; assert.equal(fit("half", few, [], T, null).count, 2);
  const hand = after.map((d) => (d.id === id(2) ? { ...d, day: "2027-01-20" } : d)); assert.ok(!fit("full", hand, [], T, low.mood).ops.some((o) => o.id === id(2)));   // moved by hand stays there
  assert.ok(fit("full", after, [], "2027-01-06", low.mood).ops.length === 0);   // yesterday's mood is over
});
test("a jar says how much a month is needed", () => {
  const jar = { id: "j", name: "America", goal: 40000, due: "2027-08-01", kind: "trip" as const, by: "" }, P = (amount: number, day: string) => ({ id: day + amount, jar: "j", amount, day, by: "" });
  assert.deepEqual(jarState(jar, [], "2026-12-28"), { has: 0, month: 0, need: 5000, steps: [100, 500, 1000] });
  const s = jarState(jar, [P(4000, "2026-11-01"), P(1500, "2026-12-05"), P(-500, "2026-12-06")], "2026-12-28"); assert.deepEqual([s.has, s.month, s.need], [5000, 1000, 4500]);
  assert.equal(jarState({ ...jar, due: null }, [], "2026-12-28").need, null); assert.equal(jarState(jar, [P(40000, "2026-12-01")], "2026-12-28").need, null); assert.equal(jarState(jar, [], "2027-09-01").need, null);
  assert.deepEqual(["America 2027", "New kitchen", "Emergency fund", "Lee's school", "x"].map(guessKind), ["trip", "home", "rainy", "child", "other"]);
});
test("a helper reaches the shopping list and nothing else", async () => {
  const q = await fresh(); await applyOps(q, OPS, "Ann"); await applyOps(q, [{ t: "item", id: id(60), name: "Bread" }], "+Mo");
  const l = await readList(q); assert.deepEqual(Object.keys(l).sort(), ["items", "often", "v"]); assert.ok(l.items.every((i) => !i.done));
  const may = (...o: Op[]) => helperMay(q, o, "+Mo");
  for (const o of [{ t: "item", id: id(61), name: "Soap" }, { t: "item", id: id(60), qty: "2" }, { t: "item", id: id(60), gone: true }] as Op[]) assert.equal(await may(o), true, JSON.stringify(o));
  for (const o of [{ t: "item", id: id(2), gone: true }, { t: "item", id: id(2), name: "x" }, { t: "item", id: id(60), done: true }, { t: "event", id: id(62), name: "x", day: D }, { t: "todo", id: id(62), name: "x" }, { t: "put", id: id(62), jar: id(18), amount: 5, day: D }, { t: "meal", id: id(62), name: "x", day: D }, { t: "habit", id: id(14), gone: true }] as Op[]) assert.equal(await may(o), false, JSON.stringify(o));
  assert.equal(await may({ t: "item", id: id(61), name: "Soap" }, { t: "item", id: id(2), qty: "9" }), false);
});
test("Claude can plan a week of meals", async () => {
  const q = await fresh(), a = { recipes: [{ name: "Tacos", ingredients: ["500 g mince", "2 tomatoes"], method: ["Fry.", "Serve."], serves: 4 }], meals: [{ name: "tacos", day: "2027-01-05" }, { name: "Toast", day: "2027-01-05", slot: "breakfast" as const }] };
  const { ops } = toAdd(a, await readAll(q, ANN), []); assert.equal(opsSchema.safeParse({ ops }).success, true); await applyOps(q, ops, "Ann"); const d = await readAll(q, ANN);
  assert.equal(d.meals.find((m) => m.slot === "dinner")!.recipe, d.recipes[0].id); assert.equal(toAdd({ meals: a.meals }, d, []).ops.length, 0); assert.equal(toAdd({ recipes: a.recipes }, d, []).ops[0].id, d.recipes[0].id);
  const v = seen(d, "2027-01-05", 1, [], "2027-01-05"); assert.deepEqual(v.meals.map((m) => m.name), ["Toast", "tacos"]);
  await applyOps(q, toChange({ changes: [{ id: v.meals[1].id, day: "2027-01-06" }] }, d, [], "2027-01-05"), "Ann"); assert.equal((await readAll(q, ANN)).meals.find((m) => m.slot === "dinner")!.day, "2027-01-06");
  assert.equal(morningText({ ...d, events: [], todos: [], sessions: [] }, "2027-01-05", "Ann", ["Ann"], "en")!.body, "Dinner: tacos");
});
