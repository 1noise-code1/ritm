import {
  openStore, fmtMoney, fmtDate, fmtTime, fmtDateShort, fmtWeekday, relDay, STATUS_LABEL, ymd, addDays, parseLocal,
  toLocalISO, fmtCount, initials, clientStats, SHOP, fmtDateTime, fmtDateLong, plural,
} from '../../shared/ritm-core.js';
import { initTelegram, loadTelegramScript } from './tg.js';
import { I, productArt } from './icons.js';

await loadTelegramScript();
const tg = initTelegram();
const qs = new URLSearchParams(location.search);
if (qs.get('embed')) document.documentElement.classList.add('embed');

const $ = (s, r = document) => r.querySelector(s);
const screen = $('#screen');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dur = (m) => (m >= 60 ? `${Math.floor(m / 60)} ч${m % 60 ? ' ' + (m % 60) + ' мин' : ''}` : `${m} мин`);
const hap = {
  sel: () => tg.HapticFeedback?.selectionChanged?.(),
  tap: () => tg.HapticFeedback?.impactOccurred?.('light'),
  ok: () => tg.HapticFeedback?.notificationOccurred?.('success'),
  err: () => tg.HapticFeedback?.notificationOccurred?.('error'),
};
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* нет места */ } };
const lower1 = (s) => s.charAt(0).toLowerCase() + s.slice(1);

let store;
const S = {
  tab: 'book', stack: [], tok: 0, view: null, busy: false, meId: null,
  draft: { serviceIds: [], masterId: null, slot: null, comment: '' },
  pick: { date: null, time: null }, pickDay: null,
  cart: lsGet('ritm:app:cart', {}), pickup: { day: null, time: null },
  mineTab: 'bookings', mineCat: null, shopCat: 'Все', last: null, flash: null,
};
const ROOT = { book: 'services', shop: 'shop', mine: 'mine', profile: 'profile' };
const TABS = [
  { id: 'book', label: 'Записаться', icon: I.scissors },
  { id: 'shop', label: 'Магазин', icon: I.bag },
  { id: 'mine', label: 'Мои записи', icon: I.cal },
  { id: 'profile', label: 'Профиль', icon: I.user },
];

const me = () => store.byId('clients', S.meId);
const myBookings = () => store.get('bookings').filter((b) => b.clientId === S.meId);
const myOrders = () => store.get('orders').filter((o) => o.clientId === S.meId);
const isUpcoming = (b) => (b.status === 'new' || b.status === 'confirmed') && parseLocal(b.end) > new Date();
const svcTitles = (ids) => ids.map((id) => store.byId('services', id)?.title).filter(Boolean).join(' + ');
const sumPrice = (ids) => ids.reduce((a, id) => a + (store.byId('services', id)?.price || 0), 0);
const sumMin = (ids) => ids.reduce((a, id) => a + (store.byId('services', id)?.durationMin || 0), 0);
const masterAva = (m, cls = '') => `<div class="ava ${cls}" style="--c:${esc(m.color)}">${esc(initials(m.name))}</div>`;
const stChip = (kind, status) => `<span class="st st-${status}">${esc(STATUS_LABEL[kind][status] || status)}</span>`;

/* ───────────── хром: MainButton, BackButton, таб-бар ───────────── */
tg.MainButton.setParams?.({ color: '#C8834B', text_color: '#ffffff' });
tg.MainButton.onClick(() => { if (!S.busy) S.view?.main?.()?.onClick?.(); });
tg.BackButton.onClick(() => goBack());

function chrome(v) {
  const m = v.main?.();
  const mb = tg.MainButton;
  if (m) {
    mb.setText(m.text);
    if (m.enabled === false) mb.disable(); else mb.enable();
    mb.show();
  } else mb.hide();
  document.body.classList.toggle('has-main', !!m);
  document.body.classList.toggle('no-tabs', !!v.noTabs);
  if (S.stack.length && v.back !== false) tg.BackButton.show(); else tg.BackButton.hide();
}
function refreshMain() { if (S.view) chrome(S.view); }

function renderTabs() {
  const up = S.meId && store ? myBookings().filter(isUpcoming).length : 0;
  $('#tabbar').innerHTML = TABS.map((t) => `<button class="tab ${S.tab === t.id ? 'on' : ''}" data-tab="${t.id}" aria-label="${t.label}">${t.icon(22)}<span>${t.label}</span>${t.id === 'mine' && up ? `<i class="bdg">${up}</i>` : ''}</button>`).join('');
}

/* ───────────── навигация ───────────── */
function push(item) { S.stack.push(item); hap.sel(); render(); }
function goBack() { if (S.stack.length) { S.stack.pop(); render(); } }
function goTab(t, stack = []) { S.tab = t; S.stack = stack; render(); }

