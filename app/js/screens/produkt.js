import { h, sheet, toast, confirmDialog, holdRepeat } from '../ui.js';
import { all, get, put, del } from '../db.js';
import { parseDecimal, formatEUR, formatNumber, basisLabel, unitLabel, productValue, stepQty } from '../logic.js';
import { resizePhoto } from '../photo.js';
import { mount, photoUrl, revokePhotos, priceLine } from './shared.js';

const UNITS = ['g', 'kg', 'ml', 'l', 'stk'];
const numIn = n => String(n).replace('.', ','); // kein Tausenderpunkt, sonst liest parseDecimal falsch

/** Formular-Sheet für Neu/Bearbeiten. Liefert das gespeicherte Produkt oder null. */
export async function openProductForm(product, { categoryId = null } = {}) {
  const cats = (await all('categories')).sort((a, b) => a.order - b.order);
  const p = product || { name: '', categoryId, qty: 0, unit: 'g', price: 0, description: '', photo: null, archived: false };
  let unit = p.unit, photo = p.photo, prev = null;
  const s = sheet(h`<form novalidate>
    <h2 style="margin:0 0 12px;font-size:20px">${product ? 'Produkt bearbeiten' : 'Neues Produkt'}</h2>
    <div class="fields">
      <label>Name<input name="name" value="${p.name}" autocomplete="off" required></label>
      <div class="photo-row"><img class="thumb" alt="" hidden><button type="button" class="btn plain" data-act="photo">Foto wählen</button><button type="button" class="btn plain" data-act="nophoto" hidden>Entfernen</button><input type="file" accept="image/*" hidden></div>
      <label>Kategorie<select name="cat"><option value="">Ohne Kategorie</option>${cats.map(c => h`<option value="${c.id}" ${c.id === p.categoryId ? 'selected' : ''}>${c.name}</option>`)}<option value="__new">Neue Kategorie…</option></select></label>
      <label hidden data-newcat>Name der neuen Kategorie<input name="newcat" autocomplete="off"></label>
      <label>Menge<input name="qty" inputmode="decimal" value="${numIn(p.qty)}"></label>
      <div class="seg" role="group" aria-label="Einheit">${UNITS.map(u => h`<button type="button" data-unit="${u}">${unitLabel(u)}</button>`)}</div>
      <label><span data-plabel></span><input name="price" inputmode="decimal" value="${numIn(p.price)}"></label>
      <label><span data-mlabel></span><input name="myValue" inputmode="decimal" placeholder="optional" value="${p.myValue ? numIn(p.myValue) : ''}"></label>
      <label>Beschreibung<textarea name="description" rows="3">${p.description}</textarea></label>
    </div>
    <p class="err" role="alert" hidden></p>
    <div class="form-btns"><button type="button" class="btn plain" data-act="cancel">Abbrechen</button><button class="btn">Speichern</button></div>
  </form>`);
  const f = s.el.querySelector('form'), $ = q => f.querySelector(q);
  const err = $('.err'), img = $('.thumb'), file = $('[type=file]');
  const paintUnit = () => {
    f.querySelectorAll('[data-unit]').forEach(b => b.classList.toggle('on', b.dataset.unit === unit));
    $('[data-plabel]').textContent = `Preis ${basisLabel(unit)} (€)`;
    $('[data-mlabel]').textContent = `Mein Wert ${basisLabel(unit)} (€)`;
  };
  const paintPhoto = () => {
    if (prev) URL.revokeObjectURL(prev);
    prev = photo ? URL.createObjectURL(photo) : null;
    if (prev) img.src = prev;
    img.hidden = $('[data-act=nophoto]').hidden = !photo;
  };
  paintUnit(); paintPhoto();
  return new Promise(resolve => {
    const finish = v => { if (prev) URL.revokeObjectURL(prev); s.close(); resolve(v); };
    s.el.parentElement.addEventListener('click', e => { if (e.target === e.currentTarget) finish(null); });
    f.addEventListener('click', e => {
      const u = e.target.closest('[data-unit]'), a = e.target.closest('[data-act]')?.dataset.act;
      if (u) { unit = u.dataset.unit; paintUnit(); }
      if (a === 'cancel') finish(null);
      if (a === 'photo') file.click();
      if (a === 'nophoto') { photo = null; paintPhoto(); }
    });
    $('[name=cat]').addEventListener('change', e => { $('[data-newcat]').hidden = e.target.value !== '__new'; });
    file.addEventListener('change', async () => {
      const fl = file.files[0]; file.value = '';
      if (!fl) return;
      try { photo = await resizePhoto(fl); paintPhoto(); }
      catch { toast('Das Foto konnte nicht gelesen werden.'); }
    });
    let busy = false;
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const name = f.name.value.trim(), qty = parseDecimal(f.qty.value), price = parseDecimal(f.price.value);
      const myValue = f.myValue.value.trim() ? parseDecimal(f.myValue.value) : 0;
      const newName = f.cat.value === '__new' ? f.newcat.value.trim() : null;
      const bad = !name ? 'Bitte einen Namen eingeben.' : qty === null ? 'Menge: bitte eine Zahl eingeben.'
        : price === null ? 'Preis: bitte eine Zahl eingeben.' : myValue === null ? 'Mein Wert: bitte eine Zahl eingeben.' : newName === '' ? 'Bitte einen Namen für die neue Kategorie eingeben.' : '';
      err.hidden = !bad; err.textContent = bad;
      if (bad || busy) return;
      busy = true;
      try {
        let categoryId = f.cat.value || null;
        if (newName) {
          categoryId = crypto.randomUUID();
          await put('categories', { id: categoryId, name: newName, order: cats.length ? Math.max(...cats.map(c => c.order)) + 1 : 0 });
        }
        finish(await put('products', { ...p, id: p.id || crypto.randomUUID(), name, categoryId, qty, unit, price, myValue, description: f.description.value.trim(), photo }));
      } catch { err.textContent = 'Speichern fehlgeschlagen.'; err.hidden = false; busy = false; }
    });
  });
}

