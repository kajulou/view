import { calcExpr, formatNumber } from './logic.js';

const OP = /[+−×÷]/;
const SMALL = { cols: 5, gap: 6, r: 12, fs: 18, hh: 40, numBg: '#F2F2F7' };
const LARGE = { cols: 4, gap: 10, r: 20, fs: 26, hh: 68, numBg: '#fff' };

// Tasten: [Text, Label, Art, span-Spalten, span-Zeilen]
const KEYS = {
  small: [['7'], ['8'], ['9'], ['÷', 'Geteilt', 'op'], ['C', 'Löschen', 'clr'],
    ['4'], ['5'], ['6'], ['×', 'Mal', 'op'], ['⌫', 'Zurück', 'bk'],
    ['1'], ['2'], ['3'], ['−', 'Minus', 'op'], ['=', 'Ergebnis', 'eq', 1, 2],
    ['0', '0', 'num', 2], [',', 'Komma'], ['+', 'Plus', 'op']],
  large: [['C', 'Löschen', 'clr'], ['⌫', 'Zurück', 'bk'], ['÷', 'Geteilt', 'op'], ['×', 'Mal', 'op'],
    ['7'], ['8'], ['9'], ['−', 'Minus', 'op'],
    ['4'], ['5'], ['6'], ['+', 'Plus', 'op'],
    ['1'], ['2'], ['3'], ['=', 'Ergebnis', 'eq', 1, 2],
    ['0', '0', 'num', 2], [',', 'Komma']],
};
const COLORS = { op: ['#E8F1FF', '#007AFF'], clr: ['#FFE9E7', '#FF3B30'], bk: ['#E3E3E8', '#1C1C1E'], eq: ['#007AFF', '#fff'] };

/** Rechner in el: Anzeige + Tasten. size: "small" | "large". Wirft nie. */
export function calcPad(el, { size = 'small' } = {}) {
  const big = size === 'large', S = big ? LARGE : SMALL;
  let expr = '', res = null; // res: null | Zahl | 'err'
  const keyHtml = KEYS[big ? 'large' : 'small'].map(([t, label = t, kind = 'num', cs = 1, rs = 1]) => {
    const [bg, ink] = COLORS[kind] || [S.numBg, '#1C1C1E'];
    const h = rs * S.hh + (rs - 1) * S.gap;
    return `<button type="button" data-k="${t}" aria-label="${label}" style="border:0;border-radius:${S.r}px;font-size:${S.fs}px;font-weight:600;cursor:pointer;background:${bg};color:${ink};grid-column:span ${cs};grid-row:span ${rs};height:${h}px">${t}</button>`;
  }).join('');
  const grid = `<div style="display:grid;grid-template-columns:repeat(${S.cols},minmax(0,1fr));gap:${S.gap}px">${keyHtml}</div>`;
  el.innerHTML = big
    ? `<div style="flex:1;min-height:0;background:#fff;border-radius:22px;padding:20px;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-end;gap:6px;overflow:hidden;margin-bottom:14px"><p id="cx" style="margin:0;font-size:20px;color:#6E6E73;text-align:right;overflow-wrap:anywhere;min-height:24px"></p><p id="cs" style="margin:0;font-size:56px;font-weight:700;letter-spacing:-1.5px;line-height:1.05;text-align:right;overflow-wrap:anywhere"></p></div>${grid}`
    : `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:10px"><p style="margin:0;font-size:13px;font-weight:600;color:#6E6E73;flex:none">Rechner</p><p id="cs" style="margin:0;font-size:24px;font-weight:700;text-align:right;overflow-wrap:anywhere"></p></div>${grid}`;
  const cs = el.querySelector('#cs'), cx = el.querySelector('#cx');
  cs.setAttribute('aria-live', 'polite');

  const paint = () => {
    const shown = res === 'err' ? 'Fehler' : res !== null ? formatNumber(res) : expr || '0';
    if (big) { cx.textContent = res !== null ? expr + ' =' : ''; cs.textContent = shown; }
    else cs.textContent = res === 'err' ? 'Fehler' : res !== null ? '= ' + shown : shown;
  };
  const press = (k) => {
    if (k === 'C') { expr = ''; res = null; }
    else if (k === '⌫') { expr = res === null ? expr.slice(0, -1) : ''; res = null; }
    else if (k === '=') { if (expr && res === null) { expr = expr.replace(/,$/, ''); const r = calcExpr(expr); res = r === null ? 'err' : r; } }
    else {
      const op = OP.test(k);
      if (res !== null) { // nach "=": Operator setzt Ergebnis fort, Ziffer beginnt neu
        const cont = typeof res === 'number' && res >= 0 && /^[\d.]+$/.test(String(res)) ? String(res).replace('.', ',') : ''; // shortcut: negatives Ergebnis lässt sich nicht fortsetzen
        expr = op ? cont : ''; res = null;
      }
      if (op && (!expr || OP.test(expr.slice(-1)))) { /* kein Operator am Anfang/doppelt */ }
      else if (k === ',' && (/,\d*$/.test(expr) || (expr && OP.test(expr.slice(-1))) || !expr)) {
        if (!/,\d*$/.test(expr)) expr += '0,'; // Komma ohne Zahl davor: "0,"
      } else expr += k;
    }
    paint();
  };
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
  paint();
}
