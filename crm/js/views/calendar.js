import { store, snap, client, master, svcTitle, isMobile, flash } from '../app.js';
import { esc, icon, avatar, toast } from '../ui.js';
import { openBookingDrawer, openBookingForm } from '../components.js';
import { fmtDateLong, fmtMonthYear, fmtDateShort, fmtWeekday, fmtTime, ymd, addDays, addMin, parseLocal, toLocalISO, startOfDay, isoWeekday, hmToMin, minToHm, minutesOfDay, plural } from '../core.js';

const HH = 64; // px на час
const PXM = HH / 60;
const st = { date: ymd(new Date()), view: 'day', masterId: null };
let dragging = false;
export const isDragging = () => dragging;
export const title = 'Календарь';

const dayStart = () => Math.min(...snap().masters.map((m) => hmToMin(m.hours.start)));
const dayEnd = () => Math.max(...snap().masters.map((m) => hmToMin(m.hours.end)));

function columns() {
  const S = snap(), d = parseLocal(st.date);
  const mob = isMobile();
  if (!st.masterId) st.masterId = S.masters[0].id;
  if (st.view === 'week') {
    const mon = addDays(d, 1 - isoWeekday(d));
    return Array.from({ length: 7 }, (_, i) => { const x = addDays(mon, i); return { key: ymd(x), masterId: st.masterId, date: ymd(x), label: fmtWeekday(x), sub: fmtDateShort(x), today: ymd(x) === ymd(new Date()) }; });
  }
  const ms = mob ? S.masters.filter((m) => m.id === st.masterId) : S.masters;
  return ms.map((m) => ({ key: m.id, masterId: m.id, date: st.date, label: m.name, sub: m.role, m, today: false }));
}

function shiftLabel() {
  const d = parseLocal(st.date);
  if (st.view === 'day') return fmtDateLong(d);
  const mon = addDays(d, 1 - isoWeekday(d)), sun = addDays(mon, 6);
  return `${fmtDateShort(mon)} – ${fmtDateShort(sun)}, ${fmtMonthYear(sun).split(' ').pop()}`;
}

function evHtml(b, t0) {
  const m = master(b.masterId), c = client(b.clientId);
  const top = (minutesOfDay(b.start) - t0) * PXM, h = (minutesOfDay(b.end) - minutesOfDay(b.start)) * PXM - 2;
  const tall = h > 44;
  return `<div class="ev s-${b.status}" data-id="${b.id}" data-fid="${b.id}" tabindex="0" role="button" aria-label="${esc(c?.name)}, ${fmtTime(b.start)}" style="--mc:${m?.color};--c:var(--${b.status === 'confirmed' ? 'teal' : b.status === 'done' ? 'green' : b.status === 'no_show' ? 'red' : 'blue'});top:${top}px;height:${h}px">
    <span class="st"></span>${tall ? `<span class="tm">${fmtTime(b.start)}–${fmtTime(b.end)}</span>` : ''}<b>${h <= 44 ? `<span class="tm">${fmtTime(b.start)}</span> ` : ''}${esc(c?.name)}</b>${h > 62 ? `<span class="sv">${esc(svcTitle(b))}</span>` : ''}</div>`;
}

