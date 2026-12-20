import { h, swipeRow, initSwipe, confirmDialog, sheet, toast } from '../ui.js';
import { all, addUsage, removeUsage } from '../db.js';
import { parseDecimal, formatEUR, formatNumber, unitLabel, valueFor, amountLadder, periodStart, usageSummary, noteDateLabel } from '../logic.js';
import { mount, qtyText } from './shared.js';

const PERIODS = [['heute', 'Heute'], ['7', '7 Tage'], ['30', '30 Tage']];
const H2 = 'margin:0;font-size:20px;font-weight:700;letter-spacing:-.3px';
const eur = (n) => n.toFixed(2).replace('.', ',');
const qty = (n, u) => `${formatNumber(n, 3)} ${unitLabel(u)}`;
const when = (t) => { const d = new Date(t); return `${noteDateLabel(t)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const SEARCH = h`<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#6E6E73" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="5"/><path d="M11 11l3.5 3.5"/></svg>`;

export async function render(el) {
  const root = mount(el);
  let period = sessionStorage.getItem('verlaufZeit');
  if (!PERIODS.some(([k]) => k === period)) period = 'heute';
  root.innerHTML = h`
    <h1 class="title">Verlauf</h1>
    <div class="seg" role="tablist" style="background:#E3E3E8">${PERIODS.map(([k, l]) => h`<button type="button" role="tab" data-p="${k}">${l}</button>`)}</div>
    <div id="sum" style="display:grid;grid-template-columns:1fr 1fr;gap:12px"></div>
    <button class="btn" data-act="add" style="min-height:50px;border-radius:14px;font-size:16px">+ Verbrauch eintragen</button>
    <div id="body" style="display:flex;flex-direction:column;gap:14px"></div>`.toString();
  const sum = root.querySelector('#sum'), body = root.querySelector('#body');
  let entries = [];

  const paint = async () => {
    const usage = await all('usage');
    if (!root.isConnected) return;
    const s = usageSummary(usage, periodStart(period));
    entries = s.entries;
    root.querySelectorAll('[data-p]').forEach((b) => { b.classList.toggle('on', b.dataset.p === period); b.setAttribute('aria-selected', b.dataset.p === period); });
    const card = (label, v, note) => h`<div class="card" style="padding:14px 16px"><p class="muted" style="margin:0;font-weight:600">${label}</p><p style="margin:2px 0 0;font-size:26px;font-weight:800;letter-spacing:-.6px">${formatEUR(v)}</p><p class="muted" style="margin:0;font-size:11px">${note}</p></div>`;
    sum.innerHTML = h`${card('Wert', s.value, 'nach Preis')}${card('Mein Wert', s.myValue, 'deine Eingaben')}`.toString();
    body.innerHTML = (s.entries.length ? h`
      <h2 style="${H2}">Verbraucht</h2>
      <div class="list">${s.rows.map((r) => h`<div class="row"><span style="flex:1;min-width:0;font-weight:600">${r.name}</span><span class="muted" style="font-size:14px">${qty(r.qty, r.unit)}</span><span style="min-width:64px;text-align:right;font-size:14px">${formatEUR(r.value)}<br><span class="muted" style="font-size:12px">${formatEUR(r.myValue)}</span></span></div>`)}</div>
      <h2 style="${H2}">Einträge</h2>
      <div class="list">${s.entries.map((e) => swipeRow(h`<div style="flex:1;min-width:0"><p style="margin:0;font-size:15px;font-weight:600">${e.name}</p><p class="muted" style="margin:0;font-size:12px">${when(e.at)}</p></div><span style="text-align:right"><b style="font-size:15px">−${qty(e.qty, e.unit)}</b><br><span class="muted" style="font-size:12px">${formatEUR(e.value)} · ${formatEUR(e.myValue)}</span></span>`, { id: e.id, kind: 'usage', actions: ['delete'] }))}</div>
      <p class="muted" style="margin:0;text-align:center;font-size:12px">Eintrag nach links wischen zum Löschen – die Menge kommt zurück in den Vorrat.</p>`
      : h`<div class="card" style="text-align:center"><p class="muted" style="margin:0">Im gewählten Zeitraum wurde nichts eingetragen.</p></div>`).toString();
  };

  initSwipe(body, async (_k, id) => {
    const e = entries.find((x) => x.id === id); if (!e) return;
    if (!await confirmDialog({ title: `„${e.name}“ löschen?`, text: `${qty(e.qty, e.unit)} kommen zurück in den Vorrat.`, okLabel: 'Löschen', danger: true })) return;
    try { await removeUsage(e); toast('Gelöscht – zurück im Vorrat'); } catch { toast('Löschen fehlgeschlagen.'); }
    paint();
  });
  root.addEventListener('click', (e) => {
    const p = e.target.closest('[data-p]');
    if (p) { period = p.dataset.p; sessionStorage.setItem('verlaufZeit', period); paint(); }
    if (e.target.closest('[data-act=add]')) pick((prod) => amountSheet(prod, paint));
  });
  await paint();
}

/** Schritt 1: Produkt auswählen (nach Kategorien, mit Suche). */
async function pick(onPicked) {
  const [prods, cats] = await Promise.all([all('products'), all('categories')]);
  const list = prods.filter((p) => !p.archived).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const ids = new Set(cats.map((c) => c.id));
  const groups = [...cats.sort((a, b) => a.order - b.order).map((c) => [c.name, list.filter((p) => p.categoryId === c.id)]),
    ['Ohne Kategorie', list.filter((p) => !ids.has(p.categoryId))]];
  const s = sheet(h`<h2 style="${H2};margin-bottom:12px">Was wurde verbraucht?</h2>
    <label class="search">${SEARCH}<input type="search" placeholder="Produkt suchen" aria-label="Produkt suchen"></label>
    <div data-l style="display:flex;flex-direction:column;gap:12px;margin-top:12px"></div>`);
  const box = s.el.querySelector('[data-l]');
  const paint = (q) => {
    const n = q.trim().toLowerCase();
    const parts = groups.map(([name, ps]) => [name, ps.filter((p) => p.name.toLowerCase().includes(n))]).filter(([, ps]) => ps.length);
    box.innerHTML = (parts.length ? h`${parts.map(([name, ps]) => h`<div><p class="muted" style="margin:0 4px 6px;font-weight:600">${name}</p>
      <div class="list">${ps.map((p) => h`<button type="button" class="row" data-pid="${p.id}" style="width:100%;border-left:0;border-right:0;border-top:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer"><span style="flex:1;min-width:0;font-weight:600">${p.name}</span><span class="muted" style="font-size:14px">${qtyText(p)}</span></button>`)}</div></div>`)}`
      : h`<p class="muted" style="text-align:center">${list.length ? 'Nichts gefunden.' : 'Noch keine Produkte im Vorrat.'}</p>`).toString();
  };
  paint('');
  s.el.querySelector('input').addEventListener('input', (e) => paint(e.target.value));
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pid]'); if (!b) return;
    s.close(); onPicked(list.find((p) => p.id === b.dataset.pid));
  });
}

