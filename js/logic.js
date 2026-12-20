// Reine Logik, keine DOM-/DB-Zugriffe.
const de = (n, o) => n.toLocaleString('de-DE', o);
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function parseDecimal(s) {
  let t = String(s ?? '').trim();
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(t) ? parseFloat(t) : null;
}

export const formatEUR = (n) => de(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
export const formatNumber = (n, maxDigits = 2) => de(n, { maximumFractionDigits: maxDigits });

export const basisLabel = (u) => (u === 'g' || u === 'kg' ? 'pro 100 g' : u === 'ml' || u === 'l' ? 'pro 100 ml' : 'pro Stück');
export const unitLabel = (u) => (u === 'stk' ? 'Stk' : u);

// Preis / Mein Wert gilt je 100 g / 100 ml bzw. je Stück.
const FACTOR = { g: 0.01, ml: 0.01, kg: 10, l: 10, stk: 1 };
export const valueFor = (unit, qty, rate) => round2(qty * (FACTOR[unit] ?? 1) * (rate || 0));
export const productValue = ({ qty, unit, price }) => valueFor(unit, qty, price);
export const stockValue = (ps) => round2(ps.filter((p) => !p.archived).reduce((s, p) => s + productValue(p), 0));

// Schritt je Einheit; level 0..3 = immer gröbere Schritte beim Gedrückthalten
const BASE = { g: 0.1, ml: 0.1, kg: 0.01, l: 0.01 };
const MULT = { stk: [1, 2, 5, 10] };
export const stepFor = (u, level = 0) => (BASE[u] ?? 1) * (MULT[u] ?? [1, 10, 100, 500])[Math.min(level, 3)];
/** Nächster Wert auf dem Raster der Schrittgröße (88,8 −1er→ 88), nie unter 0. */
export function stepQty(qty, unit, dir, level = 0) {
  const s = stepFor(unit, level), k = qty / s;
  const n = dir > 0 ? Math.floor(k + 1e-9) + 1 : Math.ceil(k - 1e-9) - 1;
  return Math.max(0, Math.round(n * s * 1000) / 1000);
}

export function calcExpr(s) {
  if (!/^\d+(,\d+)?([+−×÷]\d+(,\d+)?)*$/.test(String(s))) return null; // Zahl (Operator Zahl)*, sonst ungültig
  const t = String(s).match(/\d+(,\d+)?|[+−×÷]/g);
  const num = (x) => parseFloat(x.replace(',', '.'));
  const v = [num(t[0])], ops = [];
  for (let i = 1; i < t.length; i += 2) {
    const n = num(t[i + 1]);
    if (t[i] === '×') v.push(v.pop() * n);
    else if (t[i] === '÷') v.push(v.pop() / n);
    else { ops.push(t[i]); v.push(n); }
  }
  let r = v[0];
  ops.forEach((o, i) => { r = o === '+' ? r + v[i + 1] : r - v[i + 1]; });
  return Number.isFinite(r) ? round2(r) + 0 : null; // +0: -0 wird 0
}

export const shortDate = (d) => de(d, { day: '2-digit', month: '2-digit' });
export const dayLabel = (d) => `${d.toLocaleDateString('de-DE', { weekday: 'long' })}, ${shortDate(d)}`;

export const groupSum = (items) => round2(items.reduce((s, i) => s + i.amount, 0));

export const longDate = (d) => d.toLocaleDateString('de-DE', { weekday: 'long' }) + ', ' + de(d, { day: 'numeric', month: 'long' });

// Summe der neuesten nicht archivierten Gruppe; null wenn es keine gibt.
export function lastPurchase(groups, items) {
  const g = groups.filter((x) => !x.archived).sort((a, b) => b.createdAt - a.createdAt)[0];
  return g ? groupSum(items.filter((i) => i.groupId === g.id)) : null;
}

export const needsBackup = (lastBackup, productCount, now = Date.now()) =>
  productCount > 0 && (!lastBackup || now - new Date(lastBackup).getTime() > 14 * 864e5);

// Notizen: Zeitstempel -> "Heute" / "Gestern" / "TT.MM."
const dayStart = (t) => new Date(t).setHours(0, 0, 0, 0);
export function noteDateLabel(ts, now = Date.now()) {
  const diff = Math.round((dayStart(now) - dayStart(ts)) / 864e5);
  return diff === 0 ? 'Heute' : diff === 1 ? 'Gestern' : shortDate(new Date(ts));
}

// Nicht angeheftete, nicht archivierte Notizen nach Monat, neueste zuerst. Aktuelles Jahr ohne Jahreszahl.
export function groupNotesByMonth(notes, now = Date.now()) {
  const groups = [];
  for (const n of notes.filter((n) => !n.pinned && !n.archived).sort((a, b) => b.updatedAt - a.updatedAt)) {
    const d = new Date(n.updatedAt);
    const label = d.toLocaleDateString('de-DE', { month: 'long' }) + (d.getFullYear() === new Date(now).getFullYear() ? '' : ' ' + d.getFullYear());
    const g = groups[groups.length - 1];
    if (g && g.label === label) g.notes.push(n); else groups.push({ label, notes: [n] });
  }
  return groups;
}

const round3 = (n) => Math.round(n * 1000) / 1000;
// Schieberegler-Raster: 0,1er bis 1, 1er bis 10, 10er bis 100, 50er bis 1000, dann 500er; endet genau bei max.
const LADDER = [[1, 0.1], [10, 1], [100, 10], [1000, 50], [Infinity, 500]];
export function amountLadder(max) {
  const out = [0];
  let v = 0;
  for (const [to, step] of LADDER) {
    while (v < to - 1e-9) {
      v = round3(v + step);
      if (v >= max - 1e-9) { if (max > 0) out.push(round3(max)); return out; }
      out.push(v);
    }
  }
  return out;
}

const DAY = 86400000;
/** Beginn des Zeitraums: 'heute' = heute 0 Uhr, '7' / '30' = so viele Tage zurück. */
export function periodStart(kind, now = Date.now()) {
  if (kind === 'heute') { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime(); }
  return now - Number(kind) * DAY;
}

/** Verbrauch ab from: Einträge (neueste zuerst), Summe je Produkt und Gesamtsummen. */
export function usageSummary(entries, from) {
  const list = entries.filter((e) => e.at >= from).sort((a, b) => b.at - a.at);
  const map = new Map();
  for (const e of list) {
    const k = e.productId + '|' + e.unit;
    const r = map.get(k) || { productId: e.productId, name: e.name, unit: e.unit, qty: 0, value: 0, myValue: 0 };
    r.qty = round3(r.qty + e.qty); r.value = round2(r.value + e.value); r.myValue = round2(r.myValue + e.myValue);
    map.set(k, r);
  }
  const rows = [...map.values()].sort((a, b) => b.value - a.value || b.myValue - a.myValue);
  return { entries: list, rows, value: round2(rows.reduce((s, r) => s + r.value, 0)), myValue: round2(rows.reduce((s, r) => s + r.myValue, 0)) };
}
