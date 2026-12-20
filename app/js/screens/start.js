import { h } from '../ui.js';

export function render(el, param) {
  el.innerHTML = h`<h1 class="title">Übersicht</h1>`;
}
