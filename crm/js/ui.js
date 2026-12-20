// Общие UI-хелперы CRM: иконки, форматирование, оверлеи, тосты
import { STATUS_LABEL, initials } from './core.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const P = {
  dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-2.93 1.41-1.41m11.32-11.32 1.41-1.41M2 12h2m16 0h2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  panel: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>',
  tag: '<path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  menu: '<path d="M4 12h16M4 6h16M4 18h16"/>',
  trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  command: '<path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  percent: '<line x1="19" x2="5" y1="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  arrowup: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
};
export const icon = (n, s = 16, cls = '') => `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

export const badge = (kind, status) => `<span class="badge" data-s="${status}"><i></i>${esc(STATUS_LABEL[kind][status] || status)}</span>`;
export const avatar = (name, color, size = 28) => `<span class="av" style="--sz:${size}px;${color ? `--ac:${color}` : ''}" aria-hidden="true">${esc(initials(name))}</span>`;
export const mdot = (color) => `<span class="mdot" style="--mc:${color}"></span>`;
export const srcLabel = (src) => (src === 'telegram' ? `<span class="ico-src">${icon('send', 12)}Telegram</span>` : `<span class="ico-src">${icon('user', 12)}CRM</span>`);
export const empty = (ic, title, text = '', action = '') => `<div class="empty"><div class="ei">${icon(ic, 20)}</div><b>${esc(title)}</b><span>${esc(text)}</span>${action}</div>`;
export const skeleton = (n = 5, h = 44) => `<div style="display:grid;gap:8px;padding:12px">${Array.from({ length: n }, () => `<div class="sk" style="height:${h}px"></div>`).join('')}</div>`;
/** Текст сообщения бота: экранирование + переносы */
export const tgText = (t) => esc(t);

/* ───── оверлеи ───── */
const root = () => $('#overlay-root');
const stack = [];
function openOverlay(kind, html, { onMount, onClose, label } = {}) {
  const prevFocus = document.activeElement;
  const bd = document.createElement('div');
  bd.className = `backdrop ${kind}-bd`;
  bd.innerHTML = html;
  bd.setAttribute('role', 'dialog'); bd.setAttribute('aria-modal', 'true');
  if (label) bd.setAttribute('aria-label', label);
  root().appendChild(bd);
  requestAnimationFrame(() => bd.classList.add('in'));
  let closed = false;
  const api = {
    el: bd,
    close() {
      if (closed) return; closed = true;
      stack.splice(stack.indexOf(api), 1);
      bd.classList.remove('in');
      setTimeout(() => bd.remove(), 220);
      onClose?.();
      if (prevFocus && document.contains(prevFocus)) prevFocus.focus?.({ preventScroll: true });
    },
  };
  bd.addEventListener('pointerdown', (e) => { if (e.target === bd) api.close(); });
  bd.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) api.close(); });
  stack.push(api);
  onMount?.(bd, api);
  const panel = bd.querySelector('.drawer, .modal');
  if (panel) panel.tabIndex = -1;
  const f = kind === 'drawer' ? panel : (bd.querySelector('[autofocus], input, select, textarea, button:not([data-close])') || bd.querySelector('button'));
  f?.focus({ preventScroll: true });
  return api;
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length) { stack[stack.length - 1].close(); e.stopPropagation(); }
  if (e.key === 'Tab' && stack.length) {
    const el = stack[stack.length - 1].el;
    const f = [...el.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  }
}, true);
export const closeAll = () => [...stack].forEach((o) => o.close());
export function openModal({ title, body, footer = '', wide = false, onMount, onClose }) {
  return openOverlay('modal', `<div class="modal${wide ? ' wide' : ''}"><div class="ov-h"><h3>${esc(title)}</h3><button class="btn ghost icon sm" data-close aria-label="Закрыть">${icon('x')}</button></div><div class="ov-b">${body}</div>${footer ? `<div class="ov-f">${footer}</div>` : ''}</div>`, { onMount, onClose, label: title });
}
export function openDrawer({ title, body, footer = '', onMount, onClose, head = '' }) {
  return openOverlay('drawer', `<div class="drawer"><div class="ov-h"><h3>${esc(title)}</h3>${head}<button class="btn ghost icon sm" data-close aria-label="Закрыть">${icon('x')}</button></div><div class="ov-b" data-slot="body">${body}</div>${footer ? `<div class="ov-f" data-slot="footer">${footer}</div>` : ''}</div>`, { onMount, onClose, label: title });
}
export const openRaw = (html, opts) => openOverlay('modal', html, opts);
export function confirmDialog({ title, text, confirm = 'Подтвердить', danger = false }) {
  return new Promise((res) => {
    let done = false;
    const m = openModal({
      title, body: `<p style="margin:0;color:var(--muted)">${esc(text)}</p>`,
      footer: `<button class="btn" data-close>Отмена</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok autofocus>${esc(confirm)}</button>`,
      onMount: (el, api) => el.querySelector('[data-ok]').addEventListener('click', () => { done = true; res(true); api.close(); }),
      onClose: () => { if (!done) res(false); },
    });
    return m;
  });
}

/* ───── тосты ───── */
export function toast({ title, text = '', kind = 'info', icon: ic, action, ms = 6000 }) {
  const wrap = $('#toasts');
  while (wrap.children.length >= 4) wrap.firstChild.remove();
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = `<div class="ti">${icon(ic || (kind === 'error' ? 'alert' : kind === 'ok' ? 'check' : 'bell'), 16)}</div><div class="tb"><b>${esc(title)}</b>${text ? `<p>${esc(text)}</p>` : ''}${action ? `<div class="ta"><button class="btn sm">${esc(action.label)}</button></div>` : ''}</div><button class="btn ghost icon sm" aria-label="Закрыть">${icon('x', 14)}</button><i class="life" style="--d:${ms}ms"></i>`;
  const kill = () => { el.classList.add('out'); setTimeout(() => el.remove(), 220); };
  el.querySelector('.btn.ghost').onclick = kill;
  if (action) el.querySelector('.ta .btn').onclick = () => { action.run(); kill(); };
  wrap.appendChild(el);
  setTimeout(kill, ms);
  return kill;
}

export const debounce = (fn, ms = 120) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const pluralize = (n, f) => `${n} ${f[(n % 100 > 10 && n % 100 < 20) ? 2 : [2, 0, 1, 1, 1, 2][Math.min(n % 10, 5)]]}`;
