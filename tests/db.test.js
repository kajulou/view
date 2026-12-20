import "fake-indexeddb/auto";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as db from "../app/js/db.js";

beforeEach(async () => {
  await new Promise((res, rej) => {
    const r = indexedDB.deleteDatabase("kueche");
    r.onsuccess = res; r.onerror = () => rej(r.error);
  });
  db._reset();
});
afterEach(() => db._reset());

test("openDB seeds categories and budgetName once", async () => {
  await db.openDB();
  db._reset();
  await db.openDB();
  const cats = (await db.all("categories")).sort((a, b) => a.order - b.order);
  assert.deepEqual(cats.map(c => c.name), ["Kühlschrank", "Vorrat", "Gewürze", "Getränke"]);
  assert.deepEqual(cats.map(c => c.order), [0, 1, 2, 3]);
  assert.equal(await db.getMeta("budgetName"), "Budget");
});

test("put/get/all/del round-trip and updatedAt", async () => {
  const p = await db.put("products", { id: "p1", name: "Milch", categoryId: null });
  assert.ok(p.updatedAt > 0);
  assert.equal((await db.get("products", "p1")).name, "Milch");
  assert.equal((await db.all("products")).length, 1);
  const n = await db.put("notes", { id: "n1", text: "x" });
  assert.ok(n.updatedAt > 0);
  await db.del("products", "p1");
  assert.equal(await db.get("products", "p1"), undefined);
});

test("byIndex and deleteGroup", async () => {
  await db.put("groups", { id: "g1", name: "A" });
  await db.put("groupItems", { id: "i1", groupId: "g1", what: "a" });
  await db.put("groupItems", { id: "i2", groupId: "g2", what: "b" });
  assert.deepEqual((await db.byIndex("groupItems", "groupId", "g1")).map(i => i.id), ["i1"]);
  await db.deleteGroup("g1");
  assert.equal(await db.get("groups", "g1"), undefined);
  assert.deepEqual((await db.all("groupItems")).map(i => i.id), ["i2"]);
});

test("deleteCategory nulls product categoryId", async () => {
  await db.put("categories", { id: "c1", name: "X", order: 9 });
  await db.put("products", { id: "p1", name: "a", categoryId: "c1" });
  await db.put("products", { id: "p2", name: "b", categoryId: "c2" });
  await db.deleteCategory("c1");
  assert.equal(await db.get("categories", "c1"), undefined);
  assert.equal((await db.get("products", "p1")).categoryId, null);
  assert.equal((await db.get("products", "p2")).categoryId, "c2");
});

test("setMeta/getMeta", async () => {
  await db.setMeta("lastBackup", 5);
  assert.equal(await db.getMeta("lastBackup"), 5);
  assert.equal(await db.getMeta("nope"), undefined);
});

test("clearAll empties every store; persist is safe without navigator.storage", async () => {
  await db.put("products", { id: "p1" });
  await db.put("budget", { id: "b1" });
  await db.clearAll();
  for (const s of ["categories", "products", "notes", "groups", "groupItems", "budget", "manual", "meta"])
    assert.equal((await db.all(s)).length, 0, s);
  await db.persist();
});

test("failed open is not cached; retry works", async () => {
  const real = indexedDB.open.bind(indexedDB);
  indexedDB.open = () => { const r = {}; queueMicrotask(() => { r.error = new Error("boom"); r.onerror(); }); return r; };
  try { await assert.rejects(db.openDB(), /boom/); } finally { indexedDB.open = real; }
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(await db.openDB());
});

test("addUsage subtracts from stock, removeUsage puts it back", async () => {
  await db.put("products", { id: "p1", name: "Mehl", qty: 300, unit: "g", price: 0.2 });
  const e = { id: "u1", productId: "p1", name: "Mehl", unit: "g", qty: 88.8, value: 0.18, myValue: 0.1, at: 1 };
  await db.addUsage(e);
  assert.equal((await db.get("products", "p1")).qty, 211.2);
  assert.equal((await db.all("usage")).length, 1);
  await db.addUsage({ ...e, id: "u2", qty: 500 });
  assert.equal((await db.get("products", "p1")).qty, 0);
  await db.removeUsage(e);
  assert.equal((await db.get("products", "p1")).qty, 88.8);
  assert.deepEqual((await db.all("usage")).map((u) => u.id), ["u2"]);
  await db.del("products", "p1");
  await db.removeUsage({ ...e, id: "u2" });
  assert.equal((await db.all("usage")).length, 0);
});

test("upgrade from v1 keeps existing data and adds usage", async () => {
  await new Promise((res, rej) => {
    const r = indexedDB.open("kueche", 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const s of ["categories", "products", "notes", "groups", "groupItems", "budget", "manual", "meta"]) d.createObjectStore(s, { keyPath: s === "meta" ? "key" : "id" });
      r.transaction.objectStore("products").put({ id: "old", name: "Reis", qty: 500, unit: "g", price: 0.3 });
    };
    r.onsuccess = () => { r.result.close(); res(); };
    r.onerror = () => rej(r.error);
  });
  assert.equal((await db.get("products", "old")).name, "Reis");
  assert.deepEqual(await db.all("usage"), []);
});
