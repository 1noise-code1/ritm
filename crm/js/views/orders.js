import { store, snap, client, orderSummary } from '../app.js';
import { esc, icon, badge, avatar, empty } from '../ui.js';
import { openOrderDrawer, act } from '../components.js';
import { fmtMoney, fmtDateTime, ORDER_STATUSES, STATUS_LABEL, fmtDateShort, fmtTime } from '../core.js';

export const title = 'Заказы';
let mode = 'kanban';

function card(o) {
  const c = client(o.clientId);
  return `<div class="kcard" draggable="true" data-id="${o.id}" data-fid="${o.id}" tabindex="0"><div class="top"><span>${o.id}</span><span style="margin-left:auto">${esc(fmtDateShort(o.createdAt))}</span></div><div class="nm">${esc(c?.name)}</div><div class="it">${esc(orderSummary(o))}</div><div class="bt"><span>${icon('clock', 12)} ${esc(fmtDateShort(o.pickupAt))}, ${fmtTime(o.pickupAt)}</span><b>${fmtMoney(o.total)}</b></div></div>`;
}
function board() {
  const S = snap();
  return `<div class="kan">${ORDER_STATUSES.map((s) => {
    const list = S.orders.filter((o) => o.status === s).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, s === 'done' || s === 'cancelled' ? 12 : 99);
    const sum = S.orders.filter((o) => o.status === s).reduce((a, o) => a + o.total, 0);
    return `<section class="kcol" data-status="${s}" aria-label="${STATUS_LABEL.order[s]}"><div class="kcol-h" data-s="${s}"><span class="badge" data-s="${s}"><i></i>${STATUS_LABEL.order[s]}</span><span class="cnt">${S.orders.filter((o) => o.status === s).length}</span></div><div class="kcards">${list.map(card).join('') || '<div class="kempty">Пусто</div>'}</div><div class="kcol-h"><span class="sum">${fmtMoney(sum)}</span></div></section>`;
  }).join('')}</div>`;
}
function table() {
  const S = snap();
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Заказ</th><th>Клиент</th><th class="hide-m">Состав</th><th>Самовывоз</th><th class="r">Сумма</th><th>Статус</th></tr></thead><tbody>${S.orders.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((o) => `<tr data-id="${o.id}" data-fid="${o.id}"><td class="mono">${o.id}</td><td><div class="cell-p">${avatar(client(o.clientId)?.name, null, 26)}<b>${esc(client(o.clientId)?.name)}</b></div></td><td class="hide-m muted" style="max-width:260px;overflow:hidden;text-overflow:ellipsis">${esc(orderSummary(o))}</td><td class="mono">${esc(fmtDateTime(o.pickupAt))}</td><td class="r mono">${fmtMoney(o.total)}</td><td>${badge('order', o.status)}</td></tr>`).join('')}</tbody></table></div>`;
}
export function render() {
  const n = snap().orders.filter((o) => o.status === 'new').length;
  return `<div class="view"><div class="page-head"><h2>Заказы</h2><span class="sub">${n ? `${n} новых` : 'новых нет'}</span><span class="grow"></span>
    <div class="seg" role="group" aria-label="Вид"><button data-mode="kanban" aria-pressed="${mode === 'kanban'}">Канбан</button><button data-mode="table" aria-pressed="${mode === 'table'}">Таблица</button></div></div>
    ${snap().orders.length ? (mode === 'kanban' ? board() : table()) : empty('bag', 'Заказов пока нет', 'Новые заказы из Mini App появятся здесь мгновенно.')}</div>`;
}
export function mount(root) {
  root.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mode]'); if (m) { mode = m.dataset.mode; return root.__rerender(); }
    const c = e.target.closest('.kcard, tbody tr'); if (c) openOrderDrawer(c.dataset.id);
  });
  root.addEventListener('keydown', (e) => { const c = e.target.closest?.('.kcard'); if (c && e.key === 'Enter') openOrderDrawer(c.dataset.id); });
  let dragId = null;
  root.addEventListener('dragstart', (e) => { const c = e.target.closest('.kcard'); if (!c) return; dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); });
  root.addEventListener('dragend', () => { root.querySelectorAll('.dragging').forEach((x) => x.classList.remove('dragging')); root.querySelectorAll('.over').forEach((x) => x.classList.remove('over')); dragId = null; });
  root.addEventListener('dragover', (e) => { const col = e.target.closest('.kcol'); if (!col || !dragId) return; e.preventDefault(); root.querySelectorAll('.over').forEach((x) => x !== col && x.classList.remove('over')); col.classList.add('over'); });
  root.addEventListener('drop', async (e) => {
    const col = e.target.closest('.kcol'); if (!col || !dragId) return; e.preventDefault();
    const id = dragId, status = col.dataset.status; dragId = null;
    if (store.byId('orders', id).status !== status) await act(() => store.updateOrder(id, { status }));
  });
}
