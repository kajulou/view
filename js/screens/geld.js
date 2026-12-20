import { h, swipeRow, initSwipe, confirmDialog, sheet, toast } from '../ui.js';
import { all, put, del, deleteGroup, getMeta, setMeta } from '../db.js';
import { parseDecimal, formatEUR, groupSum, shortDate, dayLabel, stockValue } from '../logic.js';
import { calcPad } from '../calcpad.js';
import { mount } from './shared.js';

const ARCH = 'M3 4h18v4H3zM5 8v12h14V8M10 12h4';
const svg = (inner, c = '#1C1C1E') => h`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const raw = (s) => h([s]); // nur für feste Literale
const PLUS = h`<svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M3 10h14" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/></svg>`;
const H2 = 'margin:0;font-size:20px;font-weight:700;letter-spacing:-.3px';
const FIELD = 'height:44px;border:0;border-radius:12px;background:var(--bg);padding:0 12px;width:100%;font-size:16px';
const BTN = 'height:50px;border-radius:14px;border:0;background:var(--accent);color:#fff;font-weight:600;font-size:16px;cursor:pointer';
const TABS = ['einkauf', 'budget', 'manuell'];
const day = (t) => dayLabel(new Date(t));

/** Sheet mit Eingabefeldern; onOk(werte) liefert Fehlertext oder nichts (dann schließt es). */
export function formSheet({ title, fields, okLabel, onOk }) {
  const s = sheet(h`<h2 style="${H2};margin-bottom:12px">${title}</h2>
    <div class="fields">${fields.map((f) => h`<label>${f.label}<input name="${f.name}" value="${f.value || ''}" ${f.decimal ? raw('inputmode="decimal"') : ''} placeholder="${f.placeholder || ''}"></label>`)}</div>
    <p class="err" role="alert" hidden></p>
    <div class="form-btns"><button type="button" class="btn plain" data-x="0">Abbrechen</button><button type="button" class="btn" data-x="1">${okLabel}</button></div>`);
  const val = (n) => s.el.querySelector(`[name=${n}]`).value;
  s.el.querySelector('input').focus();
  s.el.onclick = async (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === '0') s.close();
    if (x !== '1') return;
    const err = await onOk(Object.fromEntries(fields.map((f) => [f.name, val(f.name)])));
    const p = s.el.querySelector('.err');
    if (err) { p.textContent = err; p.hidden = false; } else s.close();
  };
}