async function render({ anim = true } = {}) {
  const tok = ++S.tok;
  const top = S.stack[S.stack.length - 1];
  const name = top ? top.name : ROOT[S.tab];
  let v;
  try { v = await VIEWS[name](top || {}); } catch (e) { console.error(e); v = { html: errorHtml(e), back: true }; }
  if (tok !== S.tok) return;
  S.view = v;
  const st = screen.scrollTop;
  screen.classList.remove('enter');
  screen.innerHTML = v.html;
  if (anim) { void screen.offsetWidth; screen.classList.add('enter'); }
  screen.scrollTop = anim ? 0 : st;
  v.after?.();
  chrome(v);
  renderTabs();
}
const scheduleRender = (() => { let t; return () => { cancelAnimationFrame(t); t = requestAnimationFrame(() => { if (S.stack[S.stack.length - 1]?.name !== 'success') render({ anim: false }); else renderTabs(); }); }; })();

const errorHtml = (e) => `<div class="empty"><div class="ico">${I.info(32)}</div><b>Что-то пошло не так</b><span>${esc(e?.message || 'Не удалось загрузить данные')}</span><button class="btn" data-act="reload">Повторить</button></div>`;
const skeleton = () => '<div class="skel h"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div>';

/* ───────────── тосты ───────────── */
function toast(title, sub = '', tab = null) {
  const box = $('#toasts');
  const el = document.createElement('button');
  el.type = 'button'; el.className = 'toast';
  el.innerHTML = `<span style="color:var(--accent)">${I.bell(20)}</span><span><span>${esc(title)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</span>`;
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 260); };
  el.addEventListener('click', () => { close(); if (tab) goTab(tab); });
  box.appendChild(el);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(close, 4500);
}

/* ───────────── слоты ───────────── */
async function pickerData(ctx) {
  const today = new Date();
  const out = [];
  await Promise.all(Array.from({ length: 14 }, async (_, i) => {
    const date = ymd(addDays(today, i));
    const slots = await store.slots({ masterId: ctx.masterId, date, serviceIds: ctx.serviceIds, ignoreBookingId: ctx.ignoreId });
    out[i] = { date, slots };
  }));
  return out;
}
async function nearest(masterId, serviceIds) {
  const days = await pickerData({ masterId, serviceIds });
  const d = days.find((x) => x.slots.length);
  return d ? { date: d.date, time: d.slots[0].time } : null;
}
const nearLabel = (n) => (n ? `${relDay(n.date) === 'Сегодня' ? 'сегодня' : relDay(n.date) === 'Завтра' ? 'завтра' : fmtDate(n.date)} в ${n.time}` : null);
const partOf = (t) => (t < '12:00' ? ['Утро', 0] : t < '17:00' ? ['День', 1] : ['Вечер', 2]);

function pickerHtml(days) {
  const sel = S.pick.date;
  const today = ymd(new Date());
  const strip = days.map((d) => {
    const dt = parseLocal(d.date);
    return `<button class="day ${d.date === sel ? 'on' : ''} ${d.date === today ? 'today' : ''}" data-act="day" data-date="${d.date}" ${d.slots.length ? '' : 'disabled'} aria-label="${esc(fmtDate(d.date))}"><small>${fmtWeekday(dt)}</small><b>${dt.getDate()}</b></button>`;
  }).join('');
  const cur = S.pickDay;
  let body;
  if (!cur) body = `<div class="empty"><div class="ico">${I.clock(32)}</div><b>Нет свободного времени</b><span>На ближайшие две недели всё занято. Попробуйте другого мастера.</span></div>`;
  else {
    const groups = [[], [], []];
    for (const s of cur.slots) groups[partOf(s.time)[1]].push(s);
    body = ['Утро', 'День', 'Вечер'].map((n, i) => groups[i].length ? `<div class="part">${n}</div><div class="slots">${groups[i].map((s) => `<button class="slot ${S.pick.time === s.time ? 'on' : ''}" data-act="slot" data-time="${s.time}">${s.time}</button>`).join('')}</div>` : '').join('');
  }
  return `<div class="days" id="days">${strip}</div>${body}`;
}
function centerDay() { const st = $('#days'), on = st?.querySelector('.on'); if (on) st.scrollLeft = on.offsetLeft - (st.clientWidth - on.offsetWidth) / 2; }
async function loadPicker(ctx) {
  const days = await pickerData(ctx);
  let date = S.pick.date;
  if (!days.find((d) => d.date === date && d.slots.length)) date = days.find((d) => d.slots.length)?.date || null;
  S.pick.date = date;
  S.pickDay = days.find((d) => d.date === date) || null;
  if (S.pick.time && !S.pickDay?.slots.some((s) => s.time === S.pick.time)) S.pick.time = null;
  return days;
}
const pickedSlot = () => S.pickDay?.slots.find((s) => s.time === S.pick.time) || null;