export async function render(el, id) {
  revokePhotos();
  const root = mount(el);
  const p = await get('products', id);
  if (!root.isConnected) return;
  if (!p) { location.replace('#vorrat'); return; }
  const cat = p.categoryId && (await all('categories')).find(c => c.id === p.categoryId);
  if (!root.isConnected) return;
  const rows = [['Einheit', unitLabel(p.unit)], ['Preis', priceLine(p)]];
  if (p.myValue) rows.push(['Mein Wert', priceLine({ ...p, price: p.myValue })]);
  root.innerHTML = h`
    <div class="hero">${p.photo ? h`<img src="${photoUrl(p.photo)}" alt="">` : h`<span>Kein Foto</span>`}
      <a class="hero-btn" href="#vorrat" aria-label="Zurück" style="left:16px;width:44px;justify-content:center"><svg width="10" height="18" viewBox="0 0 10 18" aria-hidden="true"><path d="M8.5 1.5L1.5 9l7 7.5" fill="none" stroke="#1C1C1E" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
      <button class="hero-btn" data-act="edit" style="right:16px;padding:0 16px">Bearbeiten</button></div>
    <div style="display:flex;flex-direction:column;gap:6px"><h1 class="title" style="font-size:28px">${p.name}</h1>
      <span class="pill">${cat ? cat.name : 'Ohne Kategorie'}</span>${p.archived ? h`<span class="pill" style="background:#FFE7C7">Archiviert</span>` : ''}</div>
    <div class="card" style="display:flex;align-items:center;justify-content:space-between;padding:16px 18px">
      <div style="flex:1;min-width:0"><div class="muted" style="font-weight:600">Menge</div><div data-qtybox><button data-act="qty" aria-label="Menge eintippen" style="border:0;background:none;padding:0;color:inherit;font:inherit;font-size:34px;font-weight:800;letter-spacing:-1px;cursor:text"><span data-qty>${formatNumber(p.qty, 3)}</span> <span style="font-size:20px;color:var(--muted)">${unitLabel(p.unit)}</span></button></div></div>
      <div style="display:flex;gap:8px"><button class="btn-round" aria-label="Weniger" data-step="-1" style="background:var(--bg);color:var(--accent);font-size:22px">−</button><button class="btn-round" aria-label="Mehr" data-step="1" style="font-size:22px">+</button></div></div>
    <div class="list" style="padding:0 18px">${rows.map(([k, v]) => h`<div class="row" style="padding:0;height:48px;justify-content:space-between"><span>${k}</span><span class="muted" style="font-size:16px">${v}</span></div>`)}
      <div class="row" style="padding:0;height:48px;justify-content:space-between"><span>Wert</span><b>${formatEUR(productValue(p))}</b></div></div>
    ${p.description ? h`<div class="card"><div class="muted" style="font-weight:600">Beschreibung</div><p style="margin:4px 0 0;font-size:15px;line-height:1.45;white-space:pre-wrap">${p.description}</p></div>` : ''}
    <div style="display:flex;gap:10px"><button class="btn plain" data-act="archive" style="flex:1;color:var(--archive)">${p.archived ? 'Wiederherstellen' : 'Archivieren'}</button><button class="btn plain" data-act="delete" style="flex:1;color:var(--danger)">Löschen</button></div>`;
  holdRepeat(root, '[data-step]', (b, lv) => {
    p.qty = stepQty(p.qty, p.unit, +b.dataset.step, lv);
    root.querySelector('[data-qty]').textContent = formatNumber(p.qty, 3);
  }, async () => { await put('products', p); if (root.isConnected) render(el, id); });
  root.onclick = async e => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'qty') {
      const box = root.querySelector('[data-qtybox]');
      box.innerHTML = h`<input inputmode="decimal" enterkeyhint="done" aria-label="Menge" value="${numIn(p.qty)}" style="width:100%;font-size:30px;font-weight:800;border:0;border-radius:10px;background:var(--bg);padding:2px 8px">`.toString();
      const inp = box.querySelector('input'); inp.focus(); inp.select();
      const orig = p.qty;
      const save = q => { p.qty = q; return put('products', p).catch(() => toast('Speichern fehlgeschlagen.')); };
      inp.onkeydown = ev => { if (ev.key === 'Enter') inp.blur(); };
      // iOS feuert beim Tippen auf die Tab-Leiste kein blur – deshalb schon bei jeder Eingabe speichern.
      inp.oninput = () => { const v = parseDecimal(inp.value); if (v !== null) save(Math.round(v * 1000) / 1000); };
      inp.onblur = async () => {
        inp.onblur = null;
        if (parseDecimal(inp.value) === null) { await save(orig); toast('Bitte eine Zahl eingeben.'); }
        if (root.isConnected) render(el, id); // nach Tab-Wechsel nicht den neuen Screen überschreiben
      };
    }
    if (a === 'edit' && await openProductForm(p)) render(el, id);
    if (a === 'archive') { p.archived = !p.archived; await put('products', p); toast(p.archived ? 'Archiviert' : 'Wiederhergestellt'); location.hash = '#vorrat'; }
    if (a === 'delete' && await confirmDialog({ title: `„${p.name}“ löschen?`, text: 'Das kann nicht rückgängig gemacht werden.', okLabel: 'Löschen', danger: true })) {
      await del('products', id); location.hash = '#vorrat';
    }
  };
}
