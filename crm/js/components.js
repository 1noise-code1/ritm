// Общие панели: карточка записи/заказа, форма записи, сообщение клиенту
import { store, snap, client, master, svcTitle, go, orderSummary, flash } from './app.js';
import { $, $$, esc, icon, badge, avatar, mdot, srcLabel, openDrawer, openModal, toast, confirmDialog, empty } from './ui.js';
import { STATUS_LABEL, fmtMoney, fmtDate, fmtTime, fmtDateTime, parseLocal, ymd, addMin, toLocalISO, addDays, durationOf, minutesOfDay, relDay } from './core.js';

const fail = (e) => toast({ title: 'Не получилось', text: e.message || String(e), kind: 'error' });
export const act = async (fn) => { try { return await fn(); } catch (e) { fail(e); return null; } };

/* ───── карточка записи ───── */
const NEXT = { new: ['confirmed', 'cancelled'], confirmed: ['done', 'no_show', 'cancelled'], done: [], cancelled: ['confirmed'], no_show: ['confirmed'] };
const ACT_LABEL = { confirmed: 'Подтвердить', done: 'Выполнено', no_show: 'Не пришёл', cancelled: 'Отменить' };

function bookingBody(b) {
  const c = client(b.clientId), m = master(b.masterId);
  const sv = b.serviceIds.map((id) => store.byId('services', id)).filter(Boolean);
  const next = NEXT[b.status] || [];
  return `<div class="dl">
    <div class="dl-r">${avatar(c?.name, m?.color, 36)}<div style="flex:1;min-width:0"><b>${esc(c?.name)}</b><small>${esc(c?.phone)} · @${esc(c?.username)}</small></div><button class="btn sm" data-go="clients/${esc(b.clientId)}">Профиль</button></div>
    <div class="dl-r">${icon('clock')}<div><b class="mono">${esc(fmtTime(b.start))}–${esc(fmtTime(b.end))}</b><small>${['Сегодня', 'Завтра', 'Вчера'].includes(relDay(b.start)) ? esc(relDay(b.start)) + ' · ' : ''}${esc(fmtDate(b.start))}</small></div></div>
    <div class="dl-r">${icon('scissors')}<div><b>${mdot(m?.color)} ${esc(m?.name)}</b><small>${esc(m?.role)}</small></div></div>
    <div class="dl-r">${icon('list')}<div style="flex:1">${sv.map((s) => `<div style="display:flex;justify-content:space-between;gap:12px"><span>${esc(s.title)}</span><span class="mono muted">${fmtMoney(s.price)}</span></div>`).join('')}<div class="divider" style="margin:8px 0"></div><div style="display:flex;justify-content:space-between"><b>Итого</b><b class="mono">${fmtMoney(b.price)}</b></div></div></div>
    <div class="dl-r">${icon('send')}<div><b>Источник</b><small>${b.source === 'telegram' ? 'Telegram Mini App' : 'Создано в CRM'} · ${esc(fmtDateTime(b.createdAt))}</small></div></div>
    ${b.comment ? `<div class="dl-r">${icon('message')}<div><b>Комментарий клиента</b><small style="color:var(--text);font-size:13px">${esc(b.comment)}</small></div></div>` : ''}
  </div>
  <div class="divider"></div>
  <div class="lbl-s" style="margin-bottom:8px">Статус</div>
  <div class="actions">${next.map((s) => `<button class="btn ${s === 'cancelled' || s === 'no_show' ? 'danger' : s === 'confirmed' || s === 'done' ? 'primary' : ''}" data-set="${s}">${ACT_LABEL[s]}</button>`).join('') || '<span class="muted">Финальный статус</span>'}</div>`;
}
export function openBookingDrawer(id) {
  let b = store.byId('bookings', id);
  if (!b) return toast({ title: 'Запись не найдена', kind: 'error' });
  let unsub;
  const d = openDrawer({
    title: `Запись ${b.id}`, head: `<span data-slot="badge">${badge('booking', b.status)}</span>`,
    body: bookingBody(b),
    footer: `<button class="btn" data-edit>${icon('pencil', 14)}Изменить / перенести</button><span class="grow"></span><button class="btn ghost" data-msg>${icon('send', 14)}Написать</button>`,
    onMount(el, api) {
      const rerender = () => { b = store.byId('bookings', id); if (!b) return api.close(); $('[data-slot=body]', el).innerHTML = bookingBody(b); $('[data-slot=badge]', el).innerHTML = badge('booking', b.status); };
      unsub = store.subscribe((e) => { if (e.type.startsWith('booking') || e.type === 'demo.reset') rerender(); });
      el.addEventListener('click', async (e) => {
        const t = e.target.closest('[data-set],[data-go],[data-edit],[data-msg]');
        if (!t) return;
        if (t.dataset.go) { api.close(); go(t.dataset.go); }
        else if (t.hasAttribute('data-edit')) openBookingForm({ booking: b });
        else if (t.hasAttribute('data-msg')) openMessageModal(b.clientId);
        else if (t.dataset.set) {
          if (t.dataset.set === 'cancelled' && !(await confirmDialog({ title: 'Отменить запись?', text: `Клиент ${client(b.clientId)?.name} получит уведомление в Telegram.`, confirm: 'Отменить запись', danger: true }))) return;
          await act(() => store.updateBooking(id, { status: t.dataset.set }));
          toast({ title: `Статус: ${STATUS_LABEL.booking[t.dataset.set]}`, text: 'Клиенту отправлено сообщение, оно в логе бота.', kind: 'ok', ms: 3500 });
        }
      });
    },
    onClose: () => unsub?.(),
  });
  return d;
}

