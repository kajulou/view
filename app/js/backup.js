// Sicherung: Export/Import als JSON. Kein DOM-Zugriff auf Modulebene (in Node importierbar).
import { all, openDB, getMeta, setMeta } from "./db.js";

const STORES = ["categories", "products", "notes", "groups", "groupItems", "budget", "manual", "meta"];
const LOCAL_META = ["installHintSeen", "lastBackup"]; // gerätespezifisch, nicht Teil der Sicherung

export function validateBackup(o) {
  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
  if (!isObj(o) || o.app !== "kueche") return "Datei ist keine gültige Sicherung";
  if (typeof o.version !== "number") return "Datei ist keine gültige Sicherung";
  if (o.version > 1) return "Sicherung ist neuer als die App";
  if (!isObj(o.stores)) return "Datei ist keine gültige Sicherung";
  for (const s of STORES) {
    if (!Array.isArray(o.stores[s])) return `Sicherung unvollständig (${s})`;
    const k = s === "meta" ? "key" : "id";
    if (!o.stores[s].every((r) => isObj(r) && typeof r[k] === "string")) return `Sicherung enthält ungültige Einträge (${s})`;
  }
  return null;
}

export function buildExport(stores, now) {
  const out = Object.fromEntries(STORES.map((s) => [s, stores[s] || []]));
  out.meta = out.meta.filter((m) => !LOCAL_META.includes(m.key));
  return { app: "kueche", version: 1, exportedAt: now, stores: out };
}

const toDataUrl = (blob) => new Promise((res, rej) => {
  const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob);
});

export async function exportData() {
  const stores = {};
  for (const s of STORES) stores[s] = await all(s);
  stores.products = await Promise.all(stores.products.map(async (p) => ({ ...p, photo: p.photo ? await toDataUrl(p.photo) : null })));
  return new Blob([JSON.stringify(buildExport(stores, Date.now()))], { type: "application/json" });
}

export async function importData(file) {
  let obj;
  try { obj = JSON.parse(await file.text()); } catch { throw new Error("Datei ist keine gültige Sicherung"); }
  const err = validateBackup(obj);
  if (err) throw new Error(err);
  // Alles Asynchrone VOR der Transaktion (IDB beendet sie sonst von selbst).
  const data = { ...obj.stores };
  data.products = await Promise.all(data.products.map(async (p) =>
    ({ ...p, photo: typeof p.photo === "string" && p.photo ? await (await fetch(p.photo)).blob() : null })));
  const keep = (await Promise.all(LOCAL_META.map(async (key) => [key, await getMeta(key)])))
    .filter(([, value]) => value !== undefined).map(([key, value]) => ({ key, value }));
  data.meta = [...data.meta.filter((m) => !LOCAL_META.includes(m.key)), ...keep];
  const tx = (await openDB()).transaction(STORES, "readwrite");
  const finished = new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error || new Error("Abbruch")); });
  for (const s of STORES) { const st = tx.objectStore(s); st.clear(); data[s].forEach((r) => st.put(r)); }
  await finished;
}

/** Teilen (Share-Sheet) oder Download; true wenn gesichert, false wenn abgebrochen. */
export async function saveBackup() {
  const blob = await exportData();
  const name = `kueche-sicherung-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([blob], name, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "Küchen-Sicherung" }); await setMeta("lastBackup", Date.now()); return true; }
    catch (e) { if (e?.name === "AbortError") return false; }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  await setMeta("lastBackup", Date.now());
  return true;
}