/* ───────────── экраны ───────────── */
const VIEWS = {
  services() {
    const svcs = store.get('services');
    const cats = [...new Set(svcs.map((s) => s.category))];
    const sel = new Set(S.draft.serviceIds);
    const html = `<h1>Что делаем?</h1><p class="sub">Выберите одну или несколько услуг</p>` + cats.map((c) => `<h3 class="grp">${esc(c)}</h3><div class="list">${svcs.filter((s) => s.category === c).map((s) => `
      <button class="svc ${sel.has(s.id) ? 'on' : ''}" data-act="svc" data-id="${s.id}"><span class="svc-t"><b>${esc(s.title)}</b><small>${dur(s.durationMin)} · ${esc(s.description)}</small></span><span class="svc-p">${fmtMoney(s.price)}</span><span class="chk">${I.check()}</span></button>`).join('')}</div>`).join('')
      + `<div class="sticky-bar off" id="svc-bar"></div>`;
    return { html, back: false, after: updateSvcBar };
  },

  async masters() {
    const ids = S.draft.serviceIds;
    if (!ids.length) { S.stack = []; return VIEWS.services(); }
    const list = [{ id: 'any' }, ...store.get('masters')];
    const near = await Promise.all(list.map((m) => nearest(m.id, ids)));
    const card = (m, n) => {
      const dis = !n;
      if (m.id === 'any') return `<button class="mst" data-act="master" data-id="any" ${dis ? 'disabled' : ''}><div class="ava any">${I.shuffle(24)}</div><div class="mst-b"><b>Любой мастер</b><small>Подберём свободного</small><span class="near">${n ? 'Ближайшее: ' + nearLabel(n) : 'Нет времени'}</span></div></button>`;
      return `<button class="mst" data-act="master" data-id="${m.id}" ${dis ? 'disabled' : ''}>${masterAva(m)}<div class="mst-b"><b>${esc(m.name)}</b><small>${esc(m.role)} · <span class="rate">${I.star(12)} ${m.rating}</span></small><span class="near">${n ? 'Ближайшее: ' + nearLabel(n) : 'Нет свободного времени'}</span></div></button>`;
    };
    return {
      html: `<h1>Выберите мастера</h1><p class="sub">${esc(svcTitles(ids))} · ${fmtMoney(sumPrice(ids))}</p><div class="list">${list.map((m, i) => card(m, near[i])).join('')}</div>`,
      noTabs: true,
    };
  },

  async slots() {
    if (!S.draft.serviceIds.length) { S.stack = []; return VIEWS.services(); }
    const ctx = { masterId: S.draft.masterId, serviceIds: S.draft.serviceIds };
    const days = await loadPicker(ctx);
    const m = S.draft.masterId === 'any' ? null : store.byId('masters', S.draft.masterId);
    return {
      html: `<h1>Дата и время</h1><p class="sub">${m ? esc(m.name) : 'Любой мастер'} · ${dur(sumMin(S.draft.serviceIds))}</p>${pickerHtml(days)}${!m ? `<p class="note">${I.info()} Мастера подберём автоматически, когда вы выберете время.</p>` : ''}`,
      noTabs: true, after: centerDay,
      main: () => ({ text: S.pick.time ? `Продолжить · ${S.pick.time}` : 'Выберите время', enabled: !!S.pick.time, onClick: () => { S.draft.slot = pickedSlot(); push({ name: 'summary' }); } }),
    };
  },

  summary() {
    const d = S.draft, slot = d.slot;
    if (!slot) { S.stack.pop(); return VIEWS.slots(); }
    const m = store.byId('masters', slot.masterId);
    const price = sumPrice(d.serviceIds);
    const bonus = Math.round(price * 0.05 / 10) * 10;
    return {
      html: `<h1>Проверьте запись</h1><p class="sub">Всё верно? Тогда записываемся.</p>
        <div class="card sum">
          <div class="row"><span>Услуги</span><span>${esc(svcTitles(d.serviceIds))}</span></div>
          <div class="row"><span>Мастер</span><span>${esc(m?.name || '')}</span></div>
          <div class="row"><span>Когда</span><span>${esc(fmtDate(slot.start))}, ${fmtTime(slot.start)}</span></div>
          <div class="row"><span>Длительность</span><span>${dur(sumMin(d.serviceIds))}</span></div>
          <div class="row"><span>Адрес</span><span>${esc(SHOP.address)}</span></div>
          <div class="row total"><span>Итого</span><span>${fmtMoney(price)}</span></div>
        </div>
        <label class="field"><span>Комментарий мастеру (по желанию)</span><textarea class="inp" id="comment" maxlength="200" placeholder="Например: без разговоров, пожалуйста">${esc(d.comment)}</textarea></label>
        <p class="note">${I.info()} После визита начислим ${fmtMoney(bonus).replace(' ₽', '')} бонусов.</p>`,
      noTabs: true,
      main: () => ({ text: `Записаться · ${fmtMoney(price)}`, onClick: submitBooking }),
    };
  },

  async resched(top) {
    const b = store.byId('bookings', top.id);
    if (!b) { S.stack = []; return VIEWS.mine(); }
    const days = await loadPicker({ masterId: b.masterId, serviceIds: b.serviceIds, ignoreId: b.id });
    const m = store.byId('masters', b.masterId);
    return {
      html: `<h1>Перенести запись</h1><p class="sub">${esc(svcTitles(b.serviceIds))} · ${esc(m?.name || '')}<br>Сейчас: ${esc(fmtDate(b.start))}, ${fmtTime(b.start)}</p>${pickerHtml(days)}`,
      noTabs: true, after: centerDay,
      main: () => ({ text: S.pick.time ? `Перенести · ${fmtDateShort(S.pick.date)}, ${S.pick.time}` : 'Выберите новое время', enabled: !!S.pick.time, onClick: () => doResched(b.id) }),
    };
  },

  success() {
    const l = S.last || {};
    if (l.type === 'order') {
      const o = store.byId('orders', l.id);
      return {
        html: `<div class="done-screen">${okRing()}<h1>Заказ оформлен</h1><p class="sub">Соберём и ждём вас в барбершопе.</p>
          <div class="card sum"><div class="row"><span>Заказ</span><span>№${esc(o?.id || '')}</span></div><div class="row"><span>Самовывоз</span><span>${o ? esc(fmtDate(o.pickupAt)) + ', ' + fmtTime(o.pickupAt) : ''}</span></div><div class="row"><span>Адрес</span><span>${esc(SHOP.address)}</span></div><div class="row total"><span>К оплате на месте</span><span>${fmtMoney(o?.total)}</span></div></div>
          <div class="done-actions"><button class="btn block" data-act="to-orders">Мои заказы</button><button class="btn line block" data-act="to-shop">Вернуться в магазин</button></div></div>`,
        back: false,
      };
    }
    const b = store.byId('bookings', l.id);
    const m = b && store.byId('masters', b.masterId);
    return {
      html: `<div class="done-screen">${okRing()}<h1>Вы записаны</h1><p class="sub">Мастер скоро подтвердит запись — мы пришлём уведомление.</p>
        <div class="card sum"><div class="row"><span>Услуги</span><span>${esc(b ? svcTitles(b.serviceIds) : '')}</span></div><div class="row"><span>Мастер</span><span>${esc(m?.name || '')}</span></div><div class="row"><span>Когда</span><span>${b ? esc(fmtDate(b.start)) + ', ' + fmtTime(b.start) : ''}</span></div><div class="row"><span>Адрес</span><span>${esc(SHOP.address)}</span></div><div class="row total"><span>Итого</span><span>${fmtMoney(b?.price)}</span></div></div>
        <div class="done-actions"><button class="btn block" data-act="ics" data-id="${esc(l.id)}">Добавить в календарь</button><button class="btn line block" data-act="to-mine">Мои записи</button></div></div>`,
      back: false,
    };
  },

  shop() {
    const prods = store.get('products');
    const cats = ['Все', ...new Set(prods.map((p) => p.category))];
    if (!cats.includes(S.shopCat)) S.shopCat = 'Все';
    const shown = prods.filter((p) => S.shopCat === 'Все' || p.category === S.shopCat);
    const cart = cartItems();
    const cnt = cart.reduce((a, c) => a + c.qty, 0);
    const total = cart.reduce((a, c) => a + c.qty * c.p.price, 0);
    const card = (p) => {
      const q = S.cart[p.id] || 0;
      const badge = p.stock <= 0 ? '<span class="stock out">Нет в наличии</span>' : p.stock <= 5 ? `<span class="stock low">Осталось ${p.stock}</span>` : '';
      const ctl = q ? `<span class="step"><button data-act="dec" data-id="${p.id}" aria-label="Меньше">${I.minus(16)}</button><b>${q}</b><button data-act="inc" data-id="${p.id}" aria-label="Больше" ${q >= p.stock ? 'disabled' : ''}>${I.plus(16)}</button></span>`
        : `<button class="add" data-act="inc" data-id="${p.id}" aria-label="В корзину" ${p.stock <= 0 ? 'disabled' : ''}><span>${I.plus(18)}</span></button>`;
      return `<div class="prod"><div class="art">${productArt(p.category)}${badge}</div><div class="p-body"><b>${esc(p.title)}</b><small>${esc(p.description)}</small><div class="p-row ${q ? 'has' : ''}"><span class="price">${fmtMoney(p.price)}</span>${ctl}</div></div></div>`;
    };
    return {
      html: `<h1>Магазин</h1><p class="sub">Самовывоз в барбершопе, оплата на месте</p>
        <div class="chips">${cats.map((c) => `<button class="chip ${S.shopCat === c ? 'on' : ''}" data-act="cat" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
        <div class="grid">${shown.map(card).join('')}</div>
        ${cnt ? `<button class="cartbar" data-act="cart"><span class="cnt">${I.bag(20)} Корзина <i>${cnt}</i></span><span>${fmtMoney(total)}</span></button>` : ''}`,
      back: false,
    };
  },

  cart() {
    const items = cartItems();
    if (!items.length) {
      return { html: `<h1>Корзина</h1><div class="empty"><div class="ico">${I.bag(32)}</div><b>Здесь пока пусто</b><span>Добавьте уход за бородой или волосами.</span><button class="btn" data-act="to-shop">В магазин</button></div>`, noTabs: true };
    }
    const total = items.reduce((a, c) => a + c.qty * c.p.price, 0);
    const pk = pickupState();
    const days = [0, 1, 2].map((i) => ({ i, date: addDays(new Date(), i), times: pickupTimes(i) }));
    return {
      html: `<h1>Корзина</h1><p class="sub">Заберёте сами — мы соберём заказ</p>
        <div class="card">${items.map(({ p, qty }) => `<div class="line-item"><div class="thumb">${productArt(p.category)}</div><div class="t"><b>${esc(p.title)}</b><small>${fmtMoney(p.price)}</small></div><span class="step sm"><button data-act="dec" data-id="${p.id}" aria-label="Меньше">${I.minus(16)}</button><b>${qty}</b><button data-act="inc" data-id="${p.id}" aria-label="Больше" ${qty >= p.stock ? 'disabled' : ''}>${I.plus(16)}</button></span></div>`).join('')}</div>
        <h3 class="grp">Когда заберёте</h3>
        <div class="pickdays">${days.map((d) => `<button class="chip ${pk.day === d.i ? 'on' : ''}" data-act="pday" data-i="${d.i}" ${d.times.length ? '' : 'disabled'}>${d.i === 0 ? 'Сегодня' : d.i === 1 ? 'Завтра' : esc(fmtDateShort(d.date))}</button>`).join('')}</div>
        <div class="times">${pickupTimes(pk.day).map((t) => `<button class="slot ${pk.time === t ? 'on' : ''}" data-act="ptime" data-time="${t}">${t}</button>`).join('')}</div>
        <p class="note">${I.pin()} ${esc(SHOP.name)}, ${esc(SHOP.address)}. Работаем до 21:00.</p>`,
      noTabs: true,
      main: () => ({ text: `Оформить · ${fmtMoney(total)}`, enabled: !!pickupState().time, onClick: submitOrder }),
    };
  },

  mine() {
    const tab = S.mineTab;
    const seg = `<div class="seg"><button class="${tab === 'bookings' ? 'on' : ''}" data-act="mtab" data-t="bookings">Записи</button><button class="${tab === 'orders' ? 'on' : ''}" data-act="mtab" data-t="orders">Заказы</button></div>`;
    const flash = (id) => (S.flash === id ? 'flash' : '');
    if (tab === 'orders') {
      const os = myOrders().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const card = (o) => `<div class="bk ${flash(o.id)}"><div class="bk-top"><span class="bk-date">Заказ №${esc(o.id)}</span>${stChip('order', o.status)}</div>
        ${o.items.map((it) => `<div class="bk-svc">${esc(store.byId('products', it.productId)?.title || 'Товар')} <span class="it">× ${it.qty}</span></div>`).join('')}
        <div class="bk-meta">${fmtMoney(o.total)} · ${o.status === 'done' || o.status === 'cancelled' ? esc(fmtDate(o.createdAt)) : 'заберите ' + esc(fmtDate(o.pickupAt)) + ', ' + fmtTime(o.pickupAt)}</div>
        ${o.status === 'new' ? `<div class="bk-actions"><button class="btn danger" data-act="cancel-order" data-id="${o.id}">Отменить заказ</button></div>` : ''}</div>`;
      return { html: `<h1>Мои записи</h1>${seg}${os.length ? `<div class="list">${os.map(card).join('')}</div>` : `<div class="empty"><div class="ico">${I.bag(32)}</div><b>Заказов пока нет</b><span>Масла, помады и расчёски ждут в магазине.</span><button class="btn" data-act="to-shop">В магазин</button></div>`}`, back: false };
    }
    const all = myBookings();
    const up = all.filter(isUpcoming).sort((a, b) => a.start.localeCompare(b.start));
    const past = all.filter((b) => !isUpcoming(b)).sort((a, b) => b.start.localeCompare(a.start)).slice(0, 30);
    const card = (b, isUp) => {
      const m = store.byId('masters', b.masterId);
      return `<div class="bk ${flash(b.id)}"><div class="bk-top"><span class="bk-date">${esc(fmtDateShort(b.start))}<small>${esc(fmtWeekday(b.start))} · ${fmtTime(b.start)}</small></span>${stChip('booking', b.status)}</div>
        <div class="bk-svc">${esc(svcTitles(b.serviceIds))}</div><div class="bk-meta">${esc(m?.name || '')} · ${fmtMoney(b.price)}</div>
        ${isUp ? `<div class="bk-actions"><button class="btn line" data-act="resched" data-id="${b.id}">Перенести</button><button class="btn danger" data-act="cancel" data-id="${b.id}">Отменить</button></div>` : b.status === 'done' ? `<div class="bk-actions"><button class="btn ghost" data-act="repeat" data-id="${b.id}">Повторить</button></div>` : ''}</div>`;
    };
    let body;
    if (!up.length && !past.length) body = `<div class="empty"><div class="ico">${I.cal(32)}</div><b>Записей пока нет</b><span>Выберите услугу и удобное время — это займёт минуту.</span><button class="btn" data-act="to-book">Записаться</button></div>`;
    else body = (up.length ? `<h3 class="grp" style="margin-top:4px">Скоро</h3><div class="list">${up.map((b) => card(b, true)).join('')}</div>` : `<div class="card" style="text-align:center"><small>Предстоящих записей нет</small><br><button class="btn ghost" style="margin-top:8px" data-act="to-book">Записаться</button></div>`)
      + (past.length ? `<h3 class="grp">История</h3><div class="list">${past.map((b) => card(b, false)).join('')}</div>` : '');
    return { html: `<h1>Мои записи</h1>${seg}${body}`, back: false };
  },

  profile() {
    const c = me() || {};
    const st = clientStats(store.snapshot(), S.meId);
    return {
      html: `<div class="prof-head">${`<div class="ava lg">${esc(initials(c.name || 'А'))}</div>`}<h1>${esc(c.name || '')}</h1><small>${c.username ? '@' + esc(c.username) : ''}</small></div>
        <div class="bonus"><div><b>${fmtMoney(c.bonus).replace(' ₽', '')}</b><span>бонусов на счёте<br>5% от чека возвращаем после визита</span></div>${I.gift(54)}</div>
        <div class="stats"><div class="card"><b>${st.visits}</b><small>${plural(st.visits, ['визит', 'визита', 'визитов'])} в барбершопе</small></div><div class="card"><b>${st.upcoming}</b><small>${plural(st.upcoming, ['запись', 'записи', 'записей'])} впереди</small></div></div>
        <label class="field"><span>Имя</span><input class="inp" id="p-name" value="${esc(c.name)}" maxlength="40" autocomplete="name"></label>
        <label class="field"><span>Телефон</span><input class="inp" id="p-phone" value="${esc(c.phone)}" inputmode="tel" placeholder="+7 900 000-00-00" autocomplete="tel"></label>
        <button class="btn block" id="p-save" data-act="save" style="margin-top:16px" disabled>Сохранить</button>
        <p class="foot">${esc(SHOP.name)}, ${esc(SHOP.address)}<span class="tag-demo">Демо</span><br>Все данные учебные, записи не настоящие.</p>`,
      back: false,
    };
  },
};

const okRing = () => '<svg class="okring" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="46"/><path d="M30 49l13 13 24-27"/></svg>';

/* ───────────── услуги: точечное обновление ───────────── */
function updateSvcBar() {
  const bar = $('#svc-bar');
  if (!bar) return;
  const ids = S.draft.serviceIds;
  bar.classList.toggle('off', !ids.length);
  if (!ids.length) return;
  bar.innerHTML = `<div class="info"><b>${fmtCount(ids.length, ['услуга', 'услуги', 'услуг'])} · ${fmtMoney(sumPrice(ids))}</b><small>${dur(sumMin(ids))}</small></div><button class="btn" data-act="to-masters">Далее</button>`;
}

/* ───────────── корзина ───────────── */
function cartItems() {
  const out = [];
  for (const [id, qty] of Object.entries(S.cart)) {
    const p = store.byId('products', id);
    if (p && qty > 0 && p.stock > 0) out.push({ p, qty: Math.min(qty, p.stock) });
  }
  return out;
}
const saveCart = () => lsSet('ritm:app:cart', S.cart);
function pickupTimes(dayIdx) {
  const now = new Date();
  const out = [];
  for (let h = 10; h <= 20; h++) {
    const t = new Date(addDays(now, dayIdx)); t.setHours(h, 0, 0, 0);
    if (t.getTime() > now.getTime() + 60 * 60000) out.push(`${String(h).padStart(2, '0')}:00`);
  }
  return out;
}
function pickupState() {
  const p = S.pickup;
  if (p.day == null || !pickupTimes(p.day).length) p.day = [0, 1, 2].find((i) => pickupTimes(i).length) ?? 1;
  const times = pickupTimes(p.day);
  if (!times.includes(p.time)) p.time = times[0] || null;
  return p;
}

/* ───────────── действия ───────────── */
async function submitBooking() {
  if (S.busy) return;
  const d = S.draft;
  S.busy = true; tg.MainButton.showProgress();
  try {
    const b = await store.createBooking({ clientId: S.meId, masterId: d.masterId || 'any', serviceIds: d.serviceIds, start: d.slot.start, source: 'telegram', comment: d.comment.trim() });
    hap.ok();
    S.last = { type: 'booking', id: b.id };
    S.draft = { serviceIds: [], masterId: null, slot: null, comment: '' };
    S.pick = { date: null, time: null };
    S.stack = [{ name: 'success' }];
    S.busy = false; tg.MainButton.hideProgress();
    render();
  } catch (e) {
    hap.err();
    S.busy = false; tg.MainButton.hideProgress();
    const taken = ['conflict', 'outside_hours', 'day_off'].includes(e.code);
    tg.showAlert(taken ? 'Это время только что заняли. Выберите другое.' : (e.message || 'Не получилось записаться'), () => { if (taken) { S.pick.time = null; goBack(); } });
  }
}
async function doResched(id) {
  const slot = pickedSlot();
  if (!slot || S.busy) return;
  S.busy = true; tg.MainButton.showProgress();
  try {
    await store.updateBooking(id, { start: slot.start }, { by: 'client' });
    hap.ok();
    S.flash = id; S.mineTab = 'bookings'; S.stack = [];
    S.busy = false; tg.MainButton.hideProgress();
    render();
    toast('Запись перенесена', `${fmtDate(slot.start)}, ${slot.time}`);
  } catch (e) {
    hap.err();
    S.busy = false; tg.MainButton.hideProgress();
    tg.showAlert(['conflict', 'outside_hours', 'day_off'].includes(e.code) ? 'Это время уже занято. Выберите другое.' : (e.message || 'Не получилось перенести'));
  }
}
async function submitOrder() {
  if (S.busy) return;
  const items = cartItems();
  const pk = pickupState();
  if (!items.length || !pk.time) return;
  S.busy = true; tg.MainButton.showProgress();
  try {
    const o = await store.createOrder({ clientId: S.meId, items: items.map((c) => ({ productId: c.p.id, qty: c.qty })), pickupAt: `${ymd(addDays(new Date(), pk.day))}T${pk.time}` });
    hap.ok();
    S.cart = {}; saveCart();
    S.last = { type: 'order', id: o.id };
    S.stack = [{ name: 'success' }];
    S.busy = false; tg.MainButton.hideProgress();
    render();
  } catch (e) {
    hap.err();
    S.busy = false; tg.MainButton.hideProgress();
    tg.showAlert(e.message || 'Не получилось оформить заказ');
  }
}
function downloadIcs(id) {
  const b = store.byId('bookings', id);
  if (!b) return;
  const m = store.byId('masters', b.masterId);
  const f = (s) => s.replace(/[-:]/g, '').slice(0, 13) + '00';
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ritm//Kedr i Stal//RU', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${b.id}@ritm.demo`, `DTSTAMP:${stamp}`, `DTSTART:${f(b.start)}`, `DTEND:${f(b.end)}`,
    `SUMMARY:${SHOP.name}: ${svcTitles(b.serviceIds)}`, `LOCATION:${SHOP.address}`, `DESCRIPTION:Мастер: ${m?.name || ''}`,
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Запись через 2 часа', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `zapis-${b.id}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Файл для календаря скачан');
}

const ACT = {
  reload: () => location.reload(),
  svc(el) {
    const id = el.dataset.id, ids = S.draft.serviceIds;
    const i = ids.indexOf(id);
    if (i >= 0) ids.splice(i, 1); else ids.push(id);
    S.draft.masterId = null; S.draft.slot = null;
    el.classList.toggle('on', i < 0);
    hap.sel(); updateSvcBar();
  },
  'to-masters': () => { S.pick = { date: null, time: null }; push({ name: 'masters' }); },
  master(el) { S.draft.masterId = el.dataset.id; S.draft.slot = null; S.pick = { date: null, time: null }; push({ name: 'slots' }); },
  day(el) { S.pick = { date: el.dataset.date, time: null }; hap.sel(); render({ anim: false }); },
  slot(el) {
    S.pick.time = el.dataset.time; hap.sel();
    screen.querySelectorAll('.slot.on').forEach((x) => x.classList.remove('on'));
    el.classList.add('on'); refreshMain();
  },
  cat(el) { S.shopCat = el.dataset.cat; hap.sel(); render({ anim: false }); },
  inc(el) {
    const p = store.byId('products', el.dataset.id);
    if (!p) return;
    const q = (S.cart[p.id] || 0) + 1;
    if (q > p.stock) { hap.err(); return; }
    S.cart[p.id] = q; saveCart(); hap.tap(); render({ anim: false });
  },
  dec(el) {
    const id = el.dataset.id, q = (S.cart[id] || 0) - 1;
    if (q <= 0) delete S.cart[id]; else S.cart[id] = q;
    saveCart(); hap.tap();
    if (S.stack[S.stack.length - 1]?.name === 'cart' && !cartItems().length) { S.stack = []; render(); } else render({ anim: false });
  },
  cart: () => { S.pickup = { day: null, time: null }; push({ name: 'cart' }); },
  pday(el) { S.pickup = { day: +el.dataset.i, time: null }; hap.sel(); render({ anim: false }); },
  ptime(el) { S.pickup.time = el.dataset.time; hap.sel(); render({ anim: false }); },
  'to-shop': () => goTab('shop'),
  'to-book': () => goTab('book'),
  'to-mine': () => { S.mineTab = 'bookings'; goTab('mine'); },
  'to-orders': () => { S.mineTab = 'orders'; goTab('mine'); },
  mtab(el) { S.mineTab = el.dataset.t; hap.sel(); render({ anim: false }); },
  ics: (el) => downloadIcs(el.dataset.id),
  resched(el) { S.pick = { date: null, time: null }; push({ name: 'resched', id: el.dataset.id }); },
  cancel(el) {
    const b = store.byId('bookings', el.dataset.id);
    if (!b) return;
    tg.showConfirm(`Отменить запись на ${fmtDateShort(b.start)} в ${fmtTime(b.start)}?`, async (ok) => {
      if (!ok) return;
      try { await store.updateBooking(b.id, { status: 'cancelled' }, { by: 'client' }); hap.ok(); S.flash = b.id; toast('Запись отменена'); } catch (e) { tg.showAlert(e.message || 'Не получилось отменить'); }
    });
  },
  'cancel-order'(el) {
    const o = store.byId('orders', el.dataset.id);
    if (!o) return;
    tg.showConfirm(`Отменить заказ №${o.id}?`, async (ok) => {
      if (!ok) return;
      try { await store.updateOrder(o.id, { status: 'cancelled' }); hap.ok(); S.flash = o.id; toast('Заказ отменён'); } catch (e) { tg.showAlert(e.message || 'Не получилось отменить'); }
    });
  },
  repeat(el) {
    const b = store.byId('bookings', el.dataset.id);
    if (!b) return;
    S.draft = { serviceIds: [...b.serviceIds], masterId: null, slot: null, comment: '' };
    S.pick = { date: null, time: null };
    S.tab = 'book'; S.stack = [{ name: 'masters' }]; hap.sel(); render();
  },
  async save(el) {
    const name = $('#p-name').value.trim(), digits = $('#p-phone').value.replace(/\D/g, '');
    if (!name) { tg.showAlert('Введите имя'); return; }
    if ($('#p-phone').value && digits.length !== 11) { tg.showAlert('Телефон в формате +7 900 000-00-00'); return; }
    el.disabled = true;
    try { await store.upsertClient({ id: S.meId, name, phone: $('#p-phone').value }); hap.ok(); toast('Профиль сохранён'); render({ anim: false }); } catch (e) { tg.showAlert(e.message || 'Не получилось сохранить'); el.disabled = false; }
  },
};

screen.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) ACT[el.dataset.act]?.(el);
});
$('#tabbar').addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab]');
  if (t) { hap.sel(); if (t.dataset.tab === S.tab && !S.stack.length) { screen.scrollTo({ top: 0, behavior: 'smooth' }); return; } goTab(t.dataset.tab); }
});
screen.addEventListener('input', (e) => {
  if (e.target.id === 'comment') S.draft.comment = e.target.value;
  if (e.target.id === 'p-phone') {
    const d = e.target.value.replace(/\D/g, '').replace(/^[78]/, '').slice(0, 10);
    let r = d ? '+7 ' + d.slice(0, 3) : '';
    if (d.length > 3) r += ' ' + d.slice(3, 6);
    if (d.length > 6) r += '-' + d.slice(6, 8);
    if (d.length > 8) r += '-' + d.slice(8, 10);
    e.target.value = r;
  }
  if (e.target.id === 'p-name' || e.target.id === 'p-phone') { const b = $('#p-save'); if (b) b.disabled = false; }
});

