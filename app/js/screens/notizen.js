import { h, swipeRow, initSwipe, confirmDialog, sheet, toast } from '../ui.js';
import { all, get, put, del } from '../db.js';
import { noteDateLabel, groupNotesByMonth } from '../logic.js';
import { mount } from './shared.js';

const ARCH = 'M3 4h18v4H3zM5 8v12h14V8M10 12h4';
const PEN = h`<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>`;
const SEARCH = h`<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#6E6E73" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="5"/><path d="M11 11l3.5 3.5"/></svg>`;

let pending = Promise.resolve(); // laufendes Speichern beim Verlassen des Editors; die Liste wartet darauf

const parts = text => {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  return { title: lines[0] || 'Neue Notiz', preview: lines.slice(1).join(' ') };
};

export function render(el, param) {
  return param ? editor(el, param) : list(el);
}

async function list(el) {
  const root = mount(el);
  await new Promise(r => setTimeout(r)); // Makrotask: die hashchange-Handler des Editors (leave) laufen zuerst, unabhängig von der Listener-Reihenfolge
  await pending;
  let notes = await all('notes'), q = '';
  if (!root.isConnected) return; // veralteter Render
  notes = notes.filter(n => !n.archived);

  const row = n => { const { title, preview } = parts(n.text); return swipeRow(h`
    <a href="#notiz-${n.id}" style="flex:1;min-width:0;min-height:62px;display:flex;flex-direction:column;justify-content:center;color:inherit;text-decoration:none">
      <b style="font-size:16px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${title}</b>
      <span style="font-size:14px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><span style="color:var(--text)">${noteDateLabel(n.updatedAt)}</span>  ${preview}</span></a>`,
    { id: n.id, kind: 'note' }); };
  const section = (name, ns) => h`<section style="display:flex;flex-direction:column;gap:8px"><h2 style="margin:0;padding:0 4px;font-size:20px;font-weight:700;letter-spacing:-.3px">${name}</h2><div class="list">${ns.map(row)}</div></section>`;

  const paint = () => {
    const needle = q.trim().toLowerCase();
    const shown = notes.filter(n => !needle || n.text.toLowerCase().includes(needle));
    const pinned = shown.filter(n => n.pinned).sort((a, b) => b.updatedAt - a.updatedAt);
    root.querySelector('#list').innerHTML = !notes.length ? h`<div class="card" style="text-align:center;padding:28px 18px"><p style="margin:0">Noch keine Notizen. Tippe auf den Stift, um loszulegen.</p></div>`
      : !shown.length ? h`<p class="muted" style="text-align:center">Nichts gefunden.</p>`
      : h`${pinned.length ? section('Angeheftet', pinned) : ''}${groupNotesByMonth(shown).map(g => section(g.label, g.notes))}`;
  };

  root.innerHTML = h`
    <div style="display:flex;justify-content:space-between;align-items:center"><h1 class="title">Notizen</h1>
      <a href="#archiv-notizen" aria-label="Archiv" class="btn-round" style="background:#E3E3E8"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1C1C1E" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ARCH}"/></svg></a></div>
    <label class="search">${SEARCH}<input id="q" type="search" placeholder="Notizen durchsuchen" aria-label="Notizen durchsuchen"></label>
    <div id="list" style="display:flex;flex-direction:column;gap:14px"></div>
    <a href="#notiz-neu" aria-label="Neue Notiz" style="position:fixed;right:20px;bottom:calc(var(--tab-h) + env(safe-area-inset-bottom) + 20px);width:56px;height:56px;border-radius:28px;background:var(--accent);box-shadow:0 6px 18px rgba(0,122,255,.35);display:flex;align-items:center;justify-content:center;z-index:5">${PEN}</a>`.toString();
  paint();

  root.querySelector('#q').oninput = e => { q = e.target.value; paint(); };
  initSwipe(root, async (_kind, id, action) => {
    const n = notes.find(n => n.id === id); if (!n) return;
    if (action === 'delete') {
      if (!await confirmDialog({ title: 'Notiz löschen?', text: 'Das lässt sich nicht rückgängig machen.', okLabel: 'Löschen', danger: true })) return;
      await del('notes', id); notes = notes.filter(x => x !== n);
    } else { await put('notes', { ...n, archived: true }); notes = notes.filter(x => x !== n); toast('Notiz archiviert'); }
    if (root.isConnected) paint();
  });
}