/* ───── форма записи ───── */
export function openBookingForm({ booking, prefill = {} } = {}) {
  const S = snap();
  const edit = !!booking;
  const st = {
    clientId: booking?.clientId || prefill.clientId || '', services: new Set(booking?.serviceIds || prefill.serviceIds || []),
    masterId: booking?.masterId || prefill.masterId || 'any', date: (booking?.start || prefill.date || ymd(new Date())).slice(0, 10),
    time: booking ? fmtTime(booking.start) : prefill.time || '', comment: booking?.comment || '',
  };
  const svcs = S.services;
  const body = `
    <div class="field"><label for="bf-client">Клиент</label>
      <select class="select" id="bf-client" ${edit ? 'disabled' : ''}><option value="">Выберите клиента…</option><option value="__new">+ Новый клиент</option>${S.clients.slice().sort((a, b) => a.name.localeCompare(b.name, 'ru')).map((c) => `<option value="${c.id}" ${c.id === st.clientId ? 'selected' : ''}>${esc(c.name)} · ${esc(c.phone)}</option>`).join('')}</select></div>
    <div class="row" id="bf-new" hidden><div class="field"><label for="bf-nn">Имя и фамилия</label><input class="input" id="bf-nn" placeholder="Иван Петров"></div><div class="field"><label for="bf-np">Телефон</label><input class="input" id="bf-np" placeholder="+7 900 000-00-00"></div></div>
    <div class="field"><label>Услуги</label><div class="svc-pick">${svcs.map((s) => `<label><input type="checkbox" value="${s.id}" ${st.services.has(s.id) ? 'checked' : ''}><span class="grow">${esc(s.title)}<small>${s.durationMin} мин</small></span><span class="pr">${fmtMoney(s.price)}</span></label>`).join('')}</div></div>
    <div class="row"><div class="field"><label for="bf-master">Мастер</label><select class="select" id="bf-master"><option value="any">Любой свободный</option>${S.masters.map((m) => `<option value="${m.id}" ${m.id === st.masterId ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="bf-date">Дата</label><input class="input" type="date" id="bf-date" value="${st.date}"></div>
      <div class="field" style="max-width:128px"><label for="bf-time">Время</label><input class="input mono" type="time" step="900" id="bf-time" value="${st.time}"></div></div>
    <div class="field"><label>Свободные слоты</label><div class="slots" id="bf-slots"></div></div>
    <div class="field"><label for="bf-comment">Комментарий</label><textarea class="textarea" id="bf-comment" style="min-height:52px" placeholder="Пожелания клиента">${esc(st.comment)}</textarea></div>
    <div class="sum-line"><span id="bf-sum-l">—</span><span class="mono" id="bf-sum-r"></span></div><div class="form-err" id="bf-err"></div>`;
  const m = openModal({
    title: edit ? `Запись ${booking.id}` : 'Новая запись', wide: true, body,
    footer: `<button class="btn" data-close>Отмена</button><button class="btn primary" id="bf-ok">${edit ? 'Сохранить' : 'Создать запись'}</button>`,
    onMount(el, api) {
      const q = (s) => $(s, el);
      const upd = () => {
        st.clientId = q('#bf-client').value; st.masterId = q('#bf-master').value; st.date = q('#bf-date').value; st.time = q('#bf-time').value; st.comment = q('#bf-comment').value;
        st.services = new Set($$('.svc-pick input:checked', el).map((i) => i.value));
        q('#bf-new').hidden = st.clientId !== '__new';
        const ids = [...st.services];
        const dur = ids.length ? durationOf(S, ids) : 0;
        const price = ids.reduce((a, id) => a + (svcs.find((s) => s.id === id)?.price || 0), 0);
        const end = st.time && dur ? fmtTime(addMin(parseLocal(`${st.date}T${st.time}`), dur)) : '';
        q('#bf-sum-l').textContent = ids.length ? `${ids.length} усл. · ${dur} мин${end ? ` · до ${end}` : ''}` : 'Выберите услуги';
        q('#bf-sum-r').textContent = fmtMoney(price);
        let slots = [];
        if (ids.length && st.date) slots = store.slots({ masterId: st.masterId, date: st.date, serviceIds: ids, ignoreBookingId: booking?.id });
        const run = (list) => {
          q('#bf-slots').innerHTML = list.length ? list.map((s) => `<button type="button" data-t="${s.time}" class="${s.time === st.time ? 'on' : ''}">${s.time}</button>`).join('') : `<span class="muted" style="font-size:12px">${ids.length ? 'Нет свободных слотов на эту дату' : 'Сначала выберите услуги'}</span>`;
        };
        Promise.resolve(slots).then(run);
        let msg = '';
        if (ids.length && st.time && st.date) {
          const mid = st.masterId === 'any' ? null : st.masterId;
          if (mid) { const bad = store.check({ masterId: mid, start: `${st.date}T${st.time}`, end: toLocalISO(addMin(parseLocal(`${st.date}T${st.time}`), dur)), ignoreId: booking?.id }); msg = bad ? bad.message : ''; }
        }
        q('#bf-err').textContent = msg;
      };
      el.addEventListener('input', upd); el.addEventListener('change', upd);
      el.addEventListener('click', (e) => { const t = e.target.closest('#bf-slots button'); if (t) { q('#bf-time').value = t.dataset.t; upd(); } });
      upd();
      q('#bf-ok').addEventListener('click', async () => {
        upd();
        const ids = [...st.services];
        const err = (t) => { q('#bf-err').textContent = t; };
        if (!edit && !st.clientId) return err('Выберите клиента');
        if (!ids.length) return err('Выберите хотя бы одну услугу');
        if (!st.time) return err('Укажите время');
        let clientId = st.clientId;
        try {
          if (clientId === '__new') {
            const name = q('#bf-nn').value.trim();
            if (!name) return err('Укажите имя клиента');
            clientId = (await store.upsertClient({ name, phone: q('#bf-np').value.trim(), source: 'crm' })).id;
          }
          const start = `${st.date}T${st.time}`;
          const res = edit
            ? await store.updateBooking(booking.id, { masterId: st.masterId === 'any' ? booking.masterId : st.masterId, start, serviceIds: ids, comment: st.comment })
            : await store.createBooking({ clientId, masterId: st.masterId, serviceIds: ids, start, comment: st.comment, source: 'crm' });
          flash(res.id);
          api.close();
          toast({ title: edit ? 'Запись обновлена' : 'Запись создана', text: `${client(res.clientId)?.name} · ${fmtDate(res.start)}, ${fmtTime(res.start)}`, kind: 'ok', ms: 4000 });
        } catch (e) { err(e.message); }
      });
    },
  });
  return m;
}

/* ───── заказ ───── */
const ORDER_FLOW = { new: ['paid', 'cancelled'], paid: ['ready', 'cancelled'], ready: ['done', 'cancelled'], done: [], cancelled: ['new'] };
const ORDER_ACT = { new: 'Вернуть в новые', paid: 'Отметить оплаченным', ready: 'Готов к выдаче', done: 'Выдан клиенту', cancelled: 'Отменить' };
function orderBody(o) {
  const c = client(o.clientId);
  return `<div class="dl">
    <div class="dl-r">${avatar(c?.name, null, 36)}<div style="flex:1;min-width:0"><b>${esc(c?.name)}</b><small>${esc(c?.phone)}</small></div><button class="btn sm" data-go="clients/${esc(o.clientId)}">Профиль</button></div>
    <div class="dl-r">${icon('bag')}<div style="flex:1">${o.items.map((it) => { const p = store.byId('products', it.productId); return `<div style="display:flex;justify-content:space-between;gap:12px"><span>${esc(p?.title)} <span class="muted">× ${it.qty}</span></span><span class="mono muted">${fmtMoney(it.price * it.qty)}</span></div>`; }).join('')}<div class="divider" style="margin:8px 0"></div><div style="display:flex;justify-content:space-between"><b>Итого</b><b class="mono">${fmtMoney(o.total)}</b></div></div></div>
    <div class="dl-r">${icon('clock')}<div><b>Самовывоз</b><small>${esc(fmtDateTime(o.pickupAt))} · оформлен ${esc(fmtDateTime(o.createdAt))}</small></div></div>
  </div><div class="divider"></div><div class="lbl-s" style="margin-bottom:8px">Статус</div>
  <div class="actions">${(ORDER_FLOW[o.status] || []).map((s) => `<button class="btn ${s === 'cancelled' ? 'danger' : s === 'new' ? '' : 'primary'}" data-oset="${s}">${ORDER_ACT[s]}</button>`).join('') || '<span class="muted">Финальный статус</span>'}</div>`;
}
export function openOrderDrawer(id) {
  const o0 = store.byId('orders', id);
  if (!o0) return;
  let unsub;
  return openDrawer({
    title: `Заказ ${o0.id}`, head: `<span data-slot="badge">${badge('order', o0.status)}</span>`, body: orderBody(o0),
    onMount(el, api) {
      const rerender = () => { const o = store.byId('orders', id); if (!o) return api.close(); $('[data-slot=body]', el).innerHTML = orderBody(o); $('[data-slot=badge]', el).innerHTML = badge('order', o.status); };
      unsub = store.subscribe((e) => { if (e.type.startsWith('order') || e.type === 'demo.reset') rerender(); });
      el.addEventListener('click', async (e) => {
        const t = e.target.closest('[data-oset],[data-go]');
        if (!t) return;
        if (t.dataset.go) { api.close(); go(t.dataset.go); return; }
        await act(() => store.updateOrder(id, { status: t.dataset.oset }));
      });
    },
    onClose: () => unsub?.(),
  });
}

/* ───── сообщение клиенту в Telegram (уходит в лог бота) ───── */
export function openMessageModal(clientId) {
  const c = client(clientId);
  const quick = ['Ждём вас сегодня, всё в силе.', 'У нас освободилось окно на этой неделе — записать вас?', 'Ваш заказ готов, можно забирать.'];
  return openModal({
    title: `Сообщение · ${c?.name}`,
    body: `<div class="field"><label for="mm-t">Текст</label><textarea class="textarea" id="mm-t" placeholder="Напишите клиенту в Telegram…"></textarea></div><div class="tags">${quick.map((q) => `<button class="chip" data-q="${esc(q)}" style="border:0;cursor:pointer">${esc(q)}</button>`).join('')}</div>`,
    footer: `<button class="btn" data-close>Отмена</button><button class="btn primary" id="mm-ok">${icon('send', 14)}Отправить</button>`,
    onMount(el, api) {
      el.addEventListener('click', (e) => { const q = e.target.closest('[data-q]'); if (q) { $('#mm-t', el).value = q.dataset.q; $('#mm-t', el).focus(); } });
      $('#mm-ok', el).addEventListener('click', async () => {
        const text = $('#mm-t', el).value.trim();
        if (!text) return $('#mm-t', el).focus();
        const msg = await act(() => store.sendBotMessage({ clientId, to: 'client', text }));
        if (!msg) return;
        api.close();
        toast({ title: 'Сообщение отправлено', text: 'В демо оно появляется в логе бота.', kind: 'ok', action: { label: 'Открыть лог', run: () => go('botlog?c=' + clientId) } });
      });
    },
  });
}
export { orderSummary, empty };