export function render() {
  const S = snap(), t0 = dayStart(), t1 = dayEnd(), H = (t1 - t0) * PXM;
  const cols = columns();
  const mob = isMobile();
  const todayStr = ymd(new Date());
  const hours = []; for (let m = Math.ceil(t0 / 60) * 60; m <= t1; m += 60) hours.push(m);
  const dayCount = S.bookings.filter((b) => b.start.startsWith(st.date) && b.status !== 'cancelled').length;
  const colHtml = cols.map((c) => {
    const m = S.masters.find((x) => x.id === c.masterId);
    const works = m.workDays.includes(isoWeekday(parseLocal(c.date)));
    const evs = S.bookings.filter((b) => b.masterId === c.masterId && b.start.startsWith(c.date) && b.status !== 'cancelled');
    const topShade = works ? Math.max(0, (hmToMin(m.hours.start) - t0) * PXM) : 0, botShade = works ? Math.max(0, (t1 - hmToMin(m.hours.end)) * PXM) : 0;
    return `<div class="cal-col${works ? '' : ' off'}" data-col="${c.key}" data-master="${c.masterId}" data-date="${c.date}">${works ? `${topShade ? `<div class="shade-t" style="top:0;height:${topShade}px"></div>` : ''}${botShade ? `<div class="shade-b" style="bottom:0;height:${botShade}px"></div>` : ''}${evs.map((b) => evHtml(b, t0)).join('')}` : `<div class="shade">Выходной</div>`}${c.date === todayStr && works ? '<div class="nowline" id="nowline"></div>' : ''}</div>`;
  }).join('');
  return `<div class="cal view">
    <div class="cal-bar">
      <button class="btn icon" data-nav="-1" aria-label="Назад">${icon('left')}</button><button class="btn icon" data-nav="1" aria-label="Вперёд">${icon('right')}</button>
      <button class="btn" data-nav="today">Сегодня</button><h2>${esc(shiftLabel())}</h2>
      <span class="muted hide-m" style="font-size:12px">${st.view === 'day' ? `${dayCount} ${plural(dayCount, ['запись', 'записи', 'записей'])}` : ''}</span><span class="grow"></span>
      <div class="seg" role="group" aria-label="Вид"><button data-view="day" aria-pressed="${st.view === 'day'}">День</button><button data-view="week" aria-pressed="${st.view === 'week'}">Неделя</button></div>
      <button class="btn primary" data-new>${icon('plus', 14)}<span>Запись</span></button>
    </div>
    ${mob || st.view === 'week' ? `<div class="mchips" style="${st.view === 'week' && !mob ? 'display:flex' : ''}">${S.masters.map((m) => `<div class="seg" style="border:0;padding:0"><button data-master="${m.id}" aria-pressed="${st.masterId === m.id}" style="--mc:${m.color}"><i class="dot"></i>${esc(m.name.split(' ')[0])}</button></div>`).join('')}</div>` : ''}
    <div class="cal-scroll" data-keep-scroll="cal"><div class="cal-grid" style="--n:${cols.length};--h:${H}px;--hh:${HH}px">
      <div class="cal-h corner"></div>${cols.map((c) => `<div class="cal-h ${c.today ? 'today' : ''}">${c.m ? avatar(c.label, c.m.color, 26) : ''}<div><b>${esc(st.view === 'week' ? c.label : c.label.split(' ')[0] + ' ' + (c.label.split(' ')[1] || ''))}</b><small>${esc(c.sub)}</small></div></div>`).join('')}
      <div class="cal-axis">${hours.map((m) => `<span style="top:${(m - t0) * PXM}px">${minToHm(m)}</span>`).join('')}</div>${colHtml}
    </div></div></div>`;
}

