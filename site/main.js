/* «Ритм» — сайт-витрина: скролл-история, схема синхронизации, живой лог. */
import { drawPoster } from './posters.js';

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const root = document.documentElement;
const params = new URLSearchParams(location.search);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = matchMedia('(max-width: 899px)').matches;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const sm = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const URLS = { crm: '../crm/?embed=1', app: '../app/?embed=1' };

/* ---------- постеры (мобильные и запасной режим) ---------- */
let posters = false;
async function fillPosters() {
  if (posters) return; posters = true;
  try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]); } catch { /* шрифты не критичны */ }
  $$('img[data-poster]').forEach((im) => {
    const crm = im.dataset.poster === 'crm';
    im.src = drawPoster(crm ? 'crm' : 'app', crm ? 1280 : 390, crm ? 800 : 844).toDataURL('image/png');
    im.width = crm ? 1280 : 390; im.height = crm ? 800 : 844; im.decoding = 'async';
  });
}
function noGL() {
  root.classList.add('no-gl'); $('#fallback').hidden = false; fillPosters();
}
if (lite) fillPosters();

/* ---------- появление ---------- */
const rv = $$('.reveal'), onIn = [];
const fire = (el) => { el.classList.add('in'); onIn.forEach(([sel, fn]) => { if (el.matches(sel) || el.querySelector(sel)) fn(el); }); };
if ('IntersectionObserver' in window && !reduce) {
  const io = new IntersectionObserver((en) => en.forEach((x) => { if (x.isIntersecting) { fire(x.target); io.unobserve(x.target); } }), { threshold: 0.2 });
  rv.forEach((el) => io.observe(el));
} else setTimeout(() => rv.forEach(fire), 0);
const stampIt = (id) => { const e = $(id); if (e && !e.classList.contains('pr')) e.classList.add('pr'); };

