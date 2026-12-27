// Sicherung: Export/Import als JSON. Kein DOM-Zugriff auf Modulebene (in Node importierbar).
import { all, openDB, getMeta, setMeta } from "./db.js";

const STORES = ["categories", "products", "notes", "groups", "groupItems", "budget", "manual", "meta", "usage"];
const OPTIONAL = ["usage"]; // fehlt in Sicherungen von Version 1.0/1.1
const LOCAL_META = ["installHintSeen", "lastBackup"]; // gerätespezifisch, nicht Teil der Sicherung

export function validateBackup(o) {
  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
  if (!isObj(o) || o.app !== "kueche") return "Datei ist keine gültige Sicherung";
  if (typeof o.version !== "number") return "Datei ist keine gültige Sicherung";
  if (o.version > 1) return "Sicherung ist neuer als die App";
  if (!isObj(o.stores)) return "Datei ist keine gültige Sicherung";
  for (const s of STORES) {
    if (OPTIONAL.includes(s) && o.stores[s] === undefined) continue;
    if (!Array.isArray(o.stores[s])) return `Sicherung unvollständig (${s})`;
    const k = s === "meta" ? "key" : "id";
    if (!o.stores[s].every((r) => isObj(r) && typeof r[k] === "string")) return `Sicherung enthält ungültige Einträge (${s})`;
    if (s === "products" && !o.stores[s].every((r) => r.photo == null || /^data:image\//.test(r.photo))) return "Sicherung enthält ungültige Fotos";
  }
  return null;
}

export function buildExport(stores, now) {
  const out = Object.fromEntries(STORES.map((s) => [s, stores[s] || []]));
  out.meta = out.meta.filter((m) => !LOCAL_META.includes(m.key));
  return { app: "kueche", version: 1, exportedAt: now, stores: out };
}

async function toDataUrl(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return `data:${blob.type || "image/jpeg"};base64,${btoa(s)}`;
}

export async function exportData() {
  const stores = {};
  for (const s of STORES) stores[s] = await all(s);
  let lost = 0; // ein unlesbares Foto darf nicht die ganze Sicherung verhindern
  stores.products = await Promise.all(stores.products.map(async (p) => {
    let photo = null;
    if (p.photo) { try { photo = await toDataUrl(p.photo); } catch { lost++; } }
    return { ...p, photo };
  }));
  exportData.lost = lost;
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
  try { for (const s of STORES) { const st = tx.objectStore(s); st.clear(); (data[s] || []).forEach((r) => st.put(r)); } }
  catch (e) { tx.abort(); finished.catch(() => {}); throw e; }
  await finished;
}

/** Schritt 1: Datei bauen (async). Teilen muss danach in einem eigenen Tap passieren (iOS verlangt frische Nutzergeste). */
export async function prepareBackup() {
  const blob = await exportData();
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  const name = `kueche-sicherung-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
  const file = new File([blob], name, { type: "application/json" });
  file.lostPhotos = exportData.lost;
  return file;
}

/** Schritt 2, im Klick-Handler OHNE vorheriges await aufrufen. Ergebnis: shared | aborted | failed | downloaded | unsupported */
export function shareBackup(file) {
  if (navigator.canShare?.({ files: [file] })) {
    return navigator.share({ files: [file], title: "Küchen-Sicherung" }).then(
      async () => { try { await setMeta("lastBackup", Date.now()); } catch { /* Sicherung ist trotzdem erfolgt */ } return "shared"; },
      (e) => (e?.name === "AbortError" ? "aborted" : "failed"));
  }
  const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  if (standalone) return Promise.resolve("unsupported"); // Download-Link ist in der Home-Bildschirm-App unzuverlässig
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement("a"), { href: url, download: file.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return setMeta("lastBackup", Date.now()).catch(() => {}).then(() => "downloaded");
}
