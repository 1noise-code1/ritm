/* Обёртка над Telegram WebApp. Вне Telegram (нет initData) ставит шим с тем же API. */

const LIGHT = {
  bg_color: '#ffffff', text_color: '#1d1b18', hint_color: '#8c857b', link_color: '#b06a35',
  button_color: '#C8834B', button_text_color: '#ffffff', secondary_bg_color: '#f4f0ea',
  header_bg_color: '#ffffff', accent_text_color: '#b06a35', section_bg_color: '#ffffff',
  section_header_text_color: '#8c857b', subtitle_text_color: '#8c857b', destructive_text_color: '#d0453b',
};
const DARK = {
  bg_color: '#1d1b19', text_color: '#f2eee8', hint_color: '#9b948a', link_color: '#e0a06b',
  button_color: '#C8834B', button_text_color: '#ffffff', secondary_bg_color: '#131211',
  header_bg_color: '#1d1b19', accent_text_color: '#e0a06b', section_bg_color: '#1d1b19',
  section_header_text_color: '#9b948a', subtitle_text_color: '#9b948a', destructive_text_color: '#ff6b61',
};
const ARROW = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';

/** Подгружает официальный скрипт, но не ждёт его дольше таймаута (в обычном браузере он ничего не даёт). */
export function loadTelegramScript(timeout = 1500) {
  return new Promise((resolve) => {
    if (window.Telegram?.WebApp) return resolve();
    const s = document.createElement('script');
    const done = () => resolve();
    s.src = 'https://telegram.org/js/telegram-web-app.js';
    s.onload = done; s.onerror = done;
    document.head.appendChild(s);
    setTimeout(done, timeout);
  });
}

export function initTelegram() {
  let tg = window.Telegram?.WebApp;
  if (!(tg && tg.initData)) tg = installShim();
  try { tg.ready(); tg.expand(); } catch { /* нет */ }
  return tg;
}

function applyTheme(params, scheme) {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(params)) root.style.setProperty('--tg-theme-' + k.replace(/_/g, '-'), v);
  root.dataset.scheme = scheme;
  root.style.colorScheme = scheme;
}

function installShim() {
  const qs = new URLSearchParams(location.search);
  const dark = qs.has('theme') ? qs.get('theme') === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  const scheme = dark ? 'dark' : 'light';
  const themeParams = { ...(dark ? DARK : LIGHT) };
  applyTheme(themeParams, scheme);
  document.documentElement.classList.add('tg-shim');

  const head = document.getElementById('tg-head');
  const mainBar = document.getElementById('tg-main');
  head.hidden = false;
  head.innerHTML = `<button class="shim-back" type="button" aria-label="Назад" hidden>${ARROW}</button><div class="shim-title">Кедр и Сталь</div><span class="shim-demo">Демо</span>`;
  const backEl = head.querySelector('.shim-back');
  mainBar.innerHTML = '<button type="button"><span class="mb-t"></span><i class="mb-spin"></i></button>';
  const mainEl = mainBar.firstElementChild;

  const hooks = (arr) => ({ on: (fn) => arr.push(fn), off: (fn) => { const i = arr.indexOf(fn); if (i >= 0) arr.splice(i, 1); } });

  const mbHandlers = [];
  const mbh = hooks(mbHandlers);
  const MainButton = {
    text: '', isVisible: false, isActive: true, isProgressVisible: false,
    setText(t) { this.text = t; mainEl.querySelector('.mb-t').textContent = t; return this; },
    setParams(p = {}) {
      if (p.text !== undefined) this.setText(p.text);
      if (p.color) mainEl.style.background = p.color;
      if (p.text_color) mainEl.style.color = p.text_color;
      if (p.is_active === false) this.disable(); else if (p.is_active) this.enable();
      if (p.is_visible === true) this.show(); else if (p.is_visible === false) this.hide();
      return this;
    },
    show() { this.isVisible = true; mainBar.hidden = false; return this; },
    hide() { this.isVisible = false; mainBar.hidden = true; return this; },
    enable() { this.isActive = true; mainEl.disabled = false; return this; },
    disable() { this.isActive = false; mainEl.disabled = true; return this; },
    showProgress() { this.isProgressVisible = true; mainEl.classList.add('busy'); return this; },
    hideProgress() { this.isProgressVisible = false; mainEl.classList.remove('busy'); return this; },
    onClick(fn) { mbh.on(fn); return this; },
    offClick(fn) { mbh.off(fn); return this; },
  };
  mainEl.addEventListener('click', () => { if (MainButton.isActive && !MainButton.isProgressVisible) [...mbHandlers].forEach((f) => f()); });

  const bbHandlers = [];
  const bbh = hooks(bbHandlers);
  const BackButton = {
    isVisible: false,
    show() { this.isVisible = true; backEl.hidden = false; return this; },
    hide() { this.isVisible = false; backEl.hidden = true; return this; },
    onClick(fn) { bbh.on(fn); return this; },
    offClick(fn) { bbh.off(fn); return this; },
  };
  backEl.addEventListener('click', () => [...bbHandlers].forEach((f) => f()));

  const vib = (ms) => { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); } catch { /* нет */ } };
  const HapticFeedback = {
    impactOccurred(style) { vib(style === 'heavy' ? 20 : 8); return this; },
    notificationOccurred(type) { vib(type === 'error' ? [20, 40, 20] : 14); return this; },
    selectionChanged() { vib(4); return this; },
  };

  function dialog(message, buttons) {
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.className = 'shim-modal';
      wrap.innerHTML = `<div class="shim-dlg" role="dialog" aria-modal="true"><p></p><div class="shim-btns"></div></div>`;
      wrap.querySelector('p').textContent = message;
      const box = wrap.querySelector('.shim-btns');
      for (const b of buttons) {
        const el = document.createElement('button');
        el.type = 'button'; el.textContent = b.text; el.dataset.id = b.id;
        if (b.primary) el.className = 'primary';
        el.addEventListener('click', () => { wrap.remove(); resolve(b.id); });
        box.appendChild(el);
      }
      document.getElementById('shell').appendChild(wrap);
    });
  }

  const evs = {};
  const WebApp = {
    initData: '', platform: 'shim', version: '7.0', colorScheme: scheme, themeParams,
    initDataUnsafe: { user: { id: 700000001, first_name: 'Алексей', username: 'alexey_demo', language_code: 'ru' } },
    isExpanded: true, viewportHeight: innerHeight, viewportStableHeight: innerHeight,
    ready() {}, expand() {}, close() {},
    setHeaderColor() {}, setBackgroundColor() {},
    onEvent(t, fn) { (evs[t] ||= []).push(fn); }, offEvent(t, fn) { evs[t] = (evs[t] || []).filter((f) => f !== fn); },
    MainButton, BackButton, HapticFeedback,
    showConfirm(message, cb) { dialog(message, [{ id: 'cancel', text: 'Отмена' }, { id: 'ok', text: 'Да', primary: true }]).then((id) => cb && cb(id === 'ok')); },
    showAlert(message, cb) { dialog(message, [{ id: 'ok', text: 'ОК', primary: true }]).then(() => cb && cb()); },
  };
  window.Telegram = { WebApp };
  return WebApp;
}
