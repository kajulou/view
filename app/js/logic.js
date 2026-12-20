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

// Preis gilt je 100 g / 100 ml bzw. je Stück.
export function productValue({ qty, unit, price }) {
  const f = { g: 0.01, ml: 0.01, kg: 10, l: 10, stk: 1 }[unit] ?? 1;
  return round2(qty * f * price);
}
export const stockValue = (ps) => round2(ps.filter((p) => !p.archived).reduce((s, p) => s + productValue(p), 0));

export const stepFor = (u) => (u === 'g' || u === 'ml' ? 50 : u === 'kg' || u === 'l' ? 0.1 : 1);
export const stepQty = (qty, unit, dir) => Math.max(0, Math.round((qty + dir * stepFor(unit)) * 1000) / 1000);

export function calcExpr(s) {
  const t = String(s).match(/[\d,]+|[+−×÷]/g) || [];
  if (!t.length || /[+−×÷]/.test(t[t.length - 1]) || /[+−×÷]/.test(t[0])) return null;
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
  return Number.isFinite(r) ? round2(r) : null;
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
