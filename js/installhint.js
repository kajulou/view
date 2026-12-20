import { getMeta, setMeta } from './db.js';

export async function showInstallHint() {
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  if (standalone || await getMeta('installHintSeen')) return;
  const o = document.createElement('div');
  o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
  o.style.cssText = 'position:fixed;inset:0;z-index:100;background:var(--bg,#F2F2F7);display:flex;flex-direction:column;justify-content:center;gap:16px;padding:32px;text-align:center';
  o.innerHTML = `<h1 style="margin:0;font-size:28px;font-weight:800">Zum Home-Bildschirm hinzufügen</h1>
    <p style="margin:0;line-height:1.5">In Safari auf das Teilen-Symbol tippen und „Zum Home-Bildschirm“ wählen.</p>
    <p style="margin:0;line-height:1.5;font-size:15px">Die Daten in Safari und in der Home-Bildschirm-App sind getrennt. Installiere die App deshalb zuerst, bevor du Daten einträgst.</p>
    <button type="button" class="btn" style="align-self:center">Trotzdem weiter</button>`;
  o.querySelector('button').onclick = () => { o.remove(); setMeta('installHintSeen', true).catch(() => {}); };
  document.body.append(o);
}