export async function render(el) {
  const root = mount(el);
  let tab = sessionStorage.getItem('geldTab');
  if (!TABS.includes(tab)) tab = 'einkauf';
  const [products, name] = await Promise.all([all('products'), getMeta('budgetName')]);
  if (!root.isConnected) return;
  const budgetName = name || 'Budget';
  const btn = (href, label, path) => h`<a href="${href}" aria-label="${label}" class="btn-round" style="background:#E3E3E8">${svg(raw(path))}</a>`;
  root.innerHTML = h`
    <div style="display:flex;justify-content:space-between;align-items:center"><h1 class="title">Geld</h1>
      <div style="display:flex;gap:10px">${btn('#archiv', 'Archiv', `<path d="${ARCH}"/>`)}${btn('#rechner', 'Taschenrechner', '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>')}</div></div>
    <div class="card" style="padding:16px 18px;display:flex;justify-content:space-between;align-items:center">
      <div><p class="muted" style="margin:0;font-weight:600">Warenwert in der Küche</p><p style="margin:2px 0 0;font-size:30px;font-weight:800;letter-spacing:-.8px">${formatEUR(stockValue(products))}</p></div>
      <p class="muted" style="margin:0;font-size:12px;text-align:right">automatisch<br>berechnet</p></div>
    <div class="seg" role="tablist" style="background:#E3E3E8">${TABS.map((t, i) => h`<button type="button" role="tab" data-tab="${t}">${['Einkauf', budgetName, 'Manuell'][i]}</button>`)}</div>
    <div id="tab" style="display:flex;flex-direction:column;gap:14px"></div>`.toString();
  const box = root.querySelector('#tab');
  initSwipe(box, (kind, id, action) => box._act(kind, id, action));

  const delConfirm = (title) => confirmDialog({ title, text: 'Das lässt sich nicht rückgängig machen.', okLabel: 'Löschen', danger: true });
  const empty = (t) => h`<div class="card" style="text-align:center"><p style="margin:0" class="muted">${t}</p></div>`;
  const head = (t, right) => h`<div style="display:flex;justify-content:space-between;align-items:center;min-height:44px;padding:0 4px"><h2 style="${H2}">${t}</h2>${right}</div>`;
  const small = (id, label) => h`<button type="button" id="${id}" style="height:36px;padding:0 14px;border:0;border-radius:18px;background:var(--accent);color:#fff;font-size:14px;font-weight:600;display:flex;align-items:center;gap:6px;cursor:pointer">${label}</button>`;

  async function einkauf() {
    const [groups, items] = await Promise.all([all('groups'), all('groupItems')]);
    if (!root.isConnected) return;
    const gs = groups.filter((g) => !g.archived).sort((a, b) => b.createdAt - a.createdAt);
    box.innerHTML = head('Einkäufe', small('newg', h`${PLUS}Neue Gruppe`)) + (gs.length ? gs.map((g) => {
      const its = items.filter((i) => i.groupId === g.id);
      return swipeRow(h`<a href="#einkauf-${g.id}" style="flex:1;min-width:0;min-height:76px;display:flex;align-items:center;gap:12px;color:inherit;text-decoration:none">
        <div style="width:44px;height:44px;border-radius:12px;background:#E8F1FF;display:flex;align-items:center;justify-content:center;flex:none">${svg(raw('<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>'), '#007AFF')}</div>
        <div style="flex:1;min-width:0"><p style="margin:0;font-size:16px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${g.name}</p><p class="muted" style="margin:0;font-size:12px">${its.length} ${its.length === 1 ? 'Sache' : 'Sachen'} · erstellt ${shortDate(new Date(g.createdAt))}</p></div>
        <b style="font-size:16px">${formatEUR(groupSum(its))}</b></a>`, { id: g.id, kind: 'group' });
    }).map((r) => h`<div style="border-radius:18px;overflow:hidden;flex:none">${r}</div>`).join('') : empty('Noch keine Einkäufe. Lege eine Gruppe an.'));
    box.querySelector('#newg').onclick = () => formSheet({
      title: 'Neue Gruppe', okLabel: 'Anlegen', fields: [{ name: 'name', label: 'Name', value: `Einkauf ${shortDate(new Date())}` }],
      onOk: async ({ name }) => {
        const g = await put('groups', { id: crypto.randomUUID(), name: name.trim() || `Einkauf ${shortDate(new Date())}`, createdAt: Date.now(), archived: false });
        location.hash = '#einkauf-' + g.id;
      } });
    box._act = async (_k, id, action) => {
      const g = groups.find((x) => x.id === id); if (!g) return;
      if (action === 'delete') {
        if (!await delConfirm(`„${g.name}“ löschen?`)) return;
        await deleteGroup(id);
      } else { await put('groups', { ...g, archived: true }); toast('Archiviert'); }
      if (root.isConnected) einkauf();
    };
  }

  async function budget() {
    const [rows, nm] = await Promise.all([all('budget'), getMeta('budgetName')]);
    if (!root.isConnected) return;
    rows.sort((a, b) => b.date - a.date);
    box.innerHTML = head(nm || 'Budget', h`<span style="display:flex;align-items:center;gap:12px"><button type="button" id="ren" style="border:0;background:none;color:var(--accent);font-size:15px;min-height:44px;cursor:pointer">Umbenennen</button><b style="font-size:15px">Summe ${formatEUR(groupSum(rows))}</b></span>`)
      + (rows.length ? h`<div class="list">${rows.map((r) => swipeRow(h`<div style="flex:1;min-width:0"><p style="margin:0;font-size:15px;font-weight:600">${r.note || 'Ohne Notiz'}</p><p class="muted" style="margin:0;font-size:12px">${day(r.date)}</p></div><b style="font-size:16px">${formatEUR(r.amount)}</b>`, { id: r.id, kind: 'budget', actions: ['delete'] }))}</div>` : empty('Noch keine Beträge.'))
      + h`<button type="button" id="add" style="${BTN};display:flex;align-items:center;justify-content:center;gap:8px">${PLUS}Betrag eintragen</button>`;
    box.querySelector('#ren').onclick = () => formSheet({
      title: 'Umbenennen', okLabel: 'Speichern', fields: [{ name: 'name', label: 'Name', value: nm || 'Budget' }],
      onOk: async ({ name }) => { if (!name.trim()) return 'Bitte einen Namen eingeben.'; await setMeta('budgetName', name.trim()); render(el); } });
    box.querySelector('#add').onclick = () => formSheet({
      title: 'Betrag eintragen', okLabel: 'Speichern', fields: [{ name: 'amount', label: 'Betrag', decimal: true, placeholder: '0,00' }, { name: 'note', label: 'Notiz (optional)' }],
      onOk: async ({ amount, note }) => {
        const a = parseDecimal(amount); if (a === null) return 'Bitte einen gültigen Betrag eingeben.';
        await put('budget', { id: crypto.randomUUID(), amount: a, note: note.trim(), date: Date.now() }); if (root.isConnected) budget();
      } });
    box._act = async (_k, id) => {
      if (await delConfirm('Eintrag löschen?')) { await del('budget', id); if (root.isConnected) budget(); }
    };
  }

  async function manuell() {
    const rows = await all('manual');
    if (!root.isConnected) return;
    rows.sort((a, b) => b.date - a.date);
    const inp = (id, l) => h`<label style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600;color:var(--muted)">${l}<input id="${id}" inputmode="decimal" placeholder="0,00" style="height:48px;border:0;border-radius:12px;background:var(--bg);padding:0 12px;font-size:20px;font-weight:700;color:var(--text);width:100%"></label>`;
    box.innerHTML = h`${head('Manuell')}
      <div class="card" style="padding:16px;display:flex;flex-direction:column;gap:12px">
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${inp('z1', 'Zahl 1')}${inp('z2', 'Zahl 2')}</div>
        <p class="err" role="alert" hidden style="margin:0"></p>
        <button type="button" id="save" style="${BTN}">Speichern</button></div>
      <div class="card" id="pad"></div>
      ${head('Gespeichert')}
      ${rows.length ? h`<div class="list">${rows.map((r) => swipeRow(h`<div style="flex:1;min-width:0"><p style="margin:0;font-size:17px;font-weight:700">${formatEUR(r.a)} – ${formatEUR(r.b)}</p><p class="muted" style="margin:0;font-size:12px">${day(r.date)}</p></div>`, { id: r.id, kind: 'manual', actions: ['delete'] }))}</div>` : empty('Noch nichts gespeichert.')}`.toString();
    calcPad(box.querySelector('#pad'), { size: 'small' });
    box.querySelector('#save').onclick = async () => {
      const a = parseDecimal(box.querySelector('#z1').value), b = parseDecimal(box.querySelector('#z2').value);
      if (a === null || b === null) { const p = box.querySelector('.err'); p.textContent = 'Bitte beide Zahlen eingeben.'; p.hidden = false; return; }
      await put('manual', { id: crypto.randomUUID(), a, b, date: Date.now() }); // bewusst keine Rechnung
      if (root.isConnected) manuell();
    };
    box._act = async (_k, id) => {
      if (await delConfirm('Eintrag löschen?')) { await del('manual', id); if (root.isConnected) manuell(); }
    };
  }

  const show = () => {
    root.querySelectorAll('[data-tab]').forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    ({ einkauf, budget, manuell })[tab]();
  };
  root.querySelector('.seg').onclick = (e) => {
    const t = e.target.closest('[data-tab]')?.dataset.tab; if (!t) return;
    tab = t; sessionStorage.setItem('geldTab', t); show();
  };
  show();
}
