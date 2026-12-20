// Gemeinsame UI-Bausteine. Kein DOM-Zugriff auf Modulebene (in Node importierbar).
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ESC[c]);
const part = v => v instanceof Html ? v.s : Array.isArray(v) ? v.map(part).join('') : esc(v);

/** Tagged Template: escaped Interpolationen; h-Ergebnisse (auch in Arrays) bleiben roh. */
export function h(strings, ...vals) {
  return new Html(strings.reduce((o, s, i) => o + s + (i < vals.length ? part(vals[i]) : ''), ''));
}

const ICON = {
  archive: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
  delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
};
const LABEL = { archive: 'Archiv', delete: 'Löschen' };
const W = 74;

/** Zeile mit Wisch-Aktionen. innerHtml ist HTML (h-Ergebnis oder String). */
export function swipeRow(innerHtml, { id, kind, actions = ['archive', 'delete'] } = {}) {
  const btns = actions.map(a => h`<button type="button" data-swipe-action="${a}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[a]}"/></svg>${LABEL[a]}</button>`);
  return new Html(`<div class="swipe" data-id="${esc(id)}" data-kind="${esc(kind)}" data-w="${actions.length * W}"><div class="swipe-actions">${part(btns)}</div><div class="swipe-front">${part(innerHtml)}</div></div>`);
}

let openRow = null, globalBound = false;
const setX = (front, x) => { front.style.transform = x ? `translateX(${-x}px)` : ''; };
function close(row) { if (!row) return; setX(row.querySelector('.swipe-front'), 0); if (openRow === row) openRow = null; }
function open(row) {
  if (openRow && openRow !== row) close(openRow);
  setX(row.querySelector('.swipe-front'), +row.dataset.w); openRow = row;
}

/** Verdrahtet alle .swipe-Zeilen unter root (Event-Delegation, mehrfach aufrufbar). */
export function initSwipe(root, onAction) {
  root._swipeCb = onAction;
  if (root._swipeBound) return;
  root._swipeBound = true;
  if (!globalBound) {
    globalBound = true;
    document.addEventListener('pointerdown', e => { if (openRow && !openRow.contains(e.target)) close(openRow); }, true);
  }
  let st = null, justDragged = false;
  root.addEventListener('pointerdown', e => {
    const front = e.target.closest('.swipe-front'); if (!front || e.button > 0) return;
    const row = front.parentElement;
    st = { front, row, x: e.clientX, y: e.clientY, start: openRow === row ? +row.dataset.w : 0, drag: false, cur: 0 };
  });
  root.addEventListener('pointermove', e => {
    if (!st) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.drag) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      st.drag = true; st.front.classList.add('drag');
      if (openRow && openRow !== st.row) close(openRow);
      st.front.setPointerCapture?.(e.pointerId);
    }
    st.cur = Math.max(0, Math.min(+st.row.dataset.w, st.start - dx));
    setX(st.front, st.cur);
  });
  const end = () => {
    if (!st) return;
    const s = st; st = null;
    if (!s.drag) return;
    s.front.classList.remove('drag');
    justDragged = true; setTimeout(() => { justDragged = false; }, 0);
    (s.cur > +s.row.dataset.w / 2 ? open : close)(s.row);
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('click', e => {
    const front = e.target.closest('.swipe-front');
    if (front) { // Klick nach Wisch oder auf geöffnete Zeile: nur schließen/schlucken
      const row = front.parentElement;
      if (justDragged || openRow === row) { e.preventDefault(); e.stopPropagation(); if (!justDragged) close(row); }
      return;
    }
    const btn = e.target.closest('[data-swipe-action]'); if (!btn) return;
    const row = btn.closest('.swipe');
    close(row);
    root._swipeCb?.(row.dataset.kind, row.dataset.id, btn.dataset.swipeAction);
  }, true);
}

function overlay(cls, inner) {
  const el = document.createElement('div');
  el.className = `overlay ${cls}`;
  el.append(inner);
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  return el;
}
const dismiss = el => { el.classList.remove('in'); setTimeout(() => el.remove(), 250); };

/** Gedrückt halten auf sel: tick(btn, level) sofort, dann immer schneller (level 0..3 = gröbere Schritte); done(btn) beim Loslassen. */
export function holdRepeat(root, sel, tick, done) {
  let t = null, btn = null, x = 0, y = 0;
  const stop = () => { if (!btn) return; clearTimeout(t); const b = btn; btn = null; done(b); };
  root.addEventListener('pointerdown', e => {
    const b = e.target.closest(sel); if (!b || e.button > 0) return;
    e.preventDefault(); stop(); btn = b; x = e.clientX; y = e.clientY;
    let n = 0;
    const run = () => {
      tick(b, n < 6 ? 0 : n < 12 ? 1 : n < 20 ? 2 : 3);
      t = setTimeout(run, n++ ? Math.max(40, 300 * 0.9 ** n) : 450);
    };
    run();
  });
  root.addEventListener('pointermove', e => { if (btn && Math.hypot(e.clientX - x, e.clientY - y) > 12) stop(); });
  root.addEventListener('pointerup', stop);
  root.addEventListener('pointercancel', stop);
  root.addEventListener('contextmenu', e => { if (e.target.closest(sel)) e.preventDefault(); });
  // Tastatur (Enter/Leertaste) löst nur click aus: ein Schritt
  root.addEventListener('click', e => { const b = e.target.closest(sel); if (b && e.detail === 0) { tick(b, 0); done(b); } });
}

export function confirmDialog({ title, text = '', okLabel = 'OK', danger = false }) {
  return new Promise(resolve => {
    const d = document.createElement('div');
    d.className = 'dialog'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-modal', 'true');
    d.innerHTML = h`<h2>${title}</h2><p>${text}</p><div class="btns"><button type="button" data-v="0">Abbrechen</button><button type="button" data-v="1" class="${danger ? 'danger' : ''}">${okLabel}</button></div>`;
    const el = overlay('center', d);
    const done = v => { dismiss(el); resolve(v); };
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (b) done(b.dataset.v === '1'); });
    el.addEventListener('click', e => { if (e.target === el) done(false); });
  });
}

export function sheet(html) {
  const s = document.createElement('div');
  s.className = 'sheet'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true');
  s.innerHTML = `<div class="grabber"></div>${part(html)}`;
  const el = overlay('bottom', s);
  const api = { el: s, close: () => dismiss(el) };
  el.addEventListener('click', e => { if (e.target === el) api.close(); });
  return api;
}

let toastTimer;
export function toast(text) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2500);
}
