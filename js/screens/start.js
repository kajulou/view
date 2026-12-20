import { h } from '../ui.js';
import { all, getMeta } from '../db.js';
import { formatEUR, stockValue, longDate, lastPurchase, needsBackup } from '../logic.js';
import { openProductForm } from './produkt.js';
import { qtyText, photoUrl, revokePhotos, mount } from './shared.js';

const PLUS = h`<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M3 10h14" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>`;
const GEAR = h`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1C1C1E" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/></svg>`;
const TINTS = ['#D6E9FF', '#FFE7C7', '#FFD9D6', '#D9F3DF'];

export async function render(el) {
  const root = mount(el);
  revokePhotos();
  const [cats, all_, groups, items, lastBackup] = await Promise.all([
    all('categories'), all('products'), all('groups'), all('groupItems'), getMeta('lastBackup')]);
  if (!root.isConnected) return; // veralteter Render
  cats.sort((a, b) => a.order - b.order);
  const prods = all_.filter(p => !p.archived);
  const last = lastPurchase(groups, items);
  const recent = [...prods].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
  const catName = id => cats.find(c => c.id === id)?.name ?? 'Ohne Kategorie';
  const stat = (v, l) => h`<div><p style="margin:0;font-size:20px;font-weight:700">${v}</p><p class="muted" style="margin:0;font-size:12px">${l}</p></div>`;
  const sec = t => h`<h2 style="margin:0;font-size:20px;font-weight:700;letter-spacing:-.3px">${t}</h2>`;

  root.innerHTML = h`
    <div style="display:flex;justify-content:space-between;align-items:flex-end">
      <div><p class="muted" style="margin:0;font-weight:600">${longDate(new Date())}</p><h1 class="title" style="margin-top:2px">Meine Küche</h1></div>
      <div style="display:flex;gap:10px"><a href="#einstellungen" aria-label="Einstellungen" class="btn-round" style="background:#E3E3E8">${GEAR}</a>
      <button class="btn-round" aria-label="Produkt hinzufügen" data-act="add">${PLUS}</button></div>
    </div>
    ${!all_.length ? h`<div class="card" style="text-align:center;padding:28px 18px"><p style="margin:0 0 14px">Deine Küche ist noch leer.</p><button class="btn" data-act="add">Erstes Produkt hinzufügen</button></div>` : ''}
    ${needsBackup(lastBackup, all_.length) ? h`<div class="card" style="display:flex;align-items:center;gap:12px;justify-content:space-between"><span style="font-size:14px">${lastBackup ? 'Letzte Sicherung vor über 14 Tagen' : 'Noch keine Sicherung'}</span><a class="btn" href="#einstellungen" style="display:flex;align-items:center;text-decoration:none;flex:none">Jetzt sichern</a></div>` : ''}
    <div class="card" style="border-radius:22px;padding:20px;display:flex;flex-direction:column;gap:14px">
      <p class="muted" style="margin:0;font-weight:600">Warenwert in der Küche</p>
      <p style="margin:0;font-size:44px;font-weight:800;letter-spacing:-1.4px;line-height:1">${formatEUR(stockValue(prods))}</p>
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;border-top:1px solid var(--line);padding-top:14px">
        ${stat(prods.length, 'Produkte')}${stat(cats.length, 'Kategorien')}${stat(last === null ? '–' : formatEUR(last), 'Letzter Einkauf')}</div>
    </div>
    ${cats.length ? h`<div style="display:flex;flex-direction:column;gap:10px">${sec('Kategorien')}
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${cats.map((c, i) => {
        const ps = prods.filter(p => p.categoryId === c.id);
        return h`<a href="#vorrat-${c.id}" style="background:#fff;border-radius:18px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;color:inherit;text-decoration:none;min-height:44px">
          <span style="width:28px;height:28px;border-radius:9px;background:${TINTS[i % 4]}"></span>
          <span><b style="display:block;font-size:15px">${c.name}</b><span class="muted" style="font-size:12px">${ps.length} ${ps.length === 1 ? "Produkt" : "Produkte"} · ${formatEUR(stockValue(ps))}</span></span></a>`;
      })}</div></div>` : ''}
    ${recent.length ? h`<div style="display:flex;flex-direction:column;gap:10px">${sec('Zuletzt geändert')}
      <div class="list" style="padding:0 14px">${recent.map(p => h`<a href="#produkt-${p.id}" class="row" style="padding:12px 0;color:inherit;text-decoration:none">
        <span class="thumb">${p.photo ? h`<img src="${photoUrl(p.photo)}" alt="">` : p.name.trim().charAt(0).toUpperCase()}</span>
        <span style="flex:1;min-width:0"><b class="pname">${p.name}</b><span class="muted" style="font-size:12px">${catName(p.categoryId)}</span></span>
        <b style="font-size:15px">${qtyText(p)}</b></a>`)}</div></div>` : ''}`.toString();

  root.onclick = async e => {
    if (e.target.closest('[data-act=add]') && await openProductForm(null)) render(el);
  };
}
