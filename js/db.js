// IndexedDB-Speicher. Alle Funktionen sind promise-basiert.
const NAME = "kueche";
const STORES = ["categories", "products", "notes", "groups", "groupItems", "budget", "manual", "meta", "usage"];
let dbp = null;

const wrap = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
const done = (tx) => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error); });

// Nur für Tests: Verbindung schließen und Cache verwerfen.
export function _reset() {
  if (dbp) dbp.then((d) => d.close(), () => {});
  dbp = null;
}

export function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(NAME, 2);
    r.onupgradeneeded = (e) => {
      const d = r.result, tx = r.transaction;
      if (e.oldVersion < 1) {
        for (const s of STORES.filter((s) => s !== "usage")) {
          const st = d.createObjectStore(s, { keyPath: s === "meta" ? "key" : "id" });
          if (s === "groupItems") st.createIndex("groupId", "groupId");
        }
        ["Kühlschrank", "Vorrat", "Gewürze", "Getränke"].forEach((name, order) =>
          tx.objectStore("categories").put({ id: crypto.randomUUID(), name, order }));
        tx.objectStore("meta").put({ key: "budgetName", value: "Budget" });
      }
      if (e.oldVersion < 2) d.createObjectStore("usage", { keyPath: "id" });
    };
    r.onsuccess = () => {
      const d = r.result;
      d.onversionchange = () => { d.close(); if (typeof location !== "undefined") location.reload(); };
      res(d);
    };
    r.onerror = () => rej(r.error);
  });
  dbp.catch(() => { dbp = null; }); // fehlgeschlagenes Öffnen nicht cachen, Retry möglich
  return dbp;
}

async function store(name, mode = "readonly") {
  const tx = (await openDB()).transaction(name, mode);
  return [tx.objectStore(name), tx];
}

export async function all(s) { return wrap((await store(s))[0].getAll()); }
export async function get(s, id) { return wrap((await store(s))[0].get(id)); }
export async function byIndex(s, index, value) { return wrap((await store(s))[0].index(index).getAll(value)); }

export async function put(s, obj) {
  if (s === "products" || s === "notes") obj.updatedAt = Date.now();
  const [st, tx] = await store(s, "readwrite");
  st.put(obj);
  await done(tx);
  return obj;
}

export async function del(s, id) {
  const [st, tx] = await store(s, "readwrite");
  st.delete(id);
  await done(tx);
}

export async function getMeta(key) { return (await get("meta", key))?.value; }
export const setMeta = (key, value) => put("meta", { key, value });

export async function clearAll() {
  const tx = (await openDB()).transaction(STORES, "readwrite");
  STORES.forEach((s) => tx.objectStore(s).clear());
  await done(tx);
}

export async function deleteGroup(id) {
  const tx = (await openDB()).transaction(["groups", "groupItems"], "readwrite");
  tx.objectStore("groups").delete(id);
  const items = tx.objectStore("groupItems");
  const cur = items.index("groupId").openKeyCursor(IDBKeyRange.only(id));
  cur.onsuccess = () => { const c = cur.result; if (c) { items.delete(c.primaryKey); c.continue(); } };
  await done(tx);
}

export async function deleteCategory(id) {
  const tx = (await openDB()).transaction(["categories", "products"], "readwrite");
  tx.objectStore("categories").delete(id);
  const prods = tx.objectStore("products");
  const cur = prods.openCursor();
  cur.onsuccess = () => {
    const c = cur.result;
    if (c) { if (c.value.categoryId === id) c.update({ ...c.value, categoryId: null }); c.continue(); }
  };
  await done(tx);
}

const r3 = (n) => Math.round(n * 1000) / 1000;
// Verbrauch eintragen und im selben Schritt aus dem Vorrat abziehen (eine Transaktion: beides oder nichts).
export async function addUsage(entry) {
  const tx = (await openDB()).transaction(["usage", "products"], "readwrite");
  const prods = tx.objectStore("products");
  tx.objectStore("usage").put(entry);
  const g = prods.get(entry.productId);
  g.onsuccess = () => { const p = g.result; if (p) prods.put({ ...p, qty: Math.max(0, r3(p.qty - entry.qty)), updatedAt: Date.now() }); };
  await done(tx);
}
// Eintrag löschen und die Menge zurück in den Vorrat legen (falls das Produkt noch existiert).
export async function removeUsage(entry) {
  const tx = (await openDB()).transaction(["usage", "products"], "readwrite");
  const prods = tx.objectStore("products");
  tx.objectStore("usage").delete(entry.id);
  const g = prods.get(entry.productId);
  g.onsuccess = () => { const p = g.result; if (p) prods.put({ ...p, qty: r3(p.qty + entry.qty), updatedAt: Date.now() }); };
  await done(tx);
}

export async function persist() {
  try { return await navigator.storage?.persist?.(); } catch { return false; }
}
