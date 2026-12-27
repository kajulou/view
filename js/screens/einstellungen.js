import { h, confirmDialog, toast } from '../ui.js';
import { getMeta, setMeta } from '../db.js';
import { dayLabel } from '../logic.js';
import { prepareBackup, shareBackup, importData } from '../backup.js';
import { APP_VERSION } from '../version.js';
import { mount, formSheet } from './shared.js';

const SEC = 'margin:0 0 6px;padding:0 4px;font-size:13px;font-weight:600;text-transform:uppercase;color:var(--muted,#8E8E93)';

export async function render(el) {
  const root = mount(el);
  const [last, name, persisted] = await Promise.all([getMeta('lastBackup'), getMeta('budgetName'),
    navigator.storage?.persisted?.().catch(() => false)]);
  if (!root.isConnected) return;
  root.innerHTML = h`<a href="#start" style="align-self:flex-start;min-height:44px;display:flex;align-items:center;gap:6px;font-size:17px;text-decoration:none"><svg width="10" height="18" viewBox="0 0 10 18" aria-hidden="true"><path d="M8.5 1.5L1.5 9l7 7.5" fill="none" stroke="#007AFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>Übersicht</a>
    <h1 class="title">Einstellungen</h1>
    <section><h2 style="${SEC}">Sicherung</h2><div class="card" style="display:flex;flex-direction:column;gap:10px">
      <div>Letzte Sicherung: ${last ? dayLabel(new Date(last)) : 'Noch nie'}</div>
      <button type="button" class="btn" id="exp">Sicherung erstellen</button>
      <button type="button" class="btn plain" id="imp">Sicherung laden</button>
      <input type="file" id="file" accept="application/json,.json" hidden></div></section>
    <section><h2 style="${SEC}">Geld</h2><div class="list"><div class="row"><span style="flex:1">Name der Spalte: ${name || 'Budget'}</span><button type="button" class="btn plain" id="ren">Umbenennen</button></div></div></section>
    <section><h2 style="${SEC}">Speicher</h2><div class="card">${persisted ? 'Dauerhaft gespeichert' : navigator.standalone === true || matchMedia('(display-mode: standalone)').matches ? 'Vom System löschbar – bitte regelmäßig eine Sicherung erstellen' : 'Vom System löschbar – App zum Home-Bildschirm hinzufügen'}</div></section>
    <section><h2 style="${SEC}">Version</h2><div class="card">${APP_VERSION}</div></section>`.toString();

  const $ = (s) => root.querySelector(s);
  let busy = false;
  const guard = (fn) => async () => {
    if (busy) return;
    busy = true; root.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try { await fn(); } finally { busy = false; root.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
  };
  let file = null; // fertige Sicherung, wartet auf den zweiten Tap
  const exp = $('#exp');
  let sharing = false;
  exp.onclick = async () => {
    if (busy) return;
    if (!file) {
      await guard(async () => {
        try {
          file = await prepareBackup();
          if (file.lostPhotos) toast(`Achtung: ${file.lostPhotos} Foto(s) konnten nicht mitgesichert werden`);
        } catch (e) { toast(`Sicherung fehlgeschlagen: ${e?.message || e}`); }
      })();
      if (file) { exp.textContent = `Sicherung teilen (${Math.max(0.1, file.size / 1048576).toFixed(1)} MB)`; }
      return;
    }
    if (sharing) return;
    sharing = true;
    let r;
    try { r = await shareBackup(file); } finally { sharing = false; } // shareBackup direkt im Tap, kein await davor
    if (r === 'shared' || r === 'downloaded') { toast('Sicherung erstellt'); render(el); }
    else if (r === 'failed') toast('Teilen nicht möglich – bitte nochmal tippen');
    else if (r === 'unsupported') toast('Teilen wird nicht unterstützt');
  };
  $('#imp').onclick = () => { if (!busy) $('#file').click(); };
  $('#file').onchange = guard(async () => {
    const f = $('#file').files[0]; $('#file').value = '';
    if (!f) return;
    if (!await confirmDialog({ title: 'Sicherung laden?', text: 'Alle aktuellen Daten werden durch die Sicherung ersetzt.', okLabel: 'Ersetzen', danger: true })) return;
    try { await importData(f); toast('Sicherung geladen'); location.hash = '#start'; }
    catch (e) { toast(e.message || 'Sicherung konnte nicht geladen werden'); }
  });
  $('#ren').onclick = guard(async () => {
    formSheet({ title: 'Spalte umbenennen', okLabel: 'Speichern', fields: [{ name: 'n', label: 'Name', value: name || 'Budget' }],
      onOk: async ({ n }) => { n = n.trim(); if (!n) return 'Bitte einen Namen eingeben.'; await setMeta('budgetName', n); render(el); } });
  });
}
