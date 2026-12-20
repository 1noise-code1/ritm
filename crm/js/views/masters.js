import { store, snap, client, svcTitle, stats, go } from '../app.js';
import { esc, icon, avatar } from '../ui.js';
import { openBookingDrawer } from '../components.js';
import { fmtMoney, fmtTime, fmtWeekday, ymd, addDays, isoWeekday, parseLocal } from '../core.js';

export const title = 'Мастера';
const WD = ['', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export function render() {
  const S = snap(), n = new Date();
  const days = Array.from({ length: 7 }, (_, i) => addDays(n, i));
  const wk = stats({ from: ymd(n), to: ymd(addDays(n, 6)) });
  const m30 = stats({ from: ymd(addDays(n, -29)), to: ymd(n) });
  return `<div class="view"><div class="page-head"><h2>Мастера</h2><span class="sub">загрузка на ближайшие 7 дней</span></div><div class="masters">${S.masters.map((m) => {
    const cells = days.map((d) => {
      const works = m.workDays.includes(isoWeekday(d));
      const s = stats({ from: ymd(d), to: ymd(d) });
      const pc = works ? s.load[m.id] : 0;
      return `<div class="wd ${works ? '' : 'off'} ${ymd(d) === ymd(n) ? 'today' : ''}">${fmtWeekday(d)}<div class="cell" style="--mc:${m.color}">${works ? `<i style="height:${pc}%"></i><span>${pc}</span>` : ''}</div></div>`;
    }).join('');
    const next = S.bookings.filter((b) => b.masterId === m.id && (b.status === 'new' || b.status === 'confirmed') && parseLocal(b.end) > n).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 3);
    return `<div class="card mcard" style="--mc:${m.color}"><div class="top">${avatar(m.name, m.color, 48)}<div style="flex:1"><h3>${esc(m.name)}</h3><div class="muted">${esc(m.role)}</div></div><span class="chip">${icon('star', 12)}${m.rating}</span></div>
      <dl class="kv" style="grid-template-columns:90px 1fr"><dt>График</dt><dd>${m.workDays.map((d) => WD[d]).join(' · ')}</dd><dt>Часы</dt><dd class="mono">${m.hours.start}–${m.hours.end}</dd><dt>Загрузка 30 дн.</dt><dd class="mono">${m30.load[m.id]}%</dd></dl>
      <div class="week">${cells}</div>
      <div class="lbl-s" style="margin-bottom:4px">Ближайшие записи</div>${next.map((b) => `<div class="li" style="padding:6px 0" data-open="${b.id}"><span class="t">${fmtTime(b.start)}</span><div class="grow"><b>${esc(client(b.clientId)?.name)}</b><small>${esc(svcTitle(b))}</small></div><span class="end">${esc(fmtWeekday(b.start))}</span></div>`).join('') || '<div class="muted" style="font-size:12px">Свободен</div>'}
      <div style="margin-top:12px"><button class="btn sm" data-cal="${m.id}">${icon('calendar', 14)}Открыть в календаре</button></div></div>`;
  }).join('')}</div></div>`;
}
export function mount(root) {
  root.addEventListener('click', (e) => {
    const o = e.target.closest('[data-open]'); if (o) return openBookingDrawer(o.dataset.open);
    if (e.target.closest('[data-cal]')) go('calendar');
  });
}
