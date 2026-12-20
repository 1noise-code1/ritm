import { store, snap, client, master, svcTitle, flash } from '../app.js';
import { esc, icon, badge, avatar, mdot, srcLabel, empty, toast } from '../ui.js';
import { openBookingDrawer, openBookingForm, act } from '../components.js';
import { fmtMoney, fmtDateShort, fmtTime, fmtWeekday, ymd, addDays, STATUS_LABEL, BOOKING_STATUSES, plural, relDay } from '../core.js';

export const title = 'Записи';
const f = { q: '', s: '', m: '', src: '', from: '', to: '', sort: 'start', dir: -1, limit: 50 };
const sel = new Set();

function filtered() {
  const S = snap();
  const q = f.q.trim().toLowerCase();
  const list = S.bookings.filter((b) => {
    if (f.s && b.status !== f.s) return false;
    if (f.m && b.masterId !== f.m) return false;
    if (f.src && b.source !== f.src) return false;
    const d = b.start.slice(0, 10);
    if (f.from && d < f.from) return false;
    if (f.to && d > f.to) return false;
    if (q) { const c = client(b.clientId); if (!(`${c?.name} ${c?.phone} ${svcTitle(b)} ${b.id}`).toLowerCase().includes(q)) return false; }
    return true;
  });
  const key = { start: (b) => b.start, client: (b) => client(b.clientId)?.name || '', price: (b) => b.price, status: (b) => b.status };
  list.sort((a, b) => { const x = key[f.sort](a), y = key[f.sort](b); return (x > y ? 1 : x < y ? -1 : 0) * f.dir; });
  return list;
}
const th = (k, label, cls = '') => `<th class="sort ${cls}" data-sort="${k}" aria-sort="${f.sort === k ? (f.dir > 0 ? 'ascending' : 'descending') : 'none'}">${label}${f.sort === k ? (f.dir > 0 ? ' ↑' : ' ↓') : ''}</th>`;

