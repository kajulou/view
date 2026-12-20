import { h } from '../ui.js';
import { calcPad } from '../calcpad.js';
import { mount } from './shared.js';

export function render(el) {
  const root = mount(el);
  root.innerHTML = h`<div style="display:flex;justify-content:space-between;align-items:center"><h1 style="margin:0;font-size:20px;font-weight:700">Taschenrechner</h1><a id="done" href="#geld" style="min-height:44px;display:flex;align-items:center;font-size:17px;font-weight:600;text-decoration:none">Fertig</a></div><div id="pad" style="display:flex;flex-direction:column;flex:1;min-height:calc(100dvh - 130px)"></div>`.toString();
  root.querySelector('#done').onclick = (e) => { if (history.length > 1) { e.preventDefault(); history.back(); } };
  calcPad(root.querySelector('#pad'), { size: 'large' });
}