async function editor(el, param) {
  const root = mount(el);
  await new Promise(r => setTimeout(r)); // Makrotask: die hashchange-Handler des Editors (leave) laufen zuerst, unabhängig von der Listener-Reihenfolge
  await pending;
  const existing = param === 'neu' ? null : await get('notes', param);
  if (!root.isConnected) return;
  if (param !== 'neu' && !existing) { location.replace('#notizen'); return; }
  let note = existing, timer, gone = false;
  const id = existing?.id ?? crypto.randomUUID();

  root.innerHTML = h`
    <div style="display:flex;justify-content:space-between;align-items:center">
      <a href="#notizen" style="font-size:17px;text-decoration:none;min-height:44px;display:flex;align-items:center">‹ Notizen</a>
      <button class="btn-round" id="menu" aria-label="Menü" style="background:#E3E3E8;color:var(--text);font-size:22px;font-weight:700;padding-bottom:6px">…</button></div>
    <textarea id="t" aria-label="Notiz" placeholder="Notiz" style="flex:1;min-height:calc(100dvh - 140px);border:0;background:transparent;outline:none;resize:none;padding:0;line-height:1.4"></textarea>`.toString();
  const ta = root.querySelector('#t');
  ta.value = existing?.text ?? '';
  if (!existing) ta.focus();

  // Speichert nicht-leeren Text; leer: nur beim Verlassen löschen (final).
  let chain = Promise.resolve(); // Speichervorgänge nacheinander, damit ein laufendes put nie am Löschen vorbeikommt
  const save = (final = false) => {
    clearTimeout(timer);
    return chain = chain.then(async () => {
      if (gone && !final) return;
      try { // nie ablehnen: sonst bliebe chain/pending abgelehnt und weiteres Speichern liefe nicht mehr
        const text = ta.value;
        if (text.trim()) {
          note = await put('notes', { ...note, id, text, pinned: !!note?.pinned, archived: false });
          if (param === 'neu' && !gone) history.replaceState(null, '', '#notiz-' + id); // löst kein hashchange aus
        } else if (final && note) { await del('notes', id); note = null; }
      } catch { toast('Notiz konnte nicht gespeichert werden.'); }
    });
  };
  const leave = () => { if (gone) return; pending = save(true).catch(() => {}); };
  const onHide = () => { if (document.visibilityState === 'hidden') save(); };
  const onPageHide = () => { save(); };
  const cleanup = () => { gone = true; window.removeEventListener('pagehide', onPageHide); document.removeEventListener('visibilitychange', onHide); };
  window.addEventListener('hashchange', () => { leave(); cleanup(); }, { once: true });
  window.addEventListener('pagehide', onPageHide);
  document.addEventListener('visibilitychange', onHide);
  ta.oninput = () => { clearTimeout(timer); timer = setTimeout(save, 400); };

  root.querySelector('#menu').onclick = () => {
    const s = sheet(h`<div class="list">
      <button class="row" data-m="pin" style="width:100%;border:0;background:none;text-align:left;font-size:17px">${note?.pinned ? 'Lösen' : 'Anheften'}</button>
      <button class="row" data-m="archive" style="width:100%;border:0;background:none;text-align:left;font-size:17px">Archivieren</button>
      <button class="row" data-m="delete" style="width:100%;border:0;background:none;text-align:left;font-size:17px;color:var(--danger)">Löschen</button></div>`);
    s.el.onclick = async e => {
      const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return;
      s.close();
      if (m === 'delete') {
        if (!await confirmDialog({ title: 'Notiz löschen?', text: 'Das lässt sich nicht rückgängig machen.', okLabel: 'Löschen', danger: true })) return;
        clearTimeout(timer); cleanup(); await chain; if (note) await del('notes', id); location.hash = '#notizen'; return;
      }
      await save();
      if (!note) { toast('Schreibe zuerst etwas.'); return; }
      if (m === 'pin') { note = await put('notes', { ...note, pinned: !note.pinned }); toast(note.pinned ? 'Angeheftet' : 'Gelöst'); return; }
      await put('notes', { ...note, archived: true }); cleanup(); location.hash = '#notizen';
    };
  };
}
