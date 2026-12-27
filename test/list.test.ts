import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { isFamily } from "../lib/family.ts";
import { guessCat, parseLines } from "../lib/groceries.ts";
import { applyOps, opsSchema, readList, type Query } from "../lib/list.ts";
import { applyOp, type Item, type Op } from "../lib/types.ts";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
async function fresh(): Promise<Query> {
  const pg = new PGlite();
  await pg.exec(await readFile(new URL("../db/001-list.sql", import.meta.url), "utf8"));
  return (s, p) => pg.query(s, p as any[]);
}
test("add, tick, clear and undo", async () => {
  const q = await fresh();
  await applyOps(q, [{ id: id(1), name: "Milk", qty: "2", cat: "dairy" }, { id: id(2), name: "Bread" }], "A");
  await applyOps(q, [{ id: id(1), done: true }], "B");
  let l = await readList(q);
  assert.deepEqual(l.items.map((i) => [i.name, i.qty, i.cat, i.by, i.done]), [["Milk", "2", "dairy", "A", true], ["Bread", "", "other", "A", false]]);
  assert.equal(l.v, 2);
  await applyOps(q, [{ id: id(1), gone: true }], "A");
  assert.equal((await readList(q)).items.length, 1);
  await applyOps(q, [{ id: id(1), name: "Milk", done: true, gone: false }], "A");
  assert.equal((await readList(q)).items.length, 2);
});
test("the same changes sent twice give the same list, and the phone predicts what the server does", async () => {
  const q = await fresh();
  const ops: Op[] = [{ id: id(1), name: "Milk", cat: "dairy" }, { id: id(2), name: "Eggs" }, { id: id(1), done: true }, { id: id(2), qty: "12" }, { id: id(1), done: false }, { id: id(3), done: true }, { id: id(4), name: "Tea" }, { id: id(4), gone: true }];
  await applyOps(q, ops, "A"); const one = (await readList(q)).items;
  await applyOps(q, ops, "A"); const two = (await readList(q)).items;
  assert.deepEqual(two, one);
  const by = (a: Item, b: Item) => a.id.localeCompare(b.id);
  assert.deepEqual(ops.reduce<Item[]>((l, o) => applyOp(l, o, "A"), []).sort(by), [...one].sort(by));
});
test("often bought remembers names and aisles", async () => {
  const q = await fresh();
  await applyOps(q, [{ id: id(1), name: "milk", cat: "dairy" }, { id: id(2), name: "Tea" }, { id: id(3), name: "Milk", cat: "drinks" }], "A");
  assert.equal((await readList(q)).often[0].name.toLowerCase(), "milk");
});
test("bad changes are refused", () => {
  for (const ops of [[], [{ id: "1" }], [{ id: id(1), name: " " }], [{ id: id(1), name: "x".repeat(121) }], [{ id: id(1), added_by: "z" }]]) assert.equal(opsSchema.safeParse({ ops }).success, false);
});
test("only the family gets in", () => {
  assert.ok(isFamily("A@x.com", " a@x.com, b@x.com"));
  for (const [e, s] of [["c@x.com", "a@x.com"], ["a@x.com", undefined], ["", ","], ["a@x.co", "a@x.com"]] as const) assert.equal(isFamily(e, s), false);
});
test("reads amounts", () => {
  assert.deepEqual(parseLines("2 milk, brood\n1,5 kg mince, eggs x12, 7up"), [{ name: "Milk", qty: "2" }, { name: "Brood", qty: "" }, { name: "Mince", qty: "1,5 kg" }, { name: "Eggs", qty: "12" }, { name: "7up", qty: "" }]);
});
test("guesses the aisle in both languages", () => {
  for (const [n, c] of [["Melk", "dairy"], ["Baby wipes", "baby"], ["Frozen fish", "frozen"], ["Doeke", "baby"], ["Olive oil", "pantry"], ["Hoenderfilette", "other"], ["Uie", "fruit"], ["Toilet paper", "home"]]) assert.equal(guessCat(n), c, n);
  assert.equal(guessCat("melk", [{ name: "Melk", cat: "baby" }]), "baby");
});