/* ───────────── живые события ───────────── */
function bookingToast(e) {
  const b = e.payload, prev = e.prev || {};
  const was = prev.status ?? e.prevStatus;
  const when = `${fmtDate(b.start)}, ${fmtTime(b.start)}`;
  if (was && was !== b.status) {
    if (b.status === 'confirmed') return toast('Мастер подтвердил запись', when, 'mine');
    if (b.status === 'cancelled') return toast('Запись отменена', `${when} — барбершоп отменил`, 'mine');
    if (b.status === 'done') return toast('Спасибо за визит!', 'Бонусы уже на вашем счёте', 'profile');
    if (b.status === 'no_show') return toast('Отметили, что вы не пришли', when, 'mine');
  } else if (prev.start && prev.start !== b.start) toast('Время записи изменилось', when, 'mine');
}
function orderToast(e) {
  const o = e.payload, was = e.prev?.status ?? e.prevStatus;
  if (!was || was === o.status) return;
  const m = { paid: 'Заказ оплачен', ready: 'Заказ готов к выдаче', done: 'Заказ выдан, спасибо!', cancelled: 'Заказ отменён' }[o.status];
  if (m) toast(m, `№${o.id} · ${fmtMoney(o.total)}`, 'mine');
}
function onEvent(e) {
  if (!e || typeof e.type !== 'string') return;
  try { handleEvent(e); } catch { /* битое событие игнорируем */ }
}
function handleEvent(e) {
  if (e.type === 'demo.reset') { S.cart = {}; saveCart(); S.draft = { serviceIds: [], masterId: null, slot: null, comment: '' }; ensureMe().then(() => { S.stack = []; render(); }); return; }
  const p = e.payload || {};
  const external = e.source !== 'app';
  if (e.type === 'booking.updated' && p.clientId === S.meId) { if (external) { S.flash = p.id; bookingToast(e); } }
  else if (e.type === 'order.updated' && p.clientId === S.meId) { if (external) { S.flash = p.id; orderToast(e); } }
  else if (!['booking.created', 'order.created', 'catalog.updated', 'client.updated', 'bot.message'].includes(e.type)) return;
  scheduleRender();
}

/* ───────────── запуск ───────────── */
async function ensureMe() {
  const u = tg.initDataUnsafe?.user || { id: 700000001, first_name: 'Алексей', username: 'alexey_demo' };
  let c = store.get('clients').find((x) => x.tgId === u.id);
  if (!c) c = await store.upsertClient({ tgId: u.id, name: [u.first_name, u.last_name].filter(Boolean).join(' ') || 'Гость', username: u.username || '', source: 'telegram', bonus: 300 });
  S.meId = c.id;
  lsSet('ritm:app:me', c.id);
}

(async function boot() {
  renderTabs();
  screen.innerHTML = skeleton();
  try {
    store = openStore({ source: 'app' });
    await store.ready;
    await ensureMe();
  } catch (e) {
    console.error(e);
    screen.innerHTML = errorHtml(e);
    return;
  }
  store.subscribe(onEvent);
  window.__ritm = { store, S };
  await render();
})();
