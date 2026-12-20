import { store, snap, go, client, svcTitle, isEmbed, flash, applyFlash, orderSummary } from './app.js';
import { $, $$, esc, icon, toast, openModal, openRaw, confirmDialog, empty, avatar } from './ui.js';
import { openBookingDrawer, openBookingForm, openOrderDrawer } from './components.js';
import * as dashboard from './views/dashboard.js';
import * as calendar from './views/calendar.js';
import * as bookings from './views/bookings.js';
import * as orders from './views/orders.js';
import * as clients from './views/clients.js';
import * as catalog from './views/catalog.js';
import * as masters from './views/masters.js';
import * as broadcasts from './views/broadcasts.js';
import * as botlog from './views/botlog.js';
import { fmtDate, fmtTime, fmtMoney, fmtDateShort, relDay } from './core.js';

const NAV = [
  ['dashboard', 'Сводка', 'dashboard', dashboard], ['calendar', 'Календарь', 'calendar', calendar], ['bookings', 'Записи', 'list', bookings], ['orders', 'Заказы', 'bag', orders],
  ['clients', 'Клиенты', 'users', clients], ['catalog', 'Каталог', 'package', catalog], ['masters', 'Мастера', 'scissors', masters], ['broadcasts', 'Рассылки', 'send', broadcasts], ['botlog', 'Лог бота', 'message', botlog],
];
const VIEWS = Object.fromEntries(NAV.map(([id, , , v]) => [id, v]));
const MOBILE_MAIN = ['dashboard', 'calendar', 'bookings', 'clients'];
let unseenBot = 0, cleanup = null, current = null;

document.body.classList.toggle('embed', isEmbed);
if (!isEmbed && localStorage.getItem('ritm:crm:collapsed') === '1') document.body.setAttribute('data-collapsed', '');

/* ───── каркас ───── */
function buildChrome() {
  $('#sidebar').innerHTML = `<div class="brand"><span class="brand-mark">Р<i></i></span><span class="bn"><b>Ритм<i></i></b><small>Кедр и Сталь</small></span></div>
  <nav class="nav" aria-label="Разделы">${NAV.map(([id, label, ic]) => `<a href="#/${id}" data-nav="${id}" title="${label}">${icon(ic)}<span>${label}</span><i class="cnt${id === 'botlog' ? ' soft' : ''}" data-cnt="${id}"></i></a>`).join('')}</nav>
  <div class="sb-foot"><button class="nav-btn" data-act="collapse" title="Свернуть меню">${icon('panel')}<span class="lbl">Свернуть</span></button></div>`;
  $('#topbar').innerHTML = `<h1 id="page-title">Сводка</h1><span class="demo-chip" title="Все данные вымышленные: барбершоп «Кедр и Сталь» — демо-клиент"><i></i><span class="lbl-long">Демо-данные</span></span><span class="grow"></span>
  <button class="search-btn" data-act="palette" aria-label="Поиск и команды">${icon('search', 14)}<span>Поиск и команды</span><kbd>⌘K</kbd></button>
  <button class="btn ghost icon" data-act="theme" aria-label="Сменить тему" title="Сменить тему"></button>
  <button class="btn sm" data-act="reset" title="Сбросить демо к исходным данным">${icon('refresh', 14)}<span class="hide-m">Сбросить демо</span></button>`;
  $('#bottombar').innerHTML = `${NAV.filter(([id]) => MOBILE_MAIN.includes(id)).map(([id, l, ic]) => `<a href="#/${id}" data-nav="${id}">${icon(ic, 20)}<span>${l}</span><i class="cnt" data-cnt="${id}"></i></a>`).join('')}<button data-act="more">${icon('menu', 20)}<span>Ещё</span></button>`;
  setTheme(document.documentElement.getAttribute('data-theme'));
}
function setTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  localStorage.setItem('ritm:theme', t);
  $('[data-act=theme]').innerHTML = icon(t === 'dark' ? 'sun' : 'moon');
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#0C0C0B' : '#F3F0E8');
}
const toggleTheme = () => setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
async function resetDemo() {
  if (store.kind !== 'demo') return toast({ title: 'Сброс недоступен', text: 'Подключён реальный сервер.', kind: 'error' });
  if (await confirmDialog({ title: 'Сбросить демо?', text: 'Все изменения будут удалены, данные вернутся к исходным. Откроется чистое демо во всех вкладках.', confirm: 'Сбросить', danger: true })) { await store.reset(); toast({ title: 'Демо сброшено', text: 'Данные восстановлены.', kind: 'ok', ms: 3000 }); }
}
function openMore() {
  const rest = NAV.filter(([id]) => !MOBILE_MAIN.includes(id));
  const m = openModal({ title: 'Разделы', body: `<div class="list">${rest.map(([id, l, ic]) => `<a class="li" href="#/${id}" data-close style="padding:12px 4px">${icon(ic)}<span class="grow">${l}</span></a>`).join('')}</div><div class="divider"></div><div class="actions"><button class="btn" data-act="theme" data-close>Сменить тему</button><button class="btn" data-act="reset" data-close>Сбросить демо</button></div>` });
  return m;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const k = a.dataset.act;
  if (k === 'theme') toggleTheme();
  else if (k === 'reset') resetDemo();
  else if (k === 'palette') openPalette();
  else if (k === 'more') openMore();
  else if (k === 'collapse') { const c = document.body.toggleAttribute('data-collapsed'); localStorage.setItem('ritm:crm:collapsed', c ? '1' : '0'); }
});

