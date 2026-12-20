import { h, swipeRow, initSwipe, confirmDialog, sheet, toast, holdRepeat } from '../ui.js';
import { all, put, del, deleteCategory } from '../db.js';
import { formatEUR, stockValue, stepQty } from '../logic.js';
import { openProductForm } from './produkt.js';
import { qtyText, priceLine, photoUrl, revokePhotos, mount } from './shared.js';

const ARCH = 'M3 4h18v4H3zM5 8v12h14V8M10 12h4';
const PLUS = h`<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M3 10h14" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>`;

export async function render(el, param) {
  const root = mount(el);
  let q = '', filter = param || null, cats = [], prods = [];
  const load = async () => {
    cats = (await all('categories')).sort((a, b) => a.order - b.order);
    prods = (await all('products')).filter(p => !p.archived).map(p => cats.some(c => c.id === p.categoryId) ? p : { ...p, categoryId: null }); // Waise = Ohne Kategorie
    if (filter && !cats.some(c => c.id === filter)) filter = null;
  };

  const row = p => swipeRow(h`
    <a class="pinfo" href="#produkt-${p.id}">
      <span class="thumb">${p.photo ? h`<img src="${photoUrl(p.photo)}" alt="">` : p.name.trim().charAt(0).toUpperCase()}</span>
      <span style="flex:1;min-width:0"><b class="pname">${p.name}</b><span class="muted" style="display:block;font-size:12px">${priceLine(p)}</span></span>
    </a>
    <div class="stepper"><button aria-label="Weniger" data-step="-1" data-id="${p.id}">−</button><span>${qtyText(p)}</span><button aria-label="Mehr" data-step="1" data-id="${p.id}">+</button></div>`,
    { id: p.id, kind: 'product' });

  const paint = () => {
    if (!root.isConnected) return; // veralteter Render darf den aktuellen Screen nicht anfassen
    revokePhotos();
    const needle = q.trim().toLowerCase();
    const shown = prods.filter(p => (!filter || p.categoryId === filter) &&
      (!needle || (p.name + ' ' + (p.description || '')).toLowerCase().includes(needle)));
    const groups = [...cats, { id: null, name: 'Ohne Kategorie' }].map(c => ({
      c, items: shown.filter(p => (p.categoryId || null) === c.id).sort((a, b) => a.name.localeCompare(b.name, 'de')),
    })).filter(g => g.items.length);
    root.querySelector('#chips').innerHTML = h`${[{ id: null, name: 'Alle' }, ...cats].map(c =>
      h`<button class="chip ${c.id === filter ? 'on' : ''}" data-chip="${c.id ?? ''}">${c.name}</button>`)}`;
    root.querySelector('#list').innerHTML = !prods.length ? h`<div class="card" style="text-align:center;padding:28px 18px"><p style="margin:0 0 14px">Noch nichts im Vorrat.</p><button class="btn" data-act="add">Erstes Produkt hinzufügen</button></div>`
      : !groups.length ? h`<p class="muted" style="text-align:center">Nichts gefunden.</p>`
      : groups.map(g => h`<section style="display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;justify-content:space-between;align-items:baseline;padding:0 4px"><h2 style="margin:0;font-size:20px;font-weight:700;letter-spacing:-.3px">${g.c.name}</h2>
          <span class="muted">${g.items.length} · ${formatEUR(stockValue(g.items))}</span></div>
          <div class="list">${g.items.map(row)}</div></section>`);
  };

  const manageCats = () => {
    const s = sheet(h``);
    const paintCats = () => {
      s.el.innerHTML = h`<div class="grabber"></div><h2 style="margin:0 0 12px;font-size:20px">Kategorien</h2>
        <div class="list">${cats.map(c => h`<div class="row"><input class="catname" value="${c.name}" data-id="${c.id}" aria-label="Name"><button class="btn plain" data-delcat="${c.id}" style="color:var(--danger)">Löschen</button></div>`)}</div>
        <form class="row" style="margin-top:12px;padding:0;border:0"><input name="n" placeholder="Neue Kategorie" aria-label="Neue Kategorie" class="catname"><button class="btn">Hinzufügen</button></form>
        <button class="btn plain" data-close style="width:100%;margin-top:12px">Fertig</button>`;
    };
    const refresh = async () => { await load(); paintCats(); paint(); };
    paintCats();
    s.el.addEventListener('change', async e => {
      const c = cats.find(c => c.id === e.target.dataset.id), n = e.target.value.trim();
      if (!c) return;
      // Sheet nicht neu zeichnen: sonst schließt iOS beim blur→change die Tastatur
      if (n) { await put('categories', { ...c, name: n }); c.name = n; paint(); }
      else { toast('Der Name darf nicht leer sein.'); e.target.value = c.name; }
    });
    s.el.addEventListener('submit', async e => {
      e.preventDefault();
      const n = e.target.n.value.trim();
      if (n) await put('categories', { id: crypto.randomUUID(), name: n, order: cats.length ? Math.max(...cats.map(c => c.order)) + 1 : 0 });
      refresh();
    });
    s.el.addEventListener('click', async e => {
      if (e.target.closest('[data-close]')) s.close();
      const id = e.target.closest('[data-delcat]')?.dataset.delcat, c = cats.find(c => c.id === id);
      if (c && await confirmDialog({ title: `„${c.name}“ löschen?`, text: 'Die Produkte darin landen unter „Ohne Kategorie“.', okLabel: 'Löschen', danger: true })) {
        await deleteCategory(id); refresh();
      }
    });
  };

  const add = async () => { if (await openProductForm(null, { categoryId: filter })) { await load(); paint(); } };

  root.innerHTML = h`
    <div style="display:flex;justify-content:space-between;align-items:center"><h1 class="title">Vorrat</h1>
      <div style="display:flex;gap:10px"><a href="#archiv-produkte" aria-label="Archiv" class="btn-round" style="background:#E3E3E8"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1C1C1E" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ARCH}"/></svg></a>
      <button class="btn-round" aria-label="Produkt hinzufügen" data-act="add">${PLUS}</button></div></div>
    <label class="search"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#6E6E73" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="5"/><path d="M11 11l3.5 3.5"/></svg><input type="search" placeholder="Produkt suchen" aria-label="Produkt suchen"></label>
    <div id="chips" class="chips"></div><div id="list" style="display:flex;flex-direction:column;gap:14px"></div>
    <button class="btn plain" data-act="cats" style="align-self:center">Kategorien bearbeiten</button>`.toString();

  root.querySelector('input').addEventListener('input', e => { q = e.target.value; paint(); });
  initSwipe(root, async (kind, id, action) => {
    const p = prods.find(p => p.id === id); if (!p) return;
    if (action === 'archive') { p.archived = true; await put('products', p); toast(`„${p.name}“ archiviert`); }
    else if (await confirmDialog({ title: `„${p.name}“ löschen?`, text: 'Das kann nicht rückgängig gemacht werden.', okLabel: 'Löschen', danger: true })) await del('products', id);
    else return;
    await load(); paint();
  });
  holdRepeat(root, '[data-step]', (b, lv) => {
    const p = prods.find(p => p.id === b.dataset.id); if (!p) return;
    p.qty = stepQty(p.qty, p.unit, +b.dataset.step, lv);
    b.parentElement.querySelector('span').textContent = qtyText(p);
  }, async b => {
    const p = prods.find(p => p.id === b.dataset.id); if (!p) return;
    await put('products', p); if (root.isConnected) paint();
  });
  root.addEventListener('click', async e => {
    const chip = e.target.closest('[data-chip]'), a = e.target.closest('[data-act]')?.dataset.act;
    if (chip) { filter = chip.dataset.chip || null; paint(); }
    if (a === 'add') add();
    if (a === 'cats') manageCats();
  });
  await load(); paint();
}
