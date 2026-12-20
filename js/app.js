import * as start from './screens/start.js';
import * as vorrat from './screens/vorrat.js';
import * as produkt from './screens/produkt.js';
import * as notizen from './screens/notizen.js';
import * as verlauf from './screens/verlauf.js';
import * as geld from './screens/geld.js';
import * as einkauf from './screens/einkauf.js';
import * as archiv from './screens/archiv.js';
import * as rechner from './screens/rechner.js';
import * as einstellungen from './screens/einstellungen.js';
import { persist } from './db.js';
import { showInstallHint } from './installhint.js';

// tab: Tab-Leiste anzeigen und diesen Tab markieren; ohne tab = Detailseite ohne Leiste.
const ROUTES = {
  start: { mod: start, tab: 'start' }, vorrat: { mod: vorrat, tab: 'vorrat' },
  verlauf: { mod: verlauf, tab: 'verlauf' }, notizen: { mod: notizen, tab: 'notizen' }, geld: { mod: geld, tab: 'geld' },
  produkt: { mod: produkt }, notiz: { mod: notizen }, einkauf: { mod: einkauf },
  archiv: { mod: archiv }, rechner: { mod: rechner }, einstellungen: { mod: einstellungen },
};
const TABS = [
  ['start', 'Übersicht', 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z'],
  ['vorrat', 'Vorrat', 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10'],
  ['verlauf', 'Verlauf', 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0'],
  ['notizen', 'Notizen', 'M6 3h9l4 4v14H6zM9 10h7M9 14h7M9 18h4'],
  ['geld', 'Geld', 'M17 6.5A6.5 6.5 0 1 0 17 17.5M4 10.5h9M4 13.5h9'],
];

const screenEl = document.getElementById('screen');
const tabbar = document.getElementById('tabbar');
tabbar.innerHTML = TABS.map(([k, label, d]) =>
  `<a href="#${k}" data-tab="${k}"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>${label}</a>`).join('');

function route() {
  const [, name, param] = /^#([a-z]+)(?:-(.+))?$/.exec(location.hash) || [];
  const r = Object.hasOwn(ROUTES, name) ? ROUTES[name] : null;
  if (!r) { location.replace('#start'); return; }
  tabbar.hidden = !r.tab;
  document.body.classList.toggle('has-tabs', !!r.tab);
  tabbar.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.tab === r.tab));
  screenEl.innerHTML = '';
  const fail = () => { screenEl.textContent = 'Fehler beim Laden. Bitte App neu öffnen.'; };
  try { Promise.resolve(r.mod.render(screenEl, param)).catch(fail); } catch { fail(); }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
route();
persist();
showInstallHint();

// Service Worker + Update-Hinweis
function showUpdateBanner(worker) {
  const b = document.createElement('div');
  b.className = 'update-banner'; b.setAttribute('role', 'status');
  b.innerHTML = '<span>Neue Version verfügbar</span><button type="button" class="btn">Aktualisieren</button>';
  b.querySelector('button').onclick = () => worker.postMessage({ type: 'skipWaiting' });
  document.body.append(b);
}
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    if (reg.waiting && hadController) showUpdateBanner(reg.waiting);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner(w);
      });
    });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded || !hadController) return; // Erstinstallation: kein Reload
    reloaded = true; location.reload();
  });
}
