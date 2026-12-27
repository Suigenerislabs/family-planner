import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { onDay } from "../lib/days.ts";
import { isFamily } from "../lib/family.ts";
import { guessCat, parseLines } from "../lib/groceries.ts";
import { quick } from "../lib/quick.ts";
import { applyOps, opsSchema, readAll, type Query } from "../lib/store.ts";
import { applyOp, type Data, type Event, type Op } from "../lib/types.ts";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
async function fresh(): Promise<Query> {
  const pg = new PGlite(), dir = new URL("../db/", import.meta.url);
  for (const f of (await readdir(dir)).sort()) await pg.exec(await readFile(new URL(f, dir), "utf8"));
  return (s, p) => pg.query(s, p as any[]);
}
const D = new Date().toISOString().slice(0, 10);
const OPS: Op[] = [
  { t: "item", id: id(1), name: "Milk", cat: "dairy", qty: "2" }, { t: "item", id: id(2), name: "Eggs" }, { t: "item", id: id(1), done: true }, { t: "item", id: id(2), qty: "12" }, { t: "item", id: id(3), done: true },
  { t: "event", id: id(4), name: "Dentist", day: D, time: "16:00", mins: 45, who: "A" }, { t: "event", id: id(4), time: null, note: "bring card" }, { t: "event", id: id(5), name: "Swim", day: D, rep: "week", skip: ["2027-01-05"] }, { t: "event", id: id(6), name: "No day" }, { t: "event", id: id(5), until: "2030-01-01" }, { t: "event", id: id(5), until: null },
  { t: "todo", id: id(7), name: "Pay", day: D }, { t: "todo", id: id(7), day: null, on: D }, { t: "todo", id: id(8), name: "Call", on: D }, { t: "todo", id: id(8), on: null }, { t: "todo", id: id(9), name: "Gone" }, { t: "todo", id: id(9), gone: true },
];
test("the phone predicts the server, and sending twice changes nothing", async () => {
  assert.equal(opsSchema.safeParse({ ops: OPS }).success, true);
  const q = await fresh(), pick = ({ items, events, todos }: Data) => Object.fromEntries(Object.entries({ items, events, todos }).map(([k, v]) => [k, [...(v as { id: string }[])].sort((a, b) => a.id.localeCompare(b.id))]));
  await applyOps(q, OPS, "A"); const one = pick(await readAll(q));
  await applyOps(q, OPS, "A"); assert.deepEqual(pick(await readAll(q)), one);
  assert.deepEqual(pick(OPS.reduce<Data>((d, o) => applyOp(d, o, "A"), { items: [], events: [], todos: [] })), one);
  assert.equal((one.events as unknown[]).length, 2);
});
test("undo brings a deleted thing back whole", async () => {
  const q = await fresh(); await applyOps(q, OPS, "A");
  const e = (await readAll(q)).events.find((x) => x.name === "Swim")!, { by, ...rest } = e;
  await applyOps(q, [{ t: "event", id: e.id, gone: true }], "B"); assert.equal((await readAll(q)).events.length, 1);
  await applyOps(q, [{ t: "event", ...rest, gone: false }], "B"); assert.deepEqual((await readAll(q)).events.find((x) => x.id === e.id), e);
});
test("bad changes are refused", () => {
  for (const o of [{}, { t: "item", id: "1" }, { t: "x", id: id(1) }, { t: "event", id: id(1), day: "2027-02-30" }, { t: "event", id: id(1), time: "25:00" }, { t: "event", id: id(1), rep: "hour" }, { t: "todo", id: id(1), added_by: "z" }, { t: "item", id: id(1), name: "x".repeat(121) }]) assert.equal(opsSchema.safeParse({ ops: [o] }).success, false, JSON.stringify(o));
});
test("repeats land on the right days", () => {
  const e = (o: Partial<Event>): Event[] => [{ id: "1", name: "x", day: "2027-01-31", time: null, mins: 60, who: "", rep: "", until: null, skip: [], note: "", by: "", ...o }];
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
    ["leave 5/1", "event|Leave|2027-01-05||60||"], ["vlug môre 06:15", "event|Vlug|2026-12-28|06:15|60||"], ["wash the car", "todo|Wash the car|||60||"], ["fix 2 lights", "todo|Fix 2 lights|||60||"], ["31 feb thing", "todo|31 feb thing|||60||"], ["one more thing", "todo|One more thing|||60||"],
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