/* ---------- спецификация ---------- */
const SPEC = [
  ['Клиенту', [['запись', 'Услуги, мастер и время за четыре касания в Mini App внутри Telegram.'], ['слоты', 'Шаг 15 минут, часы мастера и длительность услуги. Накладок нет.'], ['магазин', 'Корзина и самовывоз, заказ сразу попадает в CRM.'], ['мои записи', 'Отмена и перенос без звонка.'], ['бот', 'Подтверждает запись и напоминает за 2 часа до визита.']]],
  ['Владельцу', [['календарь', 'День и неделя, перенос записи перетаскиванием.'], ['заказы', 'Канбан по статусам и таблица с карточкой заказа.'], ['клиенты', 'Контакты, теги, бонусы, история визитов и сумма покупок.'], ['рассылки', 'Сегменты и предпросмотр как в Telegram.'], ['сводка', 'Выручка, загрузка мастеров, средний чек, график за 30 дней.'], ['поиск', 'Ctrl+K или ⌘K: клиент, запись или раздел за секунду. Тёмная и светлая темы.']]],
  ['Под капотом', [['бот', 'aiogram 3'], ['сервер', 'FastAPI, SQLite, WebSocket'], ['клиентская часть', 'Mini App и CRM на чистом JS без сборки, Telegram WebApp'], ['синхронизация', 'Любое действие становится событием, сервер раздаёт его боту, Mini App и CRM. В демо события ходят по BroadcastChannel прямо в браузере.'], ['этот сайт', 'three.js, живые экраны через CSS3D']]]
];
$('#spec-t').innerHTML = SPEC.map(([g, rows]) => `<div class="spec__g"><h3>${g}</h3><dl>${rows.map(([k, v]) => `<div class="spec__r"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`).join('');

/* ---------- время: линейка, шапка ---------- */
const T0 = 540, T1 = 1260, hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0');
let rlabels = [];
(function buildRuler() {
  const host = $('#ruler-in'); let h = '';
  for (let m = T0; m <= T1; m += 30) {
    const k = m % 60 === 0, pct = ((m - T0) / (T1 - T0) * 100).toFixed(3);
    h += `<div class="rt ${k ? 'rt--h' : 'rt--m'}" style="top:${pct}%">${k ? `<span>${hm(m)}</span>` : ''}</div>`;
  }
  [598, 602, 820, 1080].forEach((m) => { h += `<div class="rt rt--c" style="top:${((m - T0) / (T1 - T0) * 100).toFixed(3)}%"></div>`; });
  host.innerHTML = h; rlabels = $$('.rt--h span', host).map((el, i) => ({ el, f: i * 60 / (T1 - T0), on: true }));
})();
const nowEl = $('#now');
const tickNow = () => { const d = new Date(); nowEl.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
tickNow(); setInterval(tickNow, 20000);

/* ---------- состояние демо (ritm:v1 / BroadcastChannel) и чек ---------- */
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const SEED = { rev: 31400, cnt: 14, ns: 1, top: 'Стрижка + борода' };
let state = null, live = false;
try { const raw = localStorage.getItem('ritm:v1'); if (raw) { const st = JSON.parse(raw); if (st && st.bookings) { state = st; live = true; } } } catch { /* хранилище недоступно */ }
const D = new Date(), ymdNow = D.getFullYear() + '-' + String(D.getMonth() + 1).padStart(2, '0') + '-' + String(D.getDate()).padStart(2, '0');
function dayStats() {
  const bs = (state?.bookings || []).filter((b) => String(b.start).startsWith(ymdNow) && b.status !== 'cancelled');
  if (!bs.length) return { ...SEED, live: false };
  const cnt = {}; bs.forEach((b) => (b.serviceIds || []).forEach((id) => { cnt[id] = (cnt[id] || 0) + 1; }));
  const topId = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
  const top = (state.services || []).find((s) => s.id === topId)?.title || SEED.top;
  return { rev: bs.filter((b) => b.status !== 'no_show').reduce((a, b) => a + (b.price || 0), 0), cnt: bs.length, ns: bs.filter((b) => b.status === 'no_show').length, top, live: true };
}
const rc = { rev: 0, cnt: 0, ns: 0, shown: false };
function paintReceipt(count) {
  const s = dayStats(), k = count ?? 1;
  $('#r-rev').textContent = fmt(Math.round(s.rev * k)) + '\u00a0₽'; $('#r-cnt').textContent = Math.round(s.cnt * k); $('#r-ns').textContent = Math.round(s.ns * k);
  $('#r-top').textContent = s.top;
  $('#r-date').textContent = D.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  $('#r-src').textContent = s.live ? 'демо-цифры · из хранилища ritm:v1' : 'демо-цифры · исходный набор';
  $('#r-note').textContent = s.live ? 'Цифры на чеке берутся из демо-данных этого браузера. Запишитесь в телефоне ниже и обновите страницу.' : 'Цифры на чеке демонстрационные.';
}
paintReceipt(reduce ? 1 : 0);
onIn.push(['#rcpt', () => {
  if (reduce) { rc.shown = true; paintReceipt(1); return; }
  const t0 = performance.now(); rc.shown = true;
  const step = (n) => { const k = Math.min(1, (n - t0 - 300) / 1100); paintReceipt(k < 0 ? 0 : 1 - Math.pow(1 - k, 3)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}]);

/* ---------- 13:40: сообщение мастеру ---------- */
(function tgDemo() {
  const kb = $('#kb'), b2 = $('#bub2'), again = $('#again');
  const CL = { ok: 'Запись подтверждена: сегодня в 14:30, мастер Артём. Ждём вас!', no: 'Запись на сегодня в 14:30 отменена. Можно записаться на другое время.' };
  kb.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    const a = b.dataset.a; kb.dataset.html ||= kb.innerHTML;
    kb.className = 'kb kb--done tg-pop'; kb.innerHTML = `<div>${a === 'ok' ? '✓ Подтверждено' : '✕ Отменено'}</div>`;
    $('#bub2-t').textContent = CL[a]; b2.hidden = false; b2.classList.add('tg-pop');
    const st = $('#stamp3'); st.textContent = a === 'ok' ? 'подтверждено' : 'отменено'; st.classList.remove('pr'); void st.offsetWidth; st.classList.add('pr'); again.hidden = false;
  });
  again.addEventListener('click', () => { kb.className = 'kb'; kb.innerHTML = kb.dataset.html; b2.hidden = true; $('#stamp3').classList.remove('pr'); again.hidden = true; });
})();

/* ---------- 18:00: рассылка ---------- */
(function bcDemo() {
  const R = [['Артём С.', '12 нояб'], ['Руслан К.', '09 нояб'], ['Ильдар М.', '14 нояб'], ['Сергей Н.', '02 нояб'], ['Тимур Б.', '16 нояб'], ['Олег Р.', '11 нояб']];
  $('#bc-l').innerHTML = R.map(([n, d], i) => `<li><span>${n}</span><span>${d}</span><i style="transition-delay:${(0.35 + i * 0.28).toFixed(2)}s">✓</i></li>`).join('') + '<li><span>…ещё 36</span><span></span><i style="transition-delay:2.1s">✓</i></li>';
  onIn.push(['#bc', () => { $('#bc').classList.add('go'); setTimeout(() => stampIt('#stamp4'), reduce ? 0 : 2300); }]);
})();

/* ---------- живой лог из BroadcastChannel('ritm') ---------- */
const logList = $('#log-list'), logN = $('#log-n');
let count = 0;
function describe(ev) {
  const p = ev.payload || {}, b = p.booking || p, st = state || {};
  const client = (id) => (st.clients || []).find((c) => c.id === id)?.name;
  const svc = (ids) => (ids || []).map((i) => (st.services || []).find((s) => s.id === i)?.title).filter(Boolean).join(' + ');
  switch (ev.type) {
    case 'booking.created': case 'booking.updated': return [client(b.clientId), svc(b.serviceIds), b.price ? fmt(b.price) + '\u00a0₽' : '', ev.type === 'booking.updated' && b.status ? b.status : ''].filter(Boolean).join(' · ') || 'запись';
    case 'order.created': case 'order.updated': return [client(b.clientId), b.total ? fmt(b.total) + '\u00a0₽' : '', b.status].filter(Boolean).join(' · ') || 'заказ';
    case 'bot.message': return ((p.to === 'owner' ? 'владельцу: ' : p.to === 'client' ? 'клиенту: ' : '') + (p.text || '')).replace(/\s+/g, ' ');
    case 'client.updated': return p.name || client(p.id) || 'клиент';
    case 'broadcast.sent': return p.segment ? `сегмент «${p.segment}» · ${p.recipients ?? ''}` : 'рассылка';
    default: return '';
  }
}
function logEvent(ev) {
  if (!ev || typeof ev !== 'object' || typeof ev.type !== 'string' || !ev.type) return;
  try { logEvent2(ev); } catch { /* битое событие */ }
}
function logEvent2(ev) {
  if (ev.type === 'demo.reset') { addRow('demo.reset', 'демо сброшено', ev); return; }
  addRow(ev.type, describe(ev), ev);
}
function addRow(type, text, ev) {
  logList.querySelector('.log__empty')?.remove();
  const t = new Date(ev.ts || Date.now()), li = document.createElement('li');
  const hh = [t.getHours(), t.getMinutes(), t.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
  li.innerHTML = `<span class="t">${hh}</span><span class="k${type.startsWith('bot') || type.startsWith('broadcast') ? ' o' : ''}"></span><span class="d"></span><span class="s"></span>`;
  $('.k', li).textContent = type; $('.d', li).textContent = text; $('.s', li).textContent = ev.source || '—';
  logList.prepend(li); while (logList.children.length > 3) logList.lastChild.remove();
  logN.textContent = `событий: ${++count}`; if (ev.type === 'booking.created') triggerSync(); if (ev.type.startsWith('booking') || ev.type.startsWith('order')) setTimeout(() => { try { const raw = localStorage.getItem('ritm:v1'); if (raw) { state = JSON.parse(raw); live = true; if (rc.shown) paintReceipt(1); } } catch { /* пусто */ } }, 150);
}
try {
  const bc = new BroadcastChannel('ritm');
  bc.onmessage = (e) => { const d = e.data; if (!d || typeof d !== 'object') return; if (d.state) { state = d.state; live = true; if (rc.shown) paintReceipt(1); } if (d.event) logEvent(d.event); else if (d.type) logEvent(d); };
} catch { logN.textContent = 'BroadcastChannel недоступен'; }

/* ---------- скролл-история ---------- */
const S = { y: [0, 1, 2, 3], lapBottom: 0, tryTop: 0, tryBottom: 0, vh: 1, tl: [[0, T0]] };
const topOf = (el) => el.getBoundingClientRect().top + scrollY;
const centerY = (el) => topOf(el) + (el.offsetHeight - S.vh) / 2;
function measure() {
  const vh = S.vh = innerHeight, ph = $('#c1'), lp = $('#c2'), tr = $('#try');
  S.y = [0, centerY(ph), centerY(lp), topOf(lp) + lp.offsetHeight - 0.4 * vh];
  S.lapBottom = topOf(lp) + lp.offsetHeight; S.tryTop = topOf(tr); S.tryBottom = S.tryTop + tr.offsetHeight;
  const tl = [[0, T0], [S.y[1], 598], [S.y[2], 602]];
  [['#c3', 820], ['#c4', 1080], ['#c5', 1260]].forEach(([id, m]) => { const y = Math.max(centerY($(id)), tl[tl.length - 1][0] + 1); tl.push([y, m]); });
  tl.push([Math.max(S.tryTop, tl[tl.length - 1][0] + 1), 1260]);
  S.tl = tl;
}
function minutesAt(y) {
  const tl = S.tl; if (y <= tl[0][0]) return tl[0][1];
  for (let i = 1; i < tl.length; i++) if (y <= tl[i][0]) { const [y0, m0] = tl[i - 1], [y1, m1] = tl[i]; return m0 + (m1 - m0) * (y - y0) / (y1 - y0); }
  return T1;
}
const story = { u: 0, vis: 0, live: false };
function compute() {
  const y = scrollY, vh = S.vh;
  let i = 0; while (i < 2 && y >= S.y[i + 1]) i++;
  story.u = y >= S.y[3] ? 3 : i + sm(0.12, 0.88, (y - S.y[i]) / (S.y[i + 1] - S.y[i]));
  let vis = 1 - sm(S.lapBottom - 1.1 * vh, S.lapBottom - 0.5 * vh, y);
  if (!lite) vis = Math.max(vis, sm(S.tryTop - 0.7 * vh, S.tryTop - 0.15 * vh, y) * (1 - sm(S.tryBottom - 1.0 * vh, S.tryBottom - 0.5 * vh, y)));
  story.vis = vis;
  story.live = !lite && y > S.tryTop - 0.25 * vh && y < S.tryBottom - 0.85 * vh;
}

/* ---------- красная линия: телефон → ноутбук, только по booking.created ---------- */
const syncEl = $('#sync'), sp = $('#sp'), sd = $('#sd'), sring = $('#sring'), sl = $('#sl');
let proj = null, lineDone = false, evSync = null;
const triggerSync = () => { evSync = reduce ? { t0: performance.now() - 1200, ring: true } : { t0: performance.now(), ring: false }; };
function drawLine(visCur, now) {
  if (!proj) { syncEl.style.opacity = 0; return; }
  const [a, b] = proj, dx = Math.abs(a[0] - b[0]), lift = 0.32 * dx + 30;
  const d = `M${a[0].toFixed(1)} ${a[1].toFixed(1)}C${(a[0] - dx * 0.25).toFixed(1)} ${(a[1] - lift).toFixed(1)} ${(b[0] + dx * 0.25).toFixed(1)} ${(b[1] - lift).toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
  sp.setAttribute('d', d);
  // шаг истории: линия показывает путь события в главе про календарь и гаснет к «Возьмите управление»
  let p = reduce ? 1 : sm(1.5, 2.0, story.u), on = sm(1.35, 1.6, story.u) * (1 - sm(2.0, 2.3, story.u));
  if (evSync) {
    const age = (now - evSync.t0) / 1000;
    if (age > 2.6) evSync = null;
    else {
      const ep = sm(0, 1.1, age), eo = age < 1.9 ? 1 : 1 - sm(1.9, 2.6, age); p = Math.max(p, ep); on = Math.max(on, eo);
      if (ep >= 0.995 && !evSync.ring) { evSync.ring = true; sring.classList.remove('go'); void sring.getBoundingClientRect(); sring.classList.add('go'); }
    }
  }
  on *= visCur;
  syncEl.style.opacity = on.toFixed(3);
  sp.style.strokeDashoffset = (1 - p).toFixed(4);
  const len = sp.getTotalLength(), pt = sp.getPointAtLength(len * p);
  sd.setAttribute('cx', pt.x); sd.setAttribute('cy', pt.y); sd.style.opacity = p > 0.01 && p < 0.995 ? 1 : 0;
  sl.setAttribute('x', pt.x - 40); sl.setAttribute('y', pt.y - 16); sl.style.opacity = p > 0.03 && p < 0.99 ? 1 : 0;
  sring.setAttribute('cx', b[0]); sring.setAttribute('cy', b[1]);
  if (!evSync && p >= 0.995 && !lineDone && on > 0.6 && story.u < 2.3) { lineDone = true; sring.classList.remove('go'); void sring.getBoundingClientRect(); sring.classList.add('go'); stampIt('#stamp2'); }
}

const navA = $$('#nav a'), navM = navA.map((el) => +el.dataset.m); let navAct = -2;
let visCur = 0, stageEl = $('#stage'), ready = false;
const rcur = $('#rcur'), rcurT = $('#rcur-t'), rin = $('#ruler-in'), mfill = $('#mfill'), scrubM = $('#scrub-m');
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - (loop.t || now)) / 1000); loop.t = now;
  compute();
  visCur += (story.vis - visCur) * (1 - Math.exp(-dt * 8));
  if (ready) {
    stageEl.style.opacity = visCur.toFixed(3);
    stageEl.classList.toggle('on', visCur > 0.01);
    stageEl.classList.toggle('live', story.live && visCur > 0.9);
    drawLine(visCur, now);
  }
  const m = minutesAt(scrollY), txt = hm(m), frac = (m - T0) / (T1 - T0);
  rcur.style.transform = `translateY(${(frac * rin.offsetHeight).toFixed(1)}px)`;
  if (rcurT.textContent !== txt) { rcurT.textContent = txt; scrubM.textContent = txt; }
  rlabels.forEach((l) => { const on = Math.abs(l.f - frac) * rin.offsetHeight > 16; if (on !== l.on) { l.on = on; l.el.style.opacity = on ? 1 : 0; } });
  mfill.style.transform = `scaleX(${frac.toFixed(4)})`;
  const act = m >= T1 - 0.5 ? 4 : navM.reduce((r, v, i) => (m >= v - 0.5 ? i : r), -1);
  if (act !== navAct) { navAct = act; navA.forEach((el, i) => el.classList.toggle('on', i === act)); }
}
addEventListener('resize', () => { measure(); compute(); });
if ('ResizeObserver' in window) new ResizeObserver(() => measure()).observe(document.body);
measure(); compute(); visCur = story.vis;
requestAnimationFrame(loop);
addEventListener('load', measure);

/* ---------- запуск 3D ---------- */
(async function initGL() {
  try {
    const pc = document.createElement('canvas'), g = pc.getContext('webgl2') || pc.getContext('webgl');
    if (!g) throw new Error('webgl');
    g.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { noGL(); return; }
  try {
    const mod = await Promise.race([import('./scene.js'), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000))]);
    await mod.start({
      canvas: $('#gl'), cssHost: $('#css3d'), lite, reduce, noadapt: params.has('noadapt'), urls: URLS,
      getState: () => story, onProject: (a, b) => { proj = [a, b]; }, onReady: () => { ready = true; root.classList.add('gl-ready'); }
    });
  } catch (e) { console.info('3D недоступно:', e && e.message); noGL(); }
})();