function tableHtml() {
  const list = filtered();
  const shown = list.slice(0, f.limit);
  if (!list.length) return empty('search', 'Ничего не найдено', 'Измените фильтры или поисковый запрос.', '<button class="btn" data-reset>Сбросить фильтры</button>');
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="chk"><input type="checkbox" data-all aria-label="Выбрать все"></th>${th('start', 'Дата и время')}${th('client', 'Клиент')}<th class="hide-m">Услуги</th><th class="hide-m">Мастер</th>${th('price', 'Сумма', 'r')}${th('status', 'Статус')}<th class="hide-m">Источник</th></tr></thead><tbody>
  ${shown.map((b) => { const c = client(b.clientId), m = master(b.masterId); return `<tr data-id="${b.id}" data-fid="${b.id}"><td class="chk"><input type="checkbox" data-sel="${b.id}" ${sel.has(b.id) ? 'checked' : ''} aria-label="Выбрать ${b.id}"></td><td><span class="mono">${fmtTime(b.start)}</span> <span class="muted">${esc(relDay(b.start))}</span></td><td><div class="cell-p">${avatar(c?.name, m?.color, 26)}<b>${esc(c?.name)}</b></div></td><td class="hide-m muted" style="max-width:240px;overflow:hidden;text-overflow:ellipsis">${esc(svcTitle(b))}</td><td class="hide-m">${mdot(m?.color)} ${esc(m?.name.split(' ')[0])}</td><td class="r mono">${fmtMoney(b.price)}</td><td>${badge('booking', b.status)}</td><td class="hide-m">${srcLabel(b.source)}</td></tr>`; }).join('')}</tbody></table></div>
  ${list.length > shown.length ? `<div class="more"><button class="btn" data-more>Показать ещё (${list.length - shown.length})</button></div>` : ''}`;
}
const bulkHtml = () => (sel.size ? `<div class="bulk"><b>${sel.size} ${plural(sel.size, ['выбрана', 'выбраны', 'выбрано'])}</b><span class="grow"></span>${['confirmed', 'done', 'cancelled'].map((s) => `<button class="btn sm ${s === 'cancelled' ? 'danger' : ''}" data-bulk="${s}">${{ confirmed: 'Подтвердить', done: 'Выполнено', cancelled: 'Отменить' }[s]}</button>`).join('')}<button class="btn ghost sm" data-clear>Снять выделение</button></div>` : '');

export function render(_, params) {
  if (params?.get('s') !== null && params?.get('s') !== undefined) { f.s = params.get('s') || ''; }
  const S = snap();
  const cnt = (s) => S.bookings.filter((b) => b.status === s).length;
  return `<div class="view"><div class="page-head"><h2>Записи</h2><span class="sub" id="b-count"></span><span class="grow"></span><button class="btn primary" data-new>${icon('plus', 14)}Запись</button></div>
  <div class="toolbar"><input class="input search auto" style="width:230px" type="search" placeholder="Клиент, телефон, услуга…" id="f-q" value="${esc(f.q)}" aria-label="Поиск">
    <div class="seg" id="f-s" role="group" aria-label="Статус"><button data-v="" aria-pressed="${!f.s}">Все</button>${BOOKING_STATUSES.map((s) => `<button data-v="${s}" aria-pressed="${f.s === s}">${STATUS_LABEL.booking[s]}${s === 'new' && cnt('new') ? ` <span class="mono muted">${cnt('new')}</span>` : ''}</button>`).join('')}</div></div>
  <div class="toolbar"><select class="select auto" id="f-m" aria-label="Мастер"><option value="">Все мастера</option>${S.masters.map((m) => `<option value="${m.id}" ${f.m === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
    <select class="select auto" id="f-src" aria-label="Источник"><option value="">Любой источник</option><option value="telegram" ${f.src === 'telegram' ? 'selected' : ''}>Telegram</option><option value="crm" ${f.src === 'crm' ? 'selected' : ''}>CRM</option></select>
    <input class="input auto" type="date" id="f-from" value="${f.from}" aria-label="С даты"><span class="muted">—</span><input class="input auto" type="date" id="f-to" value="${f.to}" aria-label="По дату">
    <button class="btn ghost sm" data-preset="today">Сегодня</button><button class="btn ghost sm" data-preset="week">Эта неделя</button><button class="btn ghost sm" data-preset="future">Будущие</button></div>
  <div id="bulk">${bulkHtml()}</div><div id="zone">${tableHtml()}</div></div>`;
}

export function mount(root) {
  const zone = root.querySelector('#zone');
  const upd = () => { zone.innerHTML = tableHtml(); root.querySelector('#bulk').innerHTML = bulkHtml(); const n = filtered().length; root.querySelector('#b-count').textContent = `${n} ${plural(n, ['запись', 'записи', 'записей'])}`; };
  root.__refresh = upd; upd();
  const bind = (id, key, ev = 'change') => root.querySelector(id).addEventListener(ev, (e) => { f[key] = e.target.value; f.limit = 50; upd(); });
  bind('#f-q', 'q', 'input'); bind('#f-m', 'm'); bind('#f-src', 'src'); bind('#f-from', 'from'); bind('#f-to', 'to');
  root.addEventListener('click', async (e) => {
    const t = e.target;
    const seg = t.closest('#f-s button'); if (seg) { f.s = seg.dataset.v; root.querySelectorAll('#f-s button').forEach((b) => b.setAttribute('aria-pressed', b === seg)); f.limit = 50; return upd(); }
    if (t.closest('[data-new]')) return openBookingForm();
    const pr = t.closest('[data-preset]');
    if (pr) { const n = new Date(); const p = pr.dataset.preset; f.from = p === 'week' ? ymd(addDays(n, 1 - (n.getDay() || 7))) : ymd(n); f.to = p === 'today' ? ymd(n) : p === 'week' ? ymd(addDays(n, 7 - (n.getDay() || 7))) : ''; root.querySelector('#f-from').value = f.from; root.querySelector('#f-to').value = f.to; return upd(); }
    if (t.closest('[data-reset]')) { Object.assign(f, { q: '', s: '', m: '', src: '', from: '', to: '' }); root.__rerender(); return; }
    if (t.closest('[data-more]')) { f.limit += 50; return upd(); }
    const so = t.closest('[data-sort]'); if (so) { const k = so.dataset.sort; f.dir = f.sort === k ? -f.dir : k === 'start' ? -1 : 1; f.sort = k; return upd(); }
    if (t.matches('[data-all]')) { filtered().slice(0, f.limit).forEach((b) => (t.checked ? sel.add(b.id) : sel.delete(b.id))); return upd(); }
    if (t.matches('[data-sel]')) { t.checked ? sel.add(t.dataset.sel) : sel.delete(t.dataset.sel); root.querySelector('#bulk').innerHTML = bulkHtml(); return; }
    if (t.closest('[data-clear]')) { sel.clear(); return upd(); }
    const bk = t.closest('[data-bulk]');
    if (bk) {
      let n = 0;
      for (const id of [...sel]) { const r = await act(() => store.updateBooking(id, { status: bk.dataset.bulk })); if (r) n++; }
      sel.clear(); upd();
      return toast({ title: `Обновлено записей: ${n}`, text: `Статус: ${STATUS_LABEL.booking[bk.dataset.bulk]}`, kind: 'ok', ms: 3500 });
    }
    const tr = t.closest('tbody tr'); if (tr && !t.closest('.chk')) openBookingDrawer(tr.dataset.id);
  });
}
