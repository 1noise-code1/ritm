import { store, snap, client, go, applyFlash } from '../app.js';
import { esc, icon, avatar, empty, tgText } from '../ui.js';
import { fmtDate, fmtDateShort, fmtTime, timeAgo, relDay } from '../core.js';

export const title = 'Лог бота';
let selected = 'all';
const convs = () => {
  const S = snap();
  const by = new Map();
  for (const m of S.botMessages) { const k = m.to === 'owner' ? 'owner' : m.clientId; (by.get(k) || by.set(k, []).get(k)).push(m); }
  const rows = [...by.entries()].map(([k, list]) => ({ k, list, last: list[list.length - 1] })).sort((a, b) => b.last.ts - a.last.ts);
  return rows;
};
const nameOf = (k) => (k === 'owner' ? 'Владелец' : client(k)?.name || 'Клиент');
function feed(k) {
  const S = snap();
  const list = (k === 'all' ? S.botMessages : S.botMessages.filter((m) => (k === 'owner' ? m.to === 'owner' : m.clientId === k && m.to === 'client'))).slice(-120);
  if (!list.length) return empty('message', 'Сообщений нет', 'Здесь появится всё, что бот отправил клиентам и владельцу.');
  let day = '', out = '';
  for (const m of list) {
    const d = new Date(m.ts), ds = d.toDateString();
    if (ds !== day) { day = ds; out += `<div class="day">${esc(relDay(d))}</div>`; }
    const who = k === 'all' ? (m.to === 'owner' ? 'Владельцу' : 'Клиенту · ' + nameOf(m.clientId)) : '';
    out += `<div class="tg-msg ${m.to === 'owner' ? 'me' : ''}" data-fid="${m.id}">${who ? `<span class="nm">${esc(who)}</span>` : ''}${tgText(m.text)}<time>${fmtTime(d)}</time></div>${m.buttons?.length ? `<div class="tg-btns" style="align-self:${m.to === 'owner' ? 'flex-end' : 'flex-start'}"><div class="row">${m.buttons.map((b) => `<span>${esc(b.text)}</span>`).join('')}</div></div>` : ''}`;
  }
  return out;
}
export function render(_, params) {
  if (params?.get('c')) selected = params.get('c');
  const rows = convs();
  const all = snap().botMessages.length;
  return `<div class="view"><div class="page-head"><h2>Лог бота</h2><span class="sub">что бот отправил клиентам и владельцу</span></div>
  <div class="card chat ${selected !== 'all' ? 'in-conv' : ''}" id="chat"><div class="chat-l"><button class="conv" data-k="all" aria-selected="${selected === 'all'}"><span class="av" style="--sz:36px;--ac:var(--accent)">${icon('message', 16)}</span><span class="grow"><b>Все сообщения <time>${all}</time></b><small>Общий поток</small></span></button>
  ${rows.map((r) => `<button class="conv" data-k="${esc(r.k)}" aria-selected="${selected === r.k}">${r.k === 'owner' ? `<span class="av" style="--sz:36px;--ac:var(--teal)">${icon('bell', 16)}</span>` : avatar(nameOf(r.k), null, 36)}<span class="grow"><b>${esc(nameOf(r.k))}<time>${esc(timeAgo(r.last.ts))}</time></b><small>${esc(r.last.text.replace(/\n/g, ' '))}</small></span></button>`).join('')}</div>
  <div class="chat-r"><div class="chat-head"><button class="btn ghost icon sm chat-back" data-k="all" aria-label="Назад">${icon('left')}</button><b>${esc(selected === 'all' ? 'Все сообщения' : nameOf(selected))}</b>${selected !== 'all' && selected !== 'owner' ? `<button class="btn sm" style="margin-left:auto" data-prof>Профиль</button>` : ''}</div><div class="chat-feed" id="chat-feed">${feed(selected)}</div></div></div></div>`;
}
export function mount(root) {
  const fd = root.querySelector('#chat-feed');
  fd.scrollTop = fd.scrollHeight;
  root.addEventListener('click', (e) => {
    const k = e.target.closest('[data-k]'); if (k) { selected = k.dataset.k; return root.__rerender(); }
    if (e.target.closest('[data-prof]')) go('clients/' + selected);
  });
}
export const afterRender = (root) => { const fd = root.querySelector('#chat-feed'); if (fd) fd.scrollTop = fd.scrollHeight; };
