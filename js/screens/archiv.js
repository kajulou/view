import { h, confirmDialog, toast } from '../ui.js';
import { all, put, del, deleteGroup } from '../db.js';
import { formatEUR, groupSum, shortDate } from '../logic.js';
import { mount, photoUrl, revokePhotos } from './shared.js';

const TABS = { produkte: 'Produkte', notizen: 'Notizen', einkaeufe: 'Einkäufe' };
const BACK = { produkte: ['#vorrat', 'Vorrat'], notizen: ['#notizen', 'Notizen'], einkaeufe: ['#geld', 'Geld'] };
const HINT = {
  produkte: 'Archivierte Produkte zählen nicht zum Warenwert. Du kannst sie jederzeit zurückholen.',
  notizen: 'Archivierte Notizen erscheinen nicht mehr in der Liste. Du kannst sie jederzeit zurückholen.',
  einkaeufe: 'Archivierte Einkauf-Gruppen erscheinen nicht mehr unter Geld. Du kannst sie jederzeit zurückholen.',
};
const STORE = { produkte: 'products', notizen: 'notes', einkaeufe: 'groups' };
const TRASH = h`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FF3B30" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>`;
const day = (t) => shortDate(new Date(t));

export async function render(el, param) {
  const root = mount(el);
  let tab = param in TABS ? param : sessionStorage.getItem('archivTab');
  if (!(tab in TABS)) tab = 'produkte';
  root.innerHTML = h`<a id="back" style="align-self:flex-start;min-height:44px;display:flex;align-items:center;gap:6px;font-size:17px;text-decoration:none"><svg width="10" height="18" viewBox="0 0 10 18" aria-hidden="true"><path d="M8.5 1.5L1.5 9l7 7.5" fill="none" stroke="#007AFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span></a>
    <h1 class="title">Archiv</h1>
    <div class="seg" role="tablist" style="background:#E3E3E8">${Object.entries(TABS).map(([k, l]) => h`<button type="button" role="tab" data-tab="${k}">${l}</button>`)}</div>
    <p id="hint" class="muted" style="margin:0;padding:0 4px;font-size:13px;line-height:1.4"></p>
    <div id="box" style="display:flex;flex-direction:column;gap:14px"></div>`.toString();
  const box = root.querySelector('#box');

  let token = 0, busy = false; // token: veraltete Renderings verwerfen; busy: Doppeltipp sperren
  async function load() {
    const my = ++token;
    revokePhotos();
    const [rows, cats, items] = await Promise.all([all(STORE[tab]), tab === 'produkte' ? all('categories') : [], tab === 'einkaeufe' ? all('groupItems') : []]);
    if (!root.isConnected || my !== token) return;
    const list = rows.filter((r) => r.archived).sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    const view = (r) => {
      if (tab === 'produkte') {
        const c = cats.find((x) => x.id === r.categoryId);
        return { title: r.name, sub: `${c ? c.name : 'Ohne Kategorie'}${r.updatedAt ? ` · geändert ${day(r.updatedAt)}` : ''}`, photo: r.photo };
      }
      if (tab === 'notizen') return { title: (r.text || '').split('\n').map((l) => l.trim()).find(Boolean) || 'Leere Notiz', sub: r.updatedAt ? `zuletzt geändert ${day(r.updatedAt)}` : '' };
      const its = items.filter((i) => i.groupId === r.id);
      return { title: r.name, sub: `${formatEUR(groupSum(its))} · ${its.length} ${its.length === 1 ? 'Sache' : 'Sachen'}` };
    };
    box.innerHTML = list.length ? h`<div style="background:#fff;border-radius:18px;padding:0 14px">${list.map((r, i) => {
      const v = view(r);
      return h`<div data-id="${r.id}" style="display:flex;align-items:center;gap:10px;min-height:66px;${i < list.length - 1 ? 'border-bottom:1px solid #E5E5EA' : ''}">
        ${v.photo ? h`<img src="${photoUrl(v.photo)}" alt="" style="width:40px;height:40px;border-radius:10px;object-fit:cover;flex:none">` : ''}
        <div style="flex:1;min-width:0"><p style="margin:0;font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${v.title}</p><p class="muted" style="margin:0;font-size:12px">${v.sub}</p></div>
        <button type="button" data-a="restore" style="min-height:44px;padding:0 12px;border:0;border-radius:22px;background:transparent;color:#007AFF;font-size:13px;font-weight:600;flex:none;cursor:pointer"><span style="display:block;line-height:34px;padding:0 12px;border-radius:17px;background:#E8F1FF;margin:0 -12px">Zurückholen</span></button>
        <button type="button" data-a="del" aria-label="Endgültig löschen" style="width:44px;height:44px;border:0;background:transparent;display:flex;align-items:center;justify-content:center;flex:none;cursor:pointer"><span style="width:34px;height:34px;border-radius:17px;background:#FFE9E7;display:flex;align-items:center;justify-content:center">${TRASH}</span></button></div>`;
    })}</div><button type="button" id="clear" style="height:48px;border:0;border-radius:14px;background:#fff;color:#FF3B30;font-size:16px;font-weight:600;cursor:pointer">Archiv leeren</button>`.toString()
      : h`<div class="card" style="text-align:center"><p style="margin:0" class="muted">Nichts archiviert</p></div>`.toString();

    const guard = (fn) => async () => { if (busy) return; busy = true; try { await fn(); } catch { toast('Fehlgeschlagen'); } finally { busy = false; } if (root.isConnected) load(); };
    const remove = (r) => (tab === 'einkaeufe' ? deleteGroup(r.id) : del(STORE[tab], r.id));
    box.onclick = (e) => {
      const b = e.target.closest('[data-a]'); if (!b || busy) return;
      const r = list.find((x) => x.id === b.closest('[data-id]').dataset.id); if (!r) return;
      if (b.dataset.a === 'restore') return guard(async () => { await put(STORE[tab], { ...r, archived: false }); toast('Zurückgeholt'); })();
      return guard(async () => {
        if (await confirmDialog({ title: `„${view(r).title}“ endgültig löschen?`, text: 'Das kann nicht rückgängig gemacht werden.', okLabel: 'Löschen', danger: true })) await remove(r);
      })();
    };
    const clear = box.querySelector('#clear');
    if (clear) clear.onclick = guard(async () => {
      if (await confirmDialog({ title: `Archiv leeren? (${list.length})`, text: `${list.length} ${list.length === 1 ? 'Eintrag wird' : 'Einträge werden'} endgültig gelöscht. Das kann nicht rückgängig gemacht werden.`, okLabel: 'Leeren', danger: true }))
        for (const r of list) await remove(r);
    });
  }

  const show = () => {
    root.querySelectorAll('[data-tab]').forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    root.querySelector('#hint').textContent = HINT[tab];
    const [href, name] = BACK[tab];
    root.querySelector('#back').href = href; root.querySelector('#back span').textContent = name;
    load();
  };
  root.querySelector('.seg').onclick = (e) => {
    const t = e.target.closest('[data-tab]')?.dataset.tab; if (!t) return;
    tab = t; sessionStorage.setItem('archivTab', t); show();
  };
  show();
}
