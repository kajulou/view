import { test } from "node:test";
import assert from "node:assert/strict";
import { validateBackup, buildExport } from "../app/js/backup.js";

const NAMES = ["categories", "products", "notes", "groups", "groupItems", "budget", "manual", "meta"];
const valid = () => ({ app: "kueche", version: 1, exportedAt: 1, stores: Object.fromEntries(NAMES.map((n) => [n, []])) });

test("validateBackup rejects junk", () => {
  assert.ok(validateBackup({}));
  assert.ok(validateBackup({ app: "x" }));
  assert.ok(validateBackup(null));
  assert.ok(validateBackup("text"));
});
test("validateBackup accepts a complete backup", () => {
  const b = valid();
  b.stores.products.push({ id: "a", photo: null });
  b.stores.meta.push({ key: "budgetName", value: "B" });
  assert.equal(validateBackup(b), null);
});
test("validateBackup: newer version", () => {
  assert.equal(validateBackup({ ...valid(), version: 2 }), "Sicherung ist neuer als die App");
});
test("validateBackup: missing store, bad record", () => {
  const b = valid(); delete b.stores.notes;
  assert.ok(validateBackup(b));
  const c = valid(); c.stores.products.push({ name: "x" });
  assert.ok(validateBackup(c));
  const d = valid(); d.stores.meta.push({ value: 1 });
  assert.ok(validateBackup(d));
  const e = valid(); e.stores.products.push(null);
  assert.ok(validateBackup(e));
});
test("buildExport excludes device-local meta and validates", () => {
  const stores = Object.fromEntries(NAMES.map((n) => [n, []]));
  stores.meta = [{ key: "lastBackup", value: 5 }, { key: "installHintSeen", value: true }, { key: "budgetName", value: "B" }];
  const o = buildExport(stores, 42);
  assert.equal(o.exportedAt, 42);
  assert.deepEqual(o.stores.meta, [{ key: "budgetName", value: "B" }]);
  assert.equal(validateBackup(o), null);
});
test("validateBackup: product photo must be null or data:image", () => {
  const b = valid(); b.stores.products.push({ id: "a", photo: "data:image/jpeg;base64,AA==" }, { id: "b" });
  assert.equal(validateBackup(b), null);
  const c = valid(); c.stores.products.push({ id: "a", photo: "http://evil/x" });
  assert.ok(validateBackup(c));
  const d = valid(); d.stores.products.push({ id: "a", photo: 5 });
  assert.ok(validateBackup(d));
});

test("validateBackup: old backup without usage is fine, new one includes it", () => {
  assert.equal(validateBackup(valid()), null);
  const o = buildExport({ usage: [{ id: "u1" }] }, 1);
  assert.deepEqual(o.stores.usage, [{ id: "u1" }]);
  assert.equal(validateBackup(o), null);
  const b = valid(); b.stores.usage = [{ qty: 1 }];
  assert.ok(validateBackup(b));
});
