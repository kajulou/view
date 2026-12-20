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
