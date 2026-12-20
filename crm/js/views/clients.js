import { store, snap, go, client, master, svcTitle, cstats, orderSummary } from '../app.js';
import { esc, icon, badge, avatar, mdot, srcLabel, empty, toast, openModal, $ } from '../ui.js';
import { openBookingDrawer, openBookingForm, openOrderDrawer, openMessageModal, act } from '../components.js';
import { fmtMoney, fmtNum, fmtDate, fmtDateShort, fmtTime, fmtDateTime, allTags, plural, relDay, timeAgo, tsOf, parseLocal } from '../core.js';

export const title = 'Клиенты';
const f = { q: '', tag: '', sort: 'ltv', limit: 40 };
let tab = 'visits';

function list() {
  const S = snap();
  const q = f.q.trim().toLowerCase();
  const rows = S.clients.filter((c) => (!f.tag || c.tags.includes(f.tag)) && (!q || `${c.name} ${c.phone} ${c.username}`.toLowerCase().includes(q))).map((c) => ({ c, s: cstats(c.id) }));
  const key = { ltv: (r) => r.s.ltv, visits: (r) => r.s.visits, last: (r) => r.c.lastVisit || '', name: (r) => r.c.name, bonus: (r) => r.c.bonus };
  rows.sort((a, b) => { const x = key[f.sort](a), y = key[f.sort](b); return f.sort === 'name' ? x.localeCompare(y, 'ru') : x > y ? -1 : x < y ? 1 : 0; });
  return rows;
}
function tableHtml() {
  const rows = list(), shown = rows.slice(0, f.limit);
  if (!rows.length) return empty('users', 'Клиенты не найдены', 'Попробуйте изменить запрос или тег.');
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="sort" data-sort="name">Клиент</th><th class="hide-m">Телефон</th><th class="hide-m">Теги</th><th class="sort r" data-sort="visits">Визитов</th><th class="sort r" data-sort="ltv">LTV${f.sort === 'ltv' ? ' ↓' : ''}</th><th class="sort hide-m" data-sort="last">Последний визит</th><th class="sort r hide-m" data-sort="bonus">Бонусы</th></tr></thead><tbody>
  ${shown.map(({ c, s }) => `<tr data-id="${c.id}" data-fid="${c.id}"><td><div class="cell-p">${avatar(c.name, null, 30)}<div style="min-width:0"><b>${esc(c.name)}</b><small>@${esc(c.username)}</small></div></div></td><td class="hide-m mono muted">${esc(c.phone)}</td><td class="hide-m"><div class="tags">${c.tags.slice(0, 3).map((t) => `<span class="chip ${t === 'VIP' ? 'accent' : ''}">${esc(t)}</span>`).join('')}</div></td><td class="r mono">${s.visits}</td><td class="r mono">${fmtMoney(s.ltv)}</td><td class="hide-m muted">${c.lastVisit ? esc(relDay(c.lastVisit)) : '—'}</td><td class="r mono hide-m">${c.bonus ? fmtNum(c.bonus) : '—'}</td></tr>`).join('')}</tbody></table></div>
  ${rows.length > shown.length ? `<div class="more"><button class="btn" data-more>Показать ещё (${rows.length - shown.length})</button></div>` : ''}`;
}

function detail(id) {
  const c = client(id);
  if (!c) return `<div class="view">${empty('users', 'Клиент не найден', '', '<button class="btn" data-go="clients">К списку</button>')}</div>`;
  const S = snap(), s = cstats(id);
  const bs = S.bookings.filter((b) => b.clientId === id).sort((a, b) => b.start.localeCompare(a.start));
  const os = S.orders.filter((o) => o.clientId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const ms = S.botMessages.filter((m) => m.clientId === id && m.to === 'client').slice(-8).reverse();
  const body = tab === 'visits'
    ? (bs.map((b) => `<div class="tl-i" data-open="b:${b.id}" data-fid="${b.id}"><span class="d">${esc(fmtDateShort(b.start))}<br><span class="faint">${fmtTime(b.start)}</span></span><div><b style="font-weight:500">${esc(svcTitle(b))}</b><small>${mdot(master(b.masterId)?.color)} ${esc(master(b.masterId)?.name)} · ${fmtMoney(b.price)}</small></div>${badge('booking', b.status)}</div>`).join('') || empty('calendar', 'Визитов ещё не было'))
    : tab === 'orders'
      ? (os.map((o) => `<div class="tl-i" data-open="o:${o.id}"><span class="d">${esc(fmtDateShort(o.createdAt))}<br><span class="faint">${o.id}</span></span><div><b style="font-weight:500">${esc(orderSummary(o))}</b><small>${fmtMoney(o.total)}</small></div>${badge('order', o.status)}</div>`).join('') || empty('bag', 'Покупок ещё не было'))
      : (ms.map((m) => `<div class="tl-i" style="grid-template-columns:94px 1fr"><span class="d">${esc(timeAgo(m.ts))}</span><div style="white-space:pre-wrap">${esc(m.text)}</div></div>`).join('') || empty('message', 'Сообщений пока нет'));
  return `<div class="view"><div class="page-head"><button class="btn ghost sm" data-go="clients">${icon('left', 14)}Клиенты</button><span class="grow"></span><button class="btn" data-newb>${icon('plus', 14)}Запись</button><button class="btn primary" data-msg>${icon('send', 14)}Написать в Telegram</button></div>
  <div class="split"><div class="card profile"><div class="top">${avatar(c.name, null, 56)}<div><h3>${esc(c.name)}</h3><div class="muted">@${esc(c.username)}</div></div></div>
    <dl class="kv"><dt>Телефон</dt><dd class="mono">${esc(c.phone)}</dd><dt>Telegram ID</dt><dd class="mono">${esc(c.tgId ?? '—')}</dd><dt>Источник</dt><dd>${srcLabel(c.source)}</dd><dt>Клиент с</dt><dd>${esc(fmtDate(c.createdAt))}</dd><dt>Бонусы</dt><dd><span class="chip accent">${icon('gift', 12)}${fmtNum(c.bonus)}</span> <button class="btn ghost sm" data-bonus="100">+100</button><button class="btn ghost sm" data-bonus="-100">−100</button></dd>
    <dt>Теги</dt><dd><div class="tags">${c.tags.map((t) => `<span class="tag">${esc(t)}<button data-untag="${esc(t)}" aria-label="Убрать тег ${esc(t)}">${icon('x', 12)}</button></span>`).join('')}<button class="btn ghost sm" data-addtag>${icon('plus', 12)}Тег</button></div></dd></dl>
    <div class="divider"></div><div class="field" style="margin:0"><label for="c-notes">Заметки</label><textarea class="textarea" id="c-notes" placeholder="Предпочтения, аллергии, детали…">${esc(c.notes)}</textarea></div></div>
  <div><div class="mini-kpis"><div class="card"><div class="t">LTV</div><div class="v">${fmtMoney(s.ltv)}</div></div><div class="card"><div class="t">Визитов</div><div class="v">${s.visits}${s.noShow ? `<span class="neg" style="font-size:12px"> · ${s.noShow} неявок</span>` : ''}</div></div><div class="card"><div class="t">Средний чек</div><div class="v">${fmtMoney(s.avgCheck)}</div></div><div class="card"><div class="t">Последний визит</div><div class="v" style="font-size:15px;padding-top:3px">${c.lastVisit ? esc(relDay(c.lastVisit)) : '—'}</div></div></div>
    <div class="card"><div class="tabs" role="tablist">${[['visits', `Визиты · ${bs.length}`], ['orders', `Покупки · ${os.length}`], ['msgs', 'Сообщения бота']].map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div><div class="tl" style="max-height:520px;overflow:auto">${body}</div></div></div></div></div>`;
}

export function render(_, params, route) {
  if (route[1]) return detail(route[1]);
  const S = snap();
  return `<div class="view"><div class="page-head"><h2>Клиенты</h2><span class="sub" id="c-count">${S.clients.length}</span><span class="grow"></span></div>
    <div class="toolbar"><input class="input search auto" style="width:260px" type="search" id="f-q" placeholder="Имя, телефон, @username…" value="${esc(f.q)}" aria-label="Поиск"><select class="select auto" id="f-tag" aria-label="Тег"><option value="">Все теги</option>${allTags(S).map((t) => `<option ${f.tag === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div><div id="zone">${tableHtml()}</div></div>`;
}
export function mount(root, _, __, route) {
  const detailId = route[1];
  root.addEventListener('click', async (e) => {
    const t = e.target;
    const g = t.closest('[data-go]'); if (g) return go(g.dataset.go);
    const o = t.closest('[data-open]'); if (o) { const [k, id] = o.dataset.open.split(':'); return k === 'b' ? openBookingDrawer(id) : openOrderDrawer(id); }
    if (!detailId) {
      const so = t.closest('[data-sort]'); if (so) { f.sort = so.dataset.sort; return root.__refresh(); }
      if (t.closest('[data-more]')) { f.limit += 40; return root.__refresh(); }
      const tr = t.closest('tbody tr'); if (tr) go('clients/' + tr.dataset.id);
      return;
    }
    const tb = t.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; return root.__rerender(); }
    if (t.closest('[data-msg]')) return openMessageModal(detailId);
    if (t.closest('[data-newb]')) return openBookingForm({ prefill: { clientId: detailId } });
    const bn = t.closest('[data-bonus]'); if (bn) { const c = client(detailId); return act(() => store.upsertClient({ id: detailId, bonus: Math.max(0, c.bonus + Number(bn.dataset.bonus)) })); }
    const ut = t.closest('[data-untag]'); if (ut) { const c = client(detailId); return act(() => store.upsertClient({ id: detailId, tags: c.tags.filter((x) => x !== ut.dataset.untag) })); }
    if (t.closest('[data-addtag]')) {
      const tags = allTags(snap());
      openModal({ title: 'Добавить тег', body: `<div class="field"><label for="tg-i">Тег</label><input class="input" id="tg-i" list="tg-l" placeholder="VIP, Борода…" autofocus><datalist id="tg-l">${tags.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></div>`, footer: '<button class="btn" data-close>Отмена</button><button class="btn primary" id="tg-ok">Добавить</button>',
        onMount(el, api) { const ok = () => { const v = $('#tg-i', el).value.trim(); if (!v) return; const c = client(detailId); if (!c.tags.includes(v)) act(() => store.upsertClient({ id: detailId, tags: [...c.tags, v] })); api.close(); }; $('#tg-ok', el).onclick = ok; $('#tg-i', el).addEventListener('keydown', (ev) => ev.key === 'Enter' && ok()); } });
    }
  });
  if (detailId) {
    root.addEventListener('change', (e) => { if (e.target.id === 'c-notes') { store.upsertClient({ id: detailId, notes: e.target.value }); toast({ title: 'Заметка сохранена', kind: 'ok', ms: 1800 }); } });
    return;
  }
  const zone = root.querySelector('#zone');
  root.__refresh = () => { zone.innerHTML = tableHtml(); const n = list().length; root.querySelector('#c-count').textContent = n; };
  root.querySelector('#f-q').addEventListener('input', (e) => { f.q = e.target.value; f.limit = 40; root.__refresh(); });
  root.querySelector('#f-tag').addEventListener('change', (e) => { f.tag = e.target.value; f.limit = 40; root.__refresh(); });
}