function updateCounts() {
  const S = snap();
  const c = { bookings: S.bookings.filter((b) => b.status === 'new').length, orders: S.orders.filter((o) => o.status === 'new').length, botlog: unseenBot };
  $$('[data-cnt]').forEach((el) => { el.textContent = c[el.dataset.cnt] || ''; });
}

/* ───── роутер ───── */
function parseHash() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const route = (path || 'dashboard').split('/');
  return { route, params: new URLSearchParams(qs || '') };
}
const keepScroll = (root) => Object.fromEntries($$('[data-keep-scroll]', root).map((el) => [el.dataset.keepScroll, [el.scrollTop, el.scrollLeft]]));
const restoreScroll = (root, s) => $$('[data-keep-scroll]', root).forEach((el) => { const v = s[el.dataset.keepScroll]; if (v) { el.scrollTop = v[0]; el.scrollLeft = v[1]; } });

function renderView(first = false) {
  const { route, params } = parseHash();
  const id = VIEWS[route[0]] ? route[0] : 'dashboard';
  const view = VIEWS[id];
  const content = $('#content');
  const saved = !first && current?.id === id && current.route[1] === route[1] ? keepScroll(content) : {};
  const sTop = !first && current?.id === id ? content.scrollTop : 0;
  cleanup?.(); cleanup = null;
  content.classList.toggle('fill', id === 'calendar');
  content.innerHTML = view.render(null, params, route);
  const root = content.firstElementChild;
  root.__rerender = () => renderView();
  cleanup = view.mount?.(root, null, params, route) || null;
  restoreScroll(content, saved);
  if (sTop) content.scrollTop = sTop;
  view.afterRender?.(root);
  current = { id, route, root, view };
  $('#page-title').textContent = route[1] && id === 'clients' ? client(route[1])?.name || 'Клиент' : view.title;
  document.title = `${view.title} · Ритм CRM`;
  $$('[data-nav]').forEach((a) => (a.dataset.nav === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (id === 'botlog') { unseenBot = 0; updateCounts(); }
  applyFlash(content);
  if (!first && sTop === 0 && current.id !== id) content.scrollTop = 0;
}
window.addEventListener('hashchange', () => { current = null; renderView(true); $('#content').scrollTop = 0; });

/* ───── живые события ───── */
let raf = 0;
function scheduleRefresh() {
  if (raf) return;
  raf = setTimeout(() => {
    raf = 0;
    if (calendar.isDragging()) return setTimeout(scheduleRefresh, 400);
    if (!current) return;
    if (current.root.__refresh) { current.root.__refresh(); applyFlash(current.root); } else renderView();
  }, 16);
}
const mine = (e) => (e.origin ? e.origin === store.adapter.origin : e.source === 'crm');
function liveNotify(e) {
  const p = e.payload;
  if (e.type === 'booking.created') {
    flash(p.id);
    const fromTg = p.source === 'telegram';
    toast({ title: fromTg ? 'Новая запись из Telegram' : 'Новая запись', text: `${client(p.clientId)?.name} · ${svcTitle(p)} · ${fmtDateShort(p.start)}, ${fmtTime(p.start)}`, icon: fromTg ? 'send' : 'calendar', action: { label: 'Открыть', run: () => openBookingDrawer(p.id) } });
  } else if (e.type === 'booking.updated' && e.prev && e.prev.status !== p.status) {
    flash(p.id);
    const byClient = p.status === 'cancelled' && e.source !== 'crm';
    toast({ title: byClient ? 'Клиент отменил запись' : 'Статус записи изменён', text: `${client(p.clientId)?.name} · ${fmtTime(p.start)} → ${{ new: 'новая', confirmed: 'подтверждена', done: 'выполнена', cancelled: 'отменена', no_show: 'не пришёл' }[p.status]}`, icon: byClient ? 'alert' : 'check', kind: byClient ? 'error' : 'info', action: { label: 'Открыть', run: () => openBookingDrawer(p.id) } });
  } else if (e.type === 'booking.updated' && e.prev && (e.prev.start !== p.start || e.prev.masterId !== p.masterId)) {
    flash(p.id);
    toast({ title: 'Запись перенесена', text: `${client(p.clientId)?.name} → ${fmtDateShort(p.start)}, ${fmtTime(p.start)}`, icon: 'calendar' });
  } else if (e.type === 'order.created') {
    flash(p.id);
    toast({ title: e.source === 'crm' ? 'Новый заказ' : 'Новый заказ из Telegram', text: `${client(p.clientId)?.name} · ${fmtMoney(p.total)}`, icon: 'bag', action: { label: 'Открыть', run: () => openOrderDrawer(p.id) } });
  } else if (e.type === 'order.updated' && e.prev?.status !== p.status) {
    flash(p.id);
    toast({ title: `Заказ ${p.id}: статус изменён`, text: client(p.clientId)?.name, icon: 'bag' });
  } else if (e.type === 'demo.reset') {
    toast({ title: 'Демо сброшено', text: 'Данные вернулись к исходным.', icon: 'refresh', ms: 3500 });
  }
}
store.subscribe((e) => {
  if (!e || typeof e.type !== 'string') return;
  try { onStoreEvent(e); } catch (err) { /* неизвестное или битое событие не должно ронять интерфейс */ }
});
function onStoreEvent(e) {
  if (!mine(e)) { liveNotify(e); if (e.type === 'bot.message' && current?.id !== 'botlog') { unseenBot++; } else if (e.type === 'bot.message') flash(e.payload.id); }
  else if (e.type === 'booking.created' || e.type === 'order.created') flash(e.payload.id);
  updateCounts();
  if (['booking', 'order', 'client', 'bot', 'broadcast', 'catalog', 'demo'].some((p) => e.type.startsWith(p))) scheduleRefresh();
}

/* ───── палитра ⌘K ───── */
function openPalette() {
  const S = snap();
  const goItems = NAV.map(([id, l, ic]) => ({ g: 'Переходы', t: l, ic, run: () => go(id), k: l }));
  const actions = [
    { g: 'Действия', t: 'Новая запись', ic: 'plus', run: () => openBookingForm(), k: 'новая запись создать добавить' },
    { g: 'Действия', t: 'Сменить тему', ic: 'sun', run: toggleTheme, k: 'тема светлая тёмная' },
    { g: 'Действия', t: 'Сбросить демо', ic: 'refresh', run: resetDemo, k: 'сбросить демо данные' },
  ];
  const clientsI = S.clients.map((c) => ({ g: 'Клиенты', t: c.name, s: c.phone, av: c.name, run: () => go('clients/' + c.id), k: `${c.name} ${c.phone} ${c.username}` }));
  const now = new Date();
  const bk = S.bookings.filter((b) => b.status !== 'cancelled' && new Date(b.start) > new Date(now - 2 * 86400000)).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 80).map((b) => ({ g: 'Записи', t: `${client(b.clientId)?.name} · ${svcTitle(b)}`, s: `${relDay(b.start)} ${fmtTime(b.start)}`, ic: 'calendar', run: () => openBookingDrawer(b.id), k: `${client(b.clientId)?.name} ${svcTitle(b)} ${b.id}` }));
  const all = [...goItems, ...actions, ...clientsI, ...bk];
  let items = [], idx = 0;
  const m = openRaw(`<div class="pal" role="combobox" aria-expanded="true"><div class="pal-in">${icon('search')}<input id="pal-q" placeholder="Клиент, запись, раздел или действие…" autocomplete="off" aria-label="Поиск"></div><div class="pal-list" id="pal-list" role="listbox"></div><div class="pal-foot"><span><kbd>↑↓</kbd>выбор</span><span><kbd>↵</kbd>открыть</span><span><kbd>Esc</kbd>закрыть</span></div></div>`, {
    onMount(el, api) {
      const q = $('#pal-q', el), listEl = $('#pal-list', el);
      const draw = () => {
        const s = q.value.trim().toLowerCase();
        items = (s ? all.filter((i) => i.k.toLowerCase().includes(s)) : [...goItems, ...actions, ...clientsI.slice(0, 4)]).slice(0, 40);
        idx = Math.min(idx, Math.max(0, items.length - 1));
        let g = '';
        listEl.innerHTML = items.length ? items.map((it, i) => { const h = it.g !== g ? `<div class="pal-g">${it.g}</div>` : ''; g = it.g; return `${h}<div class="pal-i" role="option" data-i="${i}" aria-selected="${i === idx}">${it.av ? avatar(it.av, null, 22) : icon(it.ic)}<span class="tx">${esc(it.t)}</span>${it.s ? `<small>${esc(it.s)}</small>` : ''}</div>`; }).join('') : empty('search', 'Ничего не найдено', 'Попробуйте другой запрос.');
      };
      const choose = (i) => { const it = items[i]; if (!it) return; api.close(); setTimeout(it.run, 60); };
      q.addEventListener('input', () => { idx = 0; draw(); });
      q.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); idx = (idx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; draw(); listEl.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }
        else if (e.key === 'Enter') { e.preventDefault(); choose(idx); }
      });
      listEl.addEventListener('click', (e) => { const i = e.target.closest('[data-i]'); if (i) choose(Number(i.dataset.i)); });
      listEl.addEventListener('pointermove', (e) => { const i = e.target.closest('[data-i]'); if (i && Number(i.dataset.i) !== idx) { idx = Number(i.dataset.i); $$('.pal-i', listEl).forEach((x, n) => x.setAttribute('aria-selected', n === idx)); } });
      draw();
    },
  });
  m.el.classList.add('modal-bd'); m.el.style.justifyContent = 'center'; m.el.style.alignItems = 'flex-start'; m.el.style.padding = '0 16px';
}
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!$('.pal')) openPalette(); }
});

/* ───── старт ───── */
buildChrome();
store.ready.then(() => {
  updateCounts();
  renderView(true);
  window.__ritm = { store };
}).catch((err) => {
  console.error(err);
  $('#content').innerHTML = `<div class="err-box">${empty('alert', 'Не удалось загрузить данные', err.message || 'Проверьте подключение к серверу.', '<button class="btn" onclick="location.reload()">Повторить</button>')}</div>`;
});
