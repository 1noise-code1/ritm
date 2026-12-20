import { store, snap, go, client, master, svcTitle, stats, orderSummary, applyFlash } from '../app.js';
import { esc, icon, avatar, mdot, empty } from '../ui.js';
import { openBookingDrawer, openOrderDrawer } from '../components.js';
import { fmtMoney, fmtNum, fmtDate, fmtDateShort, fmtTime, ymd, addDays, parseLocal, tsOf, timeAgo, fmtCount, relDay } from '../core.js';

let metric = 'revenue';
const now = () => new Date();
const delta = (cur, prev) => (prev ? Math.round(((cur - prev) / prev) * 100) : null);
const dTxt = (d, suffix = 'к пред. 7 дн.') => (d === null ? '' : `<span class="${d >= 0 ? 'pos' : 'neg'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d)}%</span> ${suffix}`);

function spark(vals, color = 'var(--text)') {
  const w = 96, h = 22, max = Math.max(...vals, 1), min = Math.min(...vals, 0);
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * w, h - 4 - ((v - min) / (max - min || 1)) * (h - 8)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  const last = pts.at(-1);
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" opacity=".7"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.5" fill="var(--accent)"/></svg>`;
}

function kpiData() {
  const n = now(), t = ymd(n);
  const today = stats({ from: t, to: t });
  const w = stats({ from: ymd(addDays(n, -6)), to: t });
  const pw = stats({ from: ymd(addDays(n, -13)), to: ymd(addDays(n, -7)) });
  const m30 = stats({ from: ymd(addDays(n, -29)), to: t });
  return { today, w, pw, m30 };
}

function upcoming() {
  const n = now();
  return snap().bookings.filter((b) => (b.status === 'new' || b.status === 'confirmed') && parseLocal(b.end) > n).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 7);
}
function feed() {
  const S = snap();
  const items = [
    ...S.bookings.map((b) => ({ ts: tsOf(b.createdAt), id: b.id, kind: 'b', b })),
    ...S.orders.map((o) => ({ ts: tsOf(o.createdAt), id: o.id, kind: 'o', o })),
  ].filter((x) => x.ts <= Date.now() + 60000).sort((a, b) => b.ts - a.ts).slice(0, 8);
  return items.map((x) => {
    if (x.kind === 'b') {
      const b = x.b;
      return `<div class="li" data-open="b:${b.id}" data-fid="${b.id}"><span class="feed-ic ${b.source === 'telegram' ? 'tg' : ''}">${icon(b.source === 'telegram' ? 'send' : 'calendar', 14)}</span><div class="grow"><b>${b.source === 'telegram' ? 'Запись из Telegram' : 'Запись в CRM'} · ${esc(client(b.clientId)?.name)}</b><small>${esc(svcTitle(b))} · ${esc(fmtDateShort(b.start))}, ${fmtTime(b.start)}</small></div><span class="end">${timeAgo(x.ts)}</span></div>`;
    }
    const o = x.o;
    return `<div class="li" data-open="o:${o.id}" data-fid="${o.id}"><span class="feed-ic sh">${icon('bag', 14)}</span><div class="grow"><b>Заказ ${o.id} · ${esc(client(o.clientId)?.name)}</b><small>${esc(orderSummary(o))} · ${fmtMoney(o.total)}</small></div><span class="end">${timeAgo(x.ts)}</span></div>`;
  }).join('');
}

export function render() {
  const S = snap(), n = now();
  const { today, w, pw, m30 } = kpiData();
  const t7 = w.byDay.map((d) => d.revenue);
  const newCount = S.bookings.filter((b) => b.status === 'new').length;
  const up = upcoming();
  const todayLeft = S.bookings.filter((b) => b.start.startsWith(ymd(n)) && b.status !== 'cancelled' && parseLocal(b.end) > n).length;
  const kp = (t, ic, v, d, sp) => `<div class="kpi"><div class="t">${t}</div><div class="v">${v}</div><div class="d">${d}</div>${sp || ''}</div>`;
  return `<div class="view">
  <div class="page-head"><h2>Сводка</h2><span class="sub serif-it">${esc(fmtDate(n))}</span></div>
  ${newCount ? `<div class="alert">${icon('bell')}<span class="grow"><b>${fmtCount(newCount, ['новая запись ждёт', 'новые записи ждут', 'новых записей ждут'])} подтверждения</b></span><button class="btn sm" data-go="bookings?s=new">Открыть</button></div>` : ''}
  <div class="kpis">
    ${kp('Выручка сегодня', 'wallet', fmtMoney(today.revenue), today.expected ? `ещё ожидается ${fmtMoney(today.expected)}` : 'без ожидаемых', spark(w.byDay.map((d) => d.revenue + d.expected)))}
    ${kp('Выручка · 7 дней', 'trend', fmtMoney(w.revenue), dTxt(delta(w.revenue, pw.revenue)), spark(t7))}
    ${kp('Записи сегодня', 'calendar', `${today.bookings}`, `осталось ${todayLeft}`)}
    ${kp('Средний чек', 'percent', fmtMoney(m30.avgCheck), 'за 30 дней')}
    ${kp('Загрузка сегодня', 'scissors', `${today.loadAvg}<small>%</small>`, 'по всем мастерам')}
    ${kp('Новые клиенты', 'users', `${w.newClients}`, dTxt(delta(w.newClients, pw.newClients)))}
  </div>
  <div class="grid-dash">
    <div class="card"><div class="card-h">Выручка за 30 дней<span class="sub">${fmtMoney(m30.revenue)}</span><span class="grow"></span>
      <div class="seg" role="group" aria-label="Метрика">${[['revenue', 'Всё'], ['services', 'Услуги'], ['products', 'Товары']].map(([k, l]) => `<button data-metric="${k}" aria-pressed="${metric === k}">${l}</button>`).join('')}</div></div>
      <div class="card-b"><div class="chart" id="chart"></div></div></div>
    <div class="card"><div class="card-h">Ближайшие записи<span class="grow"></span><button class="btn ghost sm" data-go="calendar">Календарь</button></div>
      <div class="list" style="margin-top:8px">${up.map((b) => `<div class="li" data-open="b:${b.id}" data-fid="${b.id}"><span class="t">${fmtTime(b.start)}</span><div class="grow"><b>${esc(client(b.clientId)?.name)}</b><small>${esc(svcTitle(b))}</small></div>${mdot(master(b.masterId)?.color)}<span class="end">${esc(relDay(b.start, n) === 'Сегодня' ? '' : relDay(b.start, n))}</span></div>`).join('') || empty('calendar', 'Нет ближайших записей')}</div></div>
  </div>
  <div class="grid-2">
    <div class="card"><div class="card-h">Лента событий<span class="sub">в реальном времени</span></div><div class="list" style="margin-top:8px" id="feed">${feed()}</div></div>
    <div class="card"><div class="card-h">Загрузка мастеров<span class="sub">сегодня</span></div><div class="card-b">${S.masters.map((m) => { const pc = today.load[m.id]; const works = m.workDays.includes(n.getDay() || 7); return `<div class="load-row"><span class="nm">${avatar(m.name, m.color, 22)}${esc(m.name.split(' ')[0])}</span><div class="bar" style="--mc:${m.color}"><i style="width:${works ? pc : 0}%"></i></div><span class="pc">${works ? pc + '%' : 'вых.'}</span></div>`; }).join('')}
      <div class="divider"></div><div class="muted" style="font-size:12px">Загрузка = занятые минуты к рабочим часам мастера.</div></div></div>
  </div></div>`;
}

function drawChart(el, tipEl) {
  const data = stats({ from: ymd(addDays(now(), -29)), to: ymd(now()) }).byDay;
  const W = el.clientWidth || 600, H = el.clientHeight || 240, pl = 42, pr = 8, pt = 10, pb = 22;
  const tstr = ymd(now());
  const val = (d) => (metric === 'revenue' ? d.revenue : metric === 'services' ? d.services : d.products) + (d.date === tstr ? d.expected : 0);
  const maxRaw = Math.max(...data.map(val), 1000);
  const step = maxRaw > 60000 ? 20000 : maxRaw > 30000 ? 10000 : maxRaw > 12000 ? 5000 : 2000;
  const max = Math.ceil(maxRaw / step) * step;
  const x = (i) => pl + (i / (data.length - 1)) * (W - pl - pr);
  const y = (v) => pt + (1 - v / max) * (H - pt - pb);
  const pts = data.map((d, i) => [x(i), y(val(d))]);
  const smooth = pts.map((p, i) => { if (!i) return `M${p[0]} ${p[1]}`; const q = pts[i - 1], cx = (q[0] + p[0]) / 2; return `C${cx} ${q[1]} ${cx} ${p[1]} ${p[0]} ${p[1]}`; }).join('');
  const grid = []; for (let v = 0; v <= max; v += step) grid.push(v);
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="График выручки за 30 дней"><defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--text)" stop-opacity=".10"/><stop offset="1" stop-color="var(--text)" stop-opacity="0"/></linearGradient></defs>
    ${grid.map((v) => `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 8}" y="${y(v) + 3}" text-anchor="end">${v ? v / 1000 + 'к' : '0'}</text>`).join('')}
    ${data.map((d, i) => ((i % (W < 520 ? 10 : 5) === 0 && i <= data.length - 4) || i === data.length - 1 ? `<text class="ax" x="${x(i)}" y="${H - 5}" text-anchor="${i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}">${fmtDateShort(d.date)}</text>` : '')).join('')}
    <path d="${smooth}L${x(data.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z" fill="url(#ga)"/><path d="${smooth}" fill="none" stroke="var(--text)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="${pts.at(-1)[0]}" x2="${pts.at(-1)[0]}" y1="${pts.at(-1)[1]}" y2="${y(0)}" stroke="var(--accent)" stroke-width="1" opacity=".5"/><circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="4" fill="var(--accent)" stroke="var(--bg)" stroke-width="2"/>
    <g id="hv" style="display:none"><line y1="${pt}" y2="${H - pb}" stroke="var(--line2)"/><circle r="4" fill="var(--bg)" stroke="var(--text)" stroke-width="1.5"/></g>
    <rect id="hit" x="${pl}" y="0" width="${W - pl - pr}" height="${H}" fill="transparent"/></svg><div class="tip" id="tip"></div>`;
  const hv = el.querySelector('#hv'), tip = el.querySelector('#tip'), hit = el.querySelector('#hit');
  const move = (e) => {
    const r = el.getBoundingClientRect();
    const i = Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - r.left - pl) / (W - pl - pr)) * (data.length - 1))));
    const d = data[i];
    hv.style.display = ''; hv.querySelector('line').setAttribute('x1', pts[i][0]); hv.querySelector('line').setAttribute('x2', pts[i][0]);
    hv.querySelector('circle').setAttribute('cx', pts[i][0]); hv.querySelector('circle').setAttribute('cy', pts[i][1]);
    tip.innerHTML = `<span class="muted">${esc(fmtDate(d.date))}</span><b>${fmtMoney(val(d))}</b><div class="tr"><span>Услуги</span><span>${fmtMoney(d.services)}</span></div><div class="tr"><span>Товары</span><span>${fmtMoney(d.products)}</span></div>${d.expected && d.date === tstr ? `<div class="tr"><span>Ожидается</span><span>${fmtMoney(d.expected)}</span></div>` : ''}<div class="tr"><span>Записей</span><span>${d.bookings}</span></div>`;
    tip.classList.add('on');
    const tw = tip.offsetWidth;
    const tx = pts[i][0] + 14 + tw > W ? pts[i][0] - tw - 14 : pts[i][0] + 14;
    tip.style.transform = `translate(${tx}px, ${Math.max(0, Math.min(H - tip.offsetHeight - 24, pts[i][1] - 30))}px)`;
  };
  hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move);
  hit.addEventListener('pointerleave', () => { hv.style.display = 'none'; tip.classList.remove('on'); });
}

export function mount(root) {
  const chart = root.querySelector('#chart');
  const draw = () => drawChart(chart);
  draw();
  const ro = new ResizeObserver(() => draw());
  ro.observe(chart);
  root.addEventListener('click', (e) => {
    const m = e.target.closest('[data-metric]');
    if (m) { metric = m.dataset.metric; root.querySelectorAll('[data-metric]').forEach((b) => b.setAttribute('aria-pressed', b === m)); draw(); return; }
    const g = e.target.closest('[data-go]');
    if (g) return go(g.dataset.go);
    const o = e.target.closest('[data-open]');
    if (o) { const [k, id] = o.dataset.open.split(':'); k === 'b' ? openBookingDrawer(id) : openOrderDrawer(id); }
  });
  const timer = setInterval(() => { const f = root.querySelector('#feed'); if (f) f.innerHTML = feed(); }, 30000);
  return () => { ro.disconnect(); clearInterval(timer); };
}
export const title = 'Сводка';
