import { h, swipeRow, initSwipe, confirmDialog, toast } from '../ui.js';
import { get, put, del, byIndex, deleteGroup } from '../db.js';
import { parseDecimal, formatEUR, groupSum, shortDate, dayLabel } from '../logic.js';
import { mount, formSheet } from './shared.js';

const BACK = h`<a href="#geld" style="align-self:flex-start;min-height:44px;display:flex;align-items:center;gap:6px;font-size:17px;text-decoration:none"><svg width="10" height="18" viewBox="0 0 10 18" aria-hidden="true"><path d="M8.5 1.5L1.5 9l7 7.5" fill="none" stroke="#007AFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>Geld</a>`;
const IN = 'height:44px;border:0;border-radius:12px;background:var(--bg);padding:0 12px;width:100%;font-size:16px';

export async function render(el, id) {
  const root = mount(el);
  const group = id ? await get('groups', id) : null;
  if (!root.isConnected) return;
  if (!group) { root.innerHTML = h`${BACK}<div class="card" style="text-align:center"><p style="margin:0">Nicht gefunden.</p></div>`.toString(); return; }

  let g = group, items = [];
  root.innerHTML = h`${BACK}
    <div><h1 id="nm" class="title" style="font-size:30px;cursor:pointer" role="button" tabindex="0" aria-label="Umbenennen"></h1><p class="muted" style="margin:2px 0 0;font-size:14px">erstellt ${dayLabel(new Date(group.createdAt))}</p></div>
    <div class="card" style="padding:16px 18px;display:flex;justify-content:space-between;align-items:center"><div><p class="muted" style="margin:0;font-weight:600">Summe</p><p id="sum" style="margin:2px 0 0;font-size:30px;font-weight:800;letter-spacing:-.8px"></p></div><p id="cnt" style="margin:0;font-size:15px;font-weight:600;color:var(--muted)"></p></div>
    <form id="addf" novalidate class="card" style="display:flex;flex-direction:column;gap:10px">
      <div style="display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:8px">
        <input id="what" placeholder="Was? z. B. Brot" aria-label="Sache" style="${IN}">
        <input id="amt" inputmode="decimal" placeholder="0,00 €" aria-label="Betrag" style="${IN};font-weight:600"></div>
      <p class="err" role="alert" hidden style="margin:0"></p>
      <button type="submit" id="add" class="btn" style="height:46px">Hinzufügen</button></form>
    <div id="list"></div>
    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
      <button type="button" id="arch" class="btn" style="background:#fff;color:#C76A00;height:48px">Archivieren</button>
      <button type="button" id="rm" class="btn" style="background:#fff;color:var(--danger);height:48px">Gruppe löschen</button></div>`.toString();
  const $ = (s) => root.querySelector(s);

  const paint = () => {
    $('#nm').textContent = g.name;
    $('#sum').textContent = formatEUR(groupSum(items));
    $('#cnt').textContent = `${items.length} ${items.length === 1 ? 'Sache' : 'Sachen'}`;
    $('#list').innerHTML = items.length ? h`<div class="list">${items.map((i) => swipeRow(h`<div style="flex:1;min-width:0"><p style="margin:0;font-size:15px;font-weight:600;overflow-wrap:anywhere">${i.what}</p><p class="muted" style="margin:0;font-size:12px">hinzugefügt ${shortDate(new Date(i.addedAt))}</p></div><b style="font-size:16px">${formatEUR(i.amount)}</b>`, { id: i.id, kind: 'item', actions: ['delete'] }))}</div>`.toString()
      : h`<div class="card" style="text-align:center"><p class="muted" style="margin:0">Noch nichts drin. Trage oben die erste Sache ein.</p></div>`.toString();
  };
  const load = async () => {
    const its = await byIndex('groupItems', 'groupId', group.id);
    if (!root.isConnected) return;
    items = its.sort((a, b) => b.addedAt - a.addedAt); paint();
  };
  await load();

  let busy = false;
  $('#addf').onsubmit = async (ev) => {
    ev.preventDefault();
    if (busy) return;
    const a = parseDecimal($('#amt').value), p = $('.err');
    if (a === null) { p.textContent = 'Bitte einen gültigen Betrag eingeben.'; p.hidden = false; return; }
    p.hidden = true; busy = true;
    try {
      await put('groupItems', { id: crypto.randomUUID(), groupId: group.id, what: $('#what').value.trim() || 'Ohne Namen', amount: a, addedAt: Date.now() });
      $('#what').value = ''; $('#amt').value = '';
      await load();
    } catch { toast('Speichern fehlgeschlagen'); }
    busy = false;
  };
  initSwipe(root, async (_k, iid) => {
    if (!await confirmDialog({ title: 'Eintrag löschen?', text: 'Das lässt sich nicht rückgängig machen.', okLabel: 'Löschen', danger: true })) return;
    await del('groupItems', iid); await load();
  });
  const rename = () => formSheet({
    title: 'Umbenennen', okLabel: 'Speichern', fields: [{ name: 'name', label: 'Name', value: g.name }],
    onOk: async ({ name }) => { if (!name.trim()) return 'Bitte einen Namen eingeben.'; g = await put('groups', { ...g, name: name.trim() }); if (root.isConnected) paint(); } });
  $('#nm').onclick = rename;
  $('#nm').onkeydown = (e) => { if (e.key === 'Enter') rename(); };
  $('#arch').onclick = async () => { await put('groups', { ...g, archived: true }); toast('Archiviert'); location.hash = '#geld'; };
  $('#rm').onclick = async () => {
    if (!await confirmDialog({ title: `„${g.name}“ löschen?`, text: 'Alle Einträge der Gruppe werden mit gelöscht. Das lässt sich nicht rückgängig machen.', okLabel: 'Löschen', danger: true })) return;
    await deleteGroup(g.id); location.hash = '#geld';
  };
}