/** Schritt 2: Menge per Regler oder Eintippen, Mein Wert vorgeschlagen und überschreibbar. */
function amountSheet(p, onDone) {
  const ladder = amountLadder(p.qty), u = unitLabel(p.unit);
  const s = sheet(h`<form novalidate>
    <h2 style="${H2}">${p.name}</h2><p class="muted" style="margin:2px 0 10px">Im Vorrat: ${qtyText(p)}</p>
    <p style="margin:0;text-align:center;font-size:40px;font-weight:800;letter-spacing:-1px"><span data-out>0</span> <span class="muted" style="font-size:20px">${u}</span></p>
    <input type="range" min="0" max="${ladder.length - 1}" step="1" value="0" aria-label="Menge" style="width:100%;height:44px;accent-color:var(--accent)" ${p.qty > 0 ? '' : 'disabled'}>
    <div class="fields">
      <label>Menge (${u})<input name="qty" inputmode="decimal" value="0"></label>
      <div style="display:flex;justify-content:space-between;align-items:center;min-height:44px;background:#fff;border-radius:12px;padding:0 12px"><span class="muted" style="font-weight:600">Wert (Preis)</span><b data-val>0,00 €</b></div>
      <label>Mein Wert (€)<input name="my" inputmode="decimal" value="0,00"></label>
    </div>
    <p class="err" role="alert" hidden></p>
    <div class="form-btns"><button type="button" class="btn plain" data-x>Abbrechen</button><button class="btn">Hinzufügen</button></div></form>`);
  const f = s.el.querySelector('form'), range = f.querySelector('[type=range]'), err = f.querySelector('.err');
  let amount = 0, myDirty = false, busy = false;
  const show = (fromInput) => {
    f.querySelector('[data-out]').textContent = formatNumber(amount, 3);
    if (!fromInput) f.qty.value = String(amount).replace('.', ',');
    f.querySelector('[data-val]').textContent = formatEUR(valueFor(p.unit, amount, p.price));
    if (!myDirty) f.my.value = eur(valueFor(p.unit, amount, p.myValue));
  };
  range.addEventListener('input', () => { amount = ladder[+range.value]; show(false); });
  f.qty.addEventListener('input', () => {
    const v = parseDecimal(f.qty.value); if (v === null) return;
    amount = v;
    let i = 0; ladder.forEach((x, k) => { if (Math.abs(x - v) < Math.abs(ladder[i] - v)) i = k; });
    range.value = i; show(true);
  });
  f.my.addEventListener('input', () => { myDirty = true; });
  f.querySelector('[data-x]').onclick = () => s.close();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = parseDecimal(f.qty.value), my = parseDecimal(f.my.value);
    const bad = q === null ? 'Menge: bitte eine Zahl eingeben.' : q <= 0 ? 'Bitte eine Menge wählen.'
      : q > p.qty + 1e-9 ? `Nur ${qtyText(p)} im Vorrat.` : my === null ? 'Mein Wert: bitte eine Zahl eingeben.' : '';
    err.hidden = !bad; err.textContent = bad;
    if (bad || busy) return;
    busy = true;
    try {
      await addUsage({ id: crypto.randomUUID(), productId: p.id, name: p.name, unit: p.unit, qty: Math.round(q * 1000) / 1000,
        value: valueFor(p.unit, q, p.price), myValue: Math.round(my * 100) / 100, at: Date.now() });
      s.close(); toast(`„${p.name}“ eingetragen`); onDone();
    } catch { err.textContent = 'Speichern fehlgeschlagen.'; err.hidden = false; busy = false; }
  });
}
