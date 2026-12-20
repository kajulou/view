import { h, sheet, toast } from '../ui.js';
import { formatEUR, formatNumber, basisLabel, unitLabel } from '../logic.js';

export const qtyText = p => `${formatNumber(p.qty, 3)} ${unitLabel(p.unit)}`;
export const priceLine = p => `${formatEUR(p.price)} ${basisLabel(p.unit).replace('pro', '/')}`;

let urls = [];
export const photoUrl = blob => { const u = URL.createObjectURL(blob); urls.push(u); return u; };
export const revokePhotos = () => { urls.forEach(URL.revokeObjectURL); urls = []; };

export const mount = el => { // eigener Container, damit Handler nicht am geteilten #screen hängen bleiben
  const r = document.createElement('div'); r.style.display = 'contents';
  el.replaceChildren(r); return r;
};

/** Sheet mit Eingabefeldern; onOk(werte) liefert Fehlertext oder nichts (dann schließt es). Enter sendet, Doppelsenden ist gesperrt. */
export function formSheet({ title, fields, okLabel, onOk }) {
  const raw = (t) => h([t]);
  const s = sheet(h`<h2 style="margin:0 0 12px;font-size:20px;font-weight:700;letter-spacing:-.3px">${title}</h2>
    <form novalidate><div class="fields">${fields.map((f) => h`<label>${f.label}<input name="${f.name}" value="${f.value || ''}" ${f.decimal ? raw('inputmode="decimal"') : ''} placeholder="${f.placeholder || ''}"></label>`)}</div>
    <p class="err" role="alert" hidden></p>
    <div class="form-btns"><button type="button" class="btn plain" data-x="0">Abbrechen</button><button type="submit" class="btn">${okLabel}</button></div></form>`);
  const form = s.el.querySelector('form'), ok = form.querySelector('[type=submit]');
  s.el.querySelector('input').focus();
  s.el.querySelector('[data-x="0"]').onclick = () => s.close();
  let busy = false;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    busy = true; ok.disabled = true;
    let err;
    try { err = await onOk(Object.fromEntries(fields.map((f) => [f.name, form.elements[f.name].value]))); }
    catch { err = 'Speichern fehlgeschlagen.'; toast(err); }
    const p = form.querySelector('.err');
    if (err) { p.textContent = err; p.hidden = false; busy = false; ok.disabled = false; } else s.close();
  };
}