export function mount(root) {
  const scroll = root.querySelector('.cal-scroll');
  const t0 = dayStart(), t1 = dayEnd();
  // начальная прокрутка к текущему времени
  if (!scroll.dataset.restored) {
    const nm = new Date().getHours() * 60 + new Date().getMinutes();
    scroll.scrollTop = Math.max(0, (Math.min(Math.max(nm, t0), t1) - t0) * PXM - 160);
  }
  const placeNow = () => { const l = root.querySelector('#nowline'); if (!l) return; const n = new Date(); const m = n.getHours() * 60 + n.getMinutes(); l.style.top = ((m - t0) * PXM) + 'px'; l.style.display = m < t0 || m > t1 ? 'none' : ''; };
  placeNow();
  const timer = setInterval(placeNow, 30000);
  const rerender = () => root.__rerender?.();
  const mq = matchMedia('(max-width: 760px)'); mq.addEventListener('change', rerender);

  root.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-nav]');
    if (nav) { const step = st.view === 'week' ? 7 : 1; st.date = nav.dataset.nav === 'today' ? ymd(new Date()) : ymd(addDays(parseLocal(st.date), Number(nav.dataset.nav) * step)); return rerender(); }
    const v = e.target.closest('[data-view]'); if (v) { st.view = v.dataset.view; return rerender(); }
    const mm = e.target.closest('button[data-master]'); if (mm) { st.masterId = mm.dataset.master; return rerender(); }
    if (e.target.closest('[data-new]')) return openBookingForm({ prefill: { date: st.date, masterId: isMobile() || st.view === 'week' ? st.masterId : undefined } });
  });
  // клик по пустому месту — новая запись
  root.addEventListener('click', (e) => {
    if (e.target.closest('.ev') || e.target.closest('.shade')) return;
    const col = e.target.closest('.cal-col'); if (!col) return;
    const r = col.getBoundingClientRect();
    const min = Math.floor((e.clientY - r.top) / PXM / 15) * 15 + t0;
    openBookingForm({ prefill: { masterId: col.dataset.master, date: col.dataset.date, time: minToHm(min) } });
  });
  root.addEventListener('keydown', (e) => { const ev = e.target.closest?.('.ev'); if (ev && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openBookingDrawer(ev.dataset.id); } });

  /* перетаскивание */
  root.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.ev'); if (!el || e.button !== 0) return;
    const b = store.byId('bookings', el.dataset.id); if (!b) return;
    const dur = minutesOfDay(b.end) - minutesOfDay(b.start);
    const rect = el.getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY, offY = e.clientY - rect.top;
    let ghost, drop, started = false, target = null;
    const m = master(b.masterId);
    const cols = () => [...root.querySelectorAll('.cal-col')];
    const move = (ev) => {
      if (!started) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        started = true; dragging = true;
        el.classList.add('is-drag');
        ghost = document.createElement('div'); ghost.className = 'ev-ghost';
        ghost.style.cssText = `--mc:${m.color};width:${rect.width}px;height:${rect.height}px`;
        ghost.innerHTML = `<span class="tm"></span><b>${esc(client(b.clientId)?.name)}</b>`;
        document.body.appendChild(ghost);
        drop = document.createElement('div'); drop.className = 'drop';
        document.body.style.cursor = 'grabbing';
      }
      ghost.style.transform = `translate(${ev.clientX - rect.width / 2}px, ${ev.clientY - offY}px)`;
      // автопрокрутка
      const sr = scroll.getBoundingClientRect();
      if (ev.clientY > sr.bottom - 40) scroll.scrollTop += 14; else if (ev.clientY < sr.top + 60) scroll.scrollTop -= 14;
      const col = cols().find((c) => { const r = c.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX < r.right; });
      if (!col) { target = null; drop.remove(); return; }
      const cr = col.getBoundingClientRect();
      let min = Math.round(((ev.clientY - offY - cr.top) / PXM) / 15) * 15 + t0;
      min = Math.max(t0, Math.min(t1 - dur, min));
      const start = `${col.dataset.date}T${minToHm(min)}`;
      const end = toLocalISO(addMin(parseLocal(start), dur));
      const bad = store.check({ masterId: col.dataset.master, start, end, ignoreId: b.id });
      target = { col, start, end, masterId: col.dataset.master, bad };
      if (drop.parentNode !== col) col.appendChild(drop);
      drop.className = 'drop' + (bad ? ' bad' : '');
      drop.style.top = (min - t0) * PXM + 'px'; drop.style.height = dur * PXM - 2 + 'px';
      drop.innerHTML = `${minToHm(min)}–${minToHm(min + dur)}${bad ? `<small>${esc(bad.message)}</small>` : ''}`;
      ghost.querySelector('.tm').textContent = `${minToHm(min)}–${minToHm(min + dur)}`;
    };
    const up = async () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (!started) return openBookingDrawer(b.id);
      ghost.remove(); drop.remove(); el.classList.remove('is-drag'); document.body.style.cursor = '';
      // подавить click по пустому месту
      const stop = (x) => { x.stopPropagation(); }; window.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', stop, true), 50);
      dragging = false;
      if (!target) return;
      if (target.bad) return toast({ title: 'Нельзя перенести', text: target.bad.message, kind: 'error' });
      if (target.start === b.start && target.masterId === b.masterId) return;
      try {
        await store.updateBooking(b.id, { masterId: target.masterId, start: target.start, end: target.end });
        flash(b.id);
        toast({ title: 'Запись перенесена', text: `${client(b.clientId)?.name} → ${fmtTime(target.start)}, ${master(target.masterId).name.split(' ')[0]}. Клиент уведомлён.`, kind: 'ok', ms: 4000 });
      } catch (err) { toast({ title: 'Нельзя перенести', text: err.message, kind: 'error' }); }
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  });
  return () => { clearInterval(timer); mq.removeEventListener('change', rerender); };
}
