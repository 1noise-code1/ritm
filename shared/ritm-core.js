/* «Ритм» — общее ядро: модели, сид, слоты, адаптеры данных, форматтеры.
   Даты хранятся локальными строками без часового пояса: "YYYY-MM-DDTHH:mm[:ss]". */

/* ───────────── константы ───────────── */
export const SHOP = { name: 'Кедр и Сталь', address: 'ул. Лесная, 12' };
export const BOOKING_STATUSES = ['new', 'confirmed', 'done', 'cancelled', 'no_show'];
export const ORDER_STATUSES = ['new', 'paid', 'ready', 'done', 'cancelled'];
export const STATUS_LABEL = {
  booking: { new: 'Новая', confirmed: 'Подтверждена', done: 'Выполнена', cancelled: 'Отменена', no_show: 'Не пришёл' },
  order: { new: 'Новый', paid: 'Оплачен', ready: 'Готов к выдаче', done: 'Выдан', cancelled: 'Отменён' },
};
export const EVENT_TYPES = ['booking.created', 'booking.updated', 'order.created', 'order.updated', 'client.updated', 'broadcast.sent', 'bot.message', 'catalog.updated', 'demo.reset'];
export const STEP_MIN = 15;
const STORAGE_KEY = 'ritm:v1';
const CHANNEL = 'ritm';

/* ───────────── даты ───────────── */
const p2 = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const toLocalISO = (d, sec = false) => `${ymd(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}${sec ? ':' + p2(d.getSeconds()) : ''}`;
export const nowISO = (now = new Date()) => toLocalISO(now, true);
export function parseLocal(s) {
  const [d, t = '00:00'] = String(s).split('T');
  const [y, m, da] = d.split('-').map(Number);
  const [h, mi, se = 0] = t.split(':').map(Number);
  return new Date(y, m - 1, da, h, mi, se);
}
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const addMin = (d, n) => new Date(d.getTime() + n * 60000);
export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const isoWeekday = (d) => d.getDay() || 7;
export const hmToMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
export const minToHm = (m) => `${p2(Math.floor(m / 60))}:${p2(m % 60)}`;
export const minutesOfDay = (s) => hmToMin(s.split('T')[1]);

/* ───────────── форматтеры ───────────── */
const nfMoney = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
export const fmtNum = (n) => nfMoney.format(Math.round(n));
export const fmtMoney = (n) => `${nfMoney.format(Math.round(n || 0))} ₽`;
const dfDate = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' });
const dfShort = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const dfLong = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
const dfMonthYear = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });
const dfWd = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' });
const toD = (s) => (s instanceof Date ? s : parseLocal(s));
export const fmtDate = (s) => dfDate.format(toD(s));
export const fmtDateShort = (s) => dfShort.format(toD(s)).replace('.', '');
export const fmtDateLong = (s) => dfLong.format(toD(s));
export const fmtMonthYear = (s) => dfMonthYear.format(toD(s));
export const fmtWeekday = (s) => dfWd.format(toD(s));
export const fmtTime = (s) => (s instanceof Date ? `${p2(s.getHours())}:${p2(s.getMinutes())}` : String(s).split('T')[1].slice(0, 5));
export const fmtDateTime = (s) => `${fmtDateShort(s)}, ${fmtTime(s)}`;
export function relDay(s, now = new Date()) {
  const diff = Math.round((startOfDay(toD(s)) - startOfDay(now)) / 86400000);
  return diff === 0 ? 'Сегодня' : diff === 1 ? 'Завтра' : diff === -1 ? 'Вчера' : fmtDate(s);
}
export function plural(n, [one, few, many]) {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b > 1 && b < 5 ? few : b === 1 ? one : many;
}
export const fmtCount = (n, forms) => `${n} ${plural(n, forms)}`;
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export function timeAgo(ts, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 45) return 'только что';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} мин назад`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ч назад`;
  return fmtCount(Math.round(h / 24), ['день', 'дня', 'дней']) + ' назад';
}
export const tsOf = (iso) => parseLocal(iso).getTime();

/* ───────────── сид ───────────── */
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const translit = (s) => [...s.toLowerCase()].map((c) => TR[c] ?? c).join('');

const MASTERS = [
  { id: 'm1', name: 'Артём Ковалёв', role: 'Топ-барбер', color: '#C9A66B', workDays: [1, 2, 3, 4, 5, 6], hours: { start: '10:00', end: '21:00' }, rating: 4.9 },
  { id: 'm2', name: 'Даниил Мельников', role: 'Барбер', color: '#8FAE92', workDays: [2, 3, 4, 5, 6, 7], hours: { start: '10:00', end: '21:00' }, rating: 4.8 },
  { id: 'm3', name: 'Тимур Рахимов', role: 'Барбер', color: '#7F9BB8', workDays: [1, 2, 3, 4, 5, 7], hours: { start: '11:00', end: '21:00' }, rating: 4.8 },
  { id: 'm4', name: 'Марк Левин', role: 'Мастер по бороде', color: '#C47F65', workDays: [1, 3, 4, 5, 6, 7], hours: { start: '10:00', end: '20:00' }, rating: 4.7 },
];
const SERVICES = [
  ['s1', 'Мужская стрижка', 'Стрижки', 60, 2200, 'Ножницы и машинка, мытьё головы и укладка.'],
  ['s2', 'Стрижка машинкой', 'Стрижки', 30, 1200, 'Одна или две насадки, оформление контура.'],
  ['s3', 'Моделирование бороды', 'Борода', 45, 1500, 'Форма, контур, горячее полотенце.'],
  ['s4', 'Королевское бритьё', 'Борода', 45, 1800, 'Опасная бритва, распаривание и уход после.'],
  ['s5', 'Стрижка + борода', 'Комплексы', 90, 3400, 'Мужская стрижка и моделирование бороды.'],
  ['s6', 'Детская стрижка', 'Стрижки', 45, 1500, 'Для мальчиков до 12 лет.'],
  ['s7', 'Камуфляж седины', 'Уход', 30, 1400, 'Мягкое тонирование волос или бороды.'],
  ['s8', 'Укладка', 'Уход', 30, 800, 'Стайлинг с помадой или пастой.'],
  ['s9', 'Уход за лицом', 'Уход', 30, 1300, 'Очищение, маска, массаж лица.'],
  ['s10', 'Отец и сын', 'Комплексы', 90, 3200, 'Две стрижки в одно время у двух мастеров.'],
].map(([id, title, category, durationMin, price, description]) => ({ id, title, category, durationMin, price, description }));
const PRODUCTS = [
  ['p1', 'Помада на водной основе', 'Волосы', 1400, 'Средняя фиксация, лёгкий блеск.'],
  ['p2', 'Матовая паста', 'Волосы', 1500, 'Сильная фиксация без блеска.'],
  ['p3', 'Морская соль-спрей', 'Волосы', 1100, 'Текстура и объём.'],
  ['p4', 'Шампунь для волос', 'Волосы', 1300, 'Ежедневный уход, кедр и бергамот.'],
  ['p5', 'Масло для бороды', 'Борода', 1600, 'Питание и мягкость, 30 мл.'],
  ['p6', 'Бальзам для бороды', 'Борода', 1450, 'Укладка и увлажнение.'],
  ['p7', 'Воск для усов', 'Борода', 900, 'Сильная фиксация, натуральный воск.'],
  ['p8', 'Тоник после бритья', 'Бритьё', 1250, 'Успокаивает кожу, без спирта.'],
  ['p9', 'Крем после бритья', 'Бритьё', 1350, 'Увлажнение и защита.'],
  ['p10', 'Расчёска из бука', 'Аксессуары', 800, 'Антистатик, ручная работа.'],
  ['p11', 'Щётка для бороды', 'Аксессуары', 2100, 'Натуральная щетина кабана.'],
  ['p12', 'Подарочный набор', 'Наборы', 4500, 'Масло, бальзам, расчёска и щётка.'],
].map(([id, title, category, price, description]) => ({ id, title, category, price, stock: 0, image: null, description }));
const M_FIRST = ['Александр', 'Дмитрий', 'Максим', 'Иван', 'Артур', 'Кирилл', 'Михаил', 'Никита', 'Егор', 'Роман', 'Андрей', 'Сергей', 'Павел', 'Владислав', 'Тимофей', 'Георгий', 'Станислав', 'Илья', 'Глеб', 'Фёдор', 'Руслан', 'Денис', 'Олег', 'Антон', 'Виктор', 'Евгений'];
const F_FIRST = ['Анна', 'Мария', 'Екатерина', 'Ольга'];
const SURNAMES = ['Смирнов', 'Кузнецов', 'Васильев', 'Соколов', 'Михайлов', 'Новиков', 'Фёдоров', 'Морозов', 'Волков', 'Алексеев', 'Лебедев', 'Семёнов', 'Егоров', 'Павлов', 'Козлов', 'Степанов', 'Николаев', 'Орлов', 'Андреев', 'Макаров', 'Захаров', 'Зайцев', 'Соловьёв', 'Борисов', 'Яковлев', 'Григорьев', 'Романов', 'Воробьёв', 'Сергеев', 'Беляев'];
const NOTES = ['Любит сухую стрижку, без мытья головы.', 'Просит не разговаривать во время стрижки.', 'Аллергия на ментол.', 'Приходит с сыном.', 'Предпочитает вечернее время.', 'Короткие виски, длина сверху 4 см.'];
const COMMENTS = ['Без разговоров, пожалуйста', 'Аккуратнее с висками', 'Приду на 5 минут позже', 'Хочу как в прошлый раз', 'Приду с сыном'];

export function generateSeed({ today = new Date(), seed = 20241217, texts = null } = {}) {
  const rnd = mulberry32(seed);
  const R = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const chance = (p) => rnd() < p;
  const now = today;
  const day0 = startOfDay(today);
  const at = (dayOffset, minutes) => addMin(addDays(day0, dayOffset), minutes);

  const masters = MASTERS.map((m) => ({ ...m, avatar: null }));
  const services = SERVICES.map((s) => ({ ...s }));
  const products = PRODUCTS.map((p) => ({ ...p, stock: R(4, 24) }));
  products[11].stock = 5;

  // клиенты
  const NC = 120;
  const FEMALE = new Set([6, 17, 25, 33, 48, 61, 77, 90]);
  const clients = [];
  const usedNames = new Set();
  for (let i = 1; i <= NC; i++) {
    const female = FEMALE.has(i);
    let name, first, last;
    do {
      first = female ? pick(F_FIRST) : pick(M_FIRST);
      last = pick(SURNAMES);
      if (female) last += 'а';
      name = `${first} ${last}`;
    } while (usedNames.has(name));
    usedNames.add(name);
    clients.push({
      id: `c${i}`, tgId: 700000000 + R(10000000, 99999999),
      username: translit(first)[0] + translit(last).replace(/'/g, '') + (chance(0.4) ? R(1, 99) : ''),
      name, phone: `+7 9${R(10, 99)} ${R(100, 999)}-${R(10, 99)}-${R(10, 99)}`,
      tags: [], bonus: 0, source: chance(0.75) ? 'telegram' : 'crm',
      createdAt: toLocalISO(at(-(chance(0.25) ? R(1, 14) : R(15, 150)), R(10 * 60, 20 * 60))), lastVisit: null,
      notes: chance(0.3) ? pick(NOTES) : '',
    });
  }
  const DORMANT_FROM = NC - 25;
  const activePool = clients.slice(0, DORMANT_FROM); // последние 25 — «спящие»
  const dormant = clients.slice(DORMANT_FROM);
  const weights = activePool.map((_, i) => (i < 30 ? 4 : 1));
  const wSum = weights.reduce((a, b) => a + b, 0);
  const pickClient = () => { let r = rnd() * wSum; for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) return activePool[i]; } return activePool[0]; };

  const bookings = [];
  let bn = 0;
  const svcById = Object.fromEntries(services.map((s) => [s.id, s]));
  const clientBusy = (clientId, s, e) => bookings.some((b) => b.clientId === clientId && b.status !== 'cancelled' && s < tsOf(b.end) && tsOf(b.start) < e);
  const pickServices = () => {
    const ids = [pick(['s1', 's1', 's2', 's2', 's5', 's5', 's3', 's4', 's6', 's10'])];
    if (!['s5', 's10', 's6'].includes(ids[0]) && chance(0.25)) ids.push(pick(['s8', 's9', 's7']));
    return ids;
  };
  /** Кладёт запись мастеру в случайный свободный промежуток дня. */
  function placeFor(m, dayOffset, forcedClient) {
    const ids = pickServices();
    const dur = ids.reduce((a, id) => a + svcById[id].durationMin, 0);
    const h0 = hmToMin(m.hours.start), h1 = hmToMin(m.hours.end);
    const dayStr = ymd(addDays(day0, dayOffset));
    const taken = bookings.filter((b) => b.masterId === m.id && b.status !== 'cancelled' && b.start.startsWith(dayStr)).map((b) => [minutesOfDay(b.start), minutesOfDay(b.end)]).sort((a, b) => a[0] - b[0]);
    const gaps = [];
    let cur = h0;
    for (const [a, b] of taken) { if (a - cur >= dur) gaps.push([cur, a]); cur = Math.max(cur, b); }
    if (h1 - cur >= dur) gaps.push([cur, h1]);
    if (!gaps.length) return 0;
    for (let attempt = 0; attempt < 8; attempt++) {
      const [g0, g1] = pick(gaps);
      const steps = Math.floor((g1 - g0 - dur) / STEP_MIN);
      const start = g0 + (chance(0.6) ? 0 : R(0, steps)) * STEP_MIN;
      const c = forcedClient || pickClient();
      const s = at(dayOffset, start).getTime(), e = at(dayOffset, start + dur).getTime();
      if (clientBusy(c.id, s, e)) continue;
      const price = ids.reduce((a, id) => a + svcById[id].price, 0);
      const r = rnd();
      let status;
      if (e <= now.getTime()) status = r < 0.88 ? 'done' : r < 0.95 ? 'cancelled' : 'no_show';
      else if (s <= now.getTime()) status = 'confirmed';
      else if (dayOffset <= 1) status = r < 0.7 ? 'confirmed' : 'new';
      else status = r < 0.55 ? 'confirmed' : r < 0.95 ? 'new' : 'cancelled';
      const created = Math.min(s - R(2, 100) * 3600000 - R(0, 59) * 60000, now.getTime() - R(5, 600) * 60000);
      bookings.push({
        id: `b${++bn}`, clientId: c.id, masterId: m.id, serviceIds: ids, start: toLocalISO(new Date(s)), end: toLocalISO(new Date(e)),
        price, status, source: chance(0.72) ? 'telegram' : 'crm', comment: chance(0.14) ? pick(COMMENTS) : '', createdAt: toLocalISO(new Date(created), true),
      });
      return dur;
    }
    return 0;
  }
  const futureLoad = [0.5, 0.45, 0.4, 0.32, 0.25, 0.2, 0.15];
  for (let off = -30; off <= 7; off++) {
    const date = addDays(day0, off);
    const wd = isoWeekday(date);
    for (const m of masters) {
      if (!m.workDays.includes(wd)) continue;
      const cap = hmToMin(m.hours.end) - hmToMin(m.hours.start);
      const target = off < 0 ? 0.62 + rnd() * 0.16 + (wd >= 5 ? 0.04 : 0) : off === 0 ? 0.6 : futureLoad[off - 1];
      let booked = 0;
      for (let guard = 0; booked < cap * target && guard < 40; guard++) {
        const d = placeFor(m, off);
        if (!d) break;
        booked += d;
      }
    }
  }
  for (const c of dormant) for (let k = 0; k < 2; k++) { const off = -R(33, 110); const wd = isoWeekday(addDays(day0, off)); placeFor(pick(masters.filter((m) => m.workDays.includes(wd))), off, c); }
  bookings.sort((a, b) => a.start.localeCompare(b.start));
  bookings.forEach((b, i) => { b.id = `b${i + 1}`; });
  bn = bookings.length;

  // клиенты: визиты, теги, бонусы
  const visitsBy = {};
  for (const b of bookings) if (b.status === 'done') (visitsBy[b.clientId] ||= []).push(b);
  const beardBy = {};
  for (const b of bookings) if (b.status === 'done' && b.serviceIds.some((id) => ['s3', 's4', 's5'].includes(id))) beardBy[b.clientId] = (beardBy[b.clientId] || 0) + 1;
  const VIPS = new Set([1, 4, 9, 13, 22, 40, 57]);
  clients.forEach((c, i) => {
    const v = visitsBy[c.id] || [];
    c.lastVisit = v.length ? v[v.length - 1].end : null;
    c.bonus = v.length ? Math.min(1500, Math.round(v.reduce((a, b) => a + b.price, 0) * 0.05 / 10) * 10) : 0;
    if (v.length >= 3) c.tags.push('Постоянный');
    if (VIPS.has(i)) c.tags.push('VIP');
    if ((beardBy[c.id] || 0) >= 2) c.tags.push('Борода');
    if (tsOf(c.createdAt) > now.getTime() - 20 * 86400000) c.tags.push('Новичок');
    if (i === 14) c.tags.push('Сотрудник');
  });
  for (const c of dormant) c.bonus = c.bonus || R(2, 12) * 50;

  // заказы
  const orders = [];
  const NO = 60;
  for (let i = 1; i <= NO; i++) {
    const off = i <= 5 ? 0 : -R(1, 28);
    let created = at(off, R(10 * 60, 20 * 60));
    if (created > now) created = addMin(now, -R(20, 240));
    const items = [];
    const used = new Set();
    for (let k = 0, n = R(1, 3); k < n; k++) {
      const p = pick(products);
      if (used.has(p.id)) continue;
      used.add(p.id);
      items.push({ productId: p.id, qty: chance(0.25) ? 2 : 1, price: p.price });
    }
    const age = (day0 - startOfDay(created)) / 86400000;
    const r = rnd();
    const status = age >= 3 ? (r < 0.82 ? 'done' : 'cancelled') : age >= 1 ? (r < 0.5 ? 'ready' : r < 0.85 ? 'done' : 'paid') : r < 0.55 ? 'new' : r < 0.85 ? 'paid' : 'ready';
    orders.push({
      id: `o${i}`, clientId: pickClient().id, items, total: items.reduce((a, it) => a + it.qty * it.price, 0), status,
      pickupAt: toLocalISO(addMin(created, R(1, 2) * 1440 + R(0, 3) * 60)), createdAt: toLocalISO(created, true),
    });
  }
  orders.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  orders.forEach((o, i) => { o.id = `o${i + 1}`; });

  const broadcasts = [
    { id: 'bc1', segment: 'all', text: 'Друзья, в эти выходные работаем до 22:00. Запишитесь заранее, времени на всех хватит.', sentAt: toLocalISO(at(-14, 12 * 60 + 5), true), recipients: clients.length },
    { id: 'bc2', segment: 'lapsed', text: '{name}, давно вас не было. Дарим 300 бонусов на следующий визит — они уже на вашем счёте.', sentAt: toLocalISO(at(-6, 11 * 60 + 40), true), recipients: dormant.length },
  ];

  const state = {
    meta: { v: 1, day: ymd(day0), seededAt: toLocalISO(now, true) },
    counters: { b: bookings.length, o: orders.length, c: clients.length, bc: broadcasts.length, bm: 0, m: masters.length, s: services.length, p: products.length },
    masters, services, products, clients, bookings, orders, broadcasts, botMessages: [],
  };
  if (texts) {
    const recent = bookings.filter((b) => tsOf(b.createdAt) <= now.getTime()).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-30);
    const ctx = { texts, now: () => now };
    for (const b of recent) {
      pushMsg(state, ctx, 'client', 'booking_created_client', bookingVars(state, b), b.clientId, tsOf(b.createdAt) + 1000);
      if (b.source === 'telegram') pushMsg(state, ctx, 'owner', 'booking_new_owner', bookingVars(state, b), b.clientId, tsOf(b.createdAt) + 1500);
      if (b.status === 'confirmed') pushMsg(state, ctx, 'client', 'booking_confirmed_client', bookingVars(state, b), b.clientId, tsOf(b.createdAt) + 600000);
    }
    state.botMessages.sort((a, b) => a.ts - b.ts);
    state.botMessages.forEach((m, i) => { m.id = `bm${i + 1}`; });
    state.counters.bm = state.botMessages.length;
  }
  return state;
}

/* ───────────── шаблоны бота ───────────── */
export const renderTpl = (tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '')).replace(/ \(\)/g, '');
export function bookingVars(state, b) {
  const c = state.clients.find((x) => x.id === b.clientId) || {};
  const m = state.masters.find((x) => x.id === b.masterId) || {};
  const svc = serviceTitles(state, b.serviceIds);
  return {
    id: b.id, name: (c.name || 'гость').split(' ')[0], client: c.name || '', phone: c.phone || '',
    services: svc, service: svc, date: fmtDate(b.start), time: fmtTime(b.start), master: m.name || '',
    price: fmtNum(b.price), status: STATUS_LABEL.booking[b.status] || b.status, comment_line: b.comment ? `\nКомментарий: ${b.comment}` : '', shop: SHOP.name, address: SHOP.address,
  };
}
export function orderVars(state, o) {
  const c = state.clients.find((x) => x.id === o.clientId) || {};
  return {
    id: o.id, name: (c.name || 'гость').split(' ')[0], client: c.name || '', phone: c.phone || '', total: fmtNum(o.total),
    items: o.items.map((it) => `${state.products.find((p) => p.id === it.productId)?.title || '—'} × ${it.qty}`).join('\n'),
    pickup: fmtDateTime(o.pickupAt), status: STATUS_LABEL.order[o.status] || o.status, shop: SHOP.name, address: SHOP.address,
  };
}
export const serviceTitles = (state, ids) => ids.map((id) => state.services.find((s) => s.id === id)?.title).filter(Boolean).join(' + ');
/** Кнопки под сообщением: [ключ текста или литерал, действие]. */
const BUTTONS = {
  start_greeting: [['open_button', 'webapp']],
  booking_created_client: [['btn_my_bookings', 'webapp:bookings'], ['btn_cancel', 'booking:cancel:{id}']],
  booking_new_owner: [['btn_confirm', 'booking:confirm:{id}'], ['btn_cancel', 'booking:cancel:{id}']],
  order_new_owner: [['btn_ready', 'order:ready:{id}']],
};
export function buildBotMessage(texts, key, vars) {
  const t = texts?.[key];
  if (typeof t !== 'string') return null;
  return { text: renderTpl(t, vars), buttons: (BUTTONS[key] || []).map(([tk, act]) => ({ text: texts[tk] || tk, action: renderTpl(act, vars) })) };
}
function nextId(state, prefix) { state.counters[prefix] = (state.counters[prefix] || 0) + 1; return prefix + state.counters[prefix]; }
function pushMsg(state, ctx, to, key, vars, clientId, ts) {
  const built = buildBotMessage(ctx.texts, key, vars);
  if (!built) return null;
  const msg = { id: nextId(state, 'bm'), to, clientId, text: built.text, buttons: built.buttons, ts: ts ?? ctx.now().getTime() };
  state.botMessages.push(msg);
  return msg;
}

/* ───────────── слоты и конфликты ───────────── */
const err = (code, message) => Object.assign(new Error(message), { code });
export function hasConflict(bookings, { masterId, start, end, ignoreId }) {
  const s = tsOf(start), e = tsOf(end);
  return bookings.find((b) => b.masterId === masterId && b.id !== ignoreId && b.status !== 'cancelled' && s < tsOf(b.end) && tsOf(b.start) < e) || null;
}
export function durationOf(state, serviceIds) {
  const d = serviceIds.reduce((a, id) => a + (state.services.find((s) => s.id === id)?.durationMin || 0), 0);
  return d || 30;
}
/** Проверка размещения записи. Возвращает null или {code,message}. */
export function checkPlacement(state, { masterId, start, end, ignoreId }) {
  const m = state.masters.find((x) => x.id === masterId);
  if (!m) return { code: 'bad_master', message: 'Мастер не найден' };
  const sd = parseLocal(start);
  if (!m.workDays.includes(isoWeekday(sd))) return { code: 'day_off', message: `${m.name.split(' ')[0]} в этот день не работает` };
  const s = minutesOfDay(start), e = minutesOfDay(end);
  if (ymd(sd) !== end.slice(0, 10) || s < hmToMin(m.hours.start) || e > hmToMin(m.hours.end)) return { code: 'outside_hours', message: `Вне рабочих часов мастера (${m.hours.start}–${m.hours.end})` };
  const c = hasConflict(state.bookings, { masterId, start, end, ignoreId });
  if (c) return { code: 'conflict', message: `Время занято: ${fmtTime(c.start)}–${fmtTime(c.end)}` };
  return null;
}
export function computeSlots(state, { masterId, date, serviceIds = [], ignoreBookingId } = {}, now = new Date()) {
  const dur = durationOf(state, serviceIds);
  const day = parseLocal(date);
  const wd = isoWeekday(day);
  const list = masterId && masterId !== 'any' ? state.masters.filter((m) => m.id === masterId) : state.masters;
  const byTime = new Map();
  for (const m of list) {
    if (!m.workDays.includes(wd)) continue;
    const h0 = hmToMin(m.hours.start), h1 = hmToMin(m.hours.end);
    const busyList = state.bookings.filter((b) => b.masterId === m.id && b.status !== 'cancelled' && b.id !== ignoreBookingId && b.start.slice(0, 10) === date).map((b) => [minutesOfDay(b.start), minutesOfDay(b.end)]);
    for (let t = h0; t + dur <= h1; t += STEP_MIN) {
      if (addMin(day, t) < now) continue;
      if (busyList.some(([a, b]) => t < b && a < t + dur)) continue;
      const time = minToHm(t);
      if (!byTime.has(time)) byTime.set(time, { time, start: `${date}T${time}`, end: toLocalISO(addMin(day, t + dur)), masterId: m.id, masterIds: [] });
      byTime.get(time).masterIds.push(m.id);
    }
  }
  return [...byTime.values()].sort((a, b) => a.time.localeCompare(b.time));
}

/* ───────────── аналитика ───────────── */
export function computeStats(state, { from, to } = {}, now = new Date()) {
  const f = from || ymd(addDays(now, -29)), t = to || ymd(now);
  const days = [];
  for (let d = parseLocal(f); ymd(d) <= t; d = addDays(d, 1)) days.push(ymd(d));
  const by = Object.fromEntries(days.map((d) => [d, { date: d, revenue: 0, services: 0, products: 0, bookings: 0, orders: 0, expected: 0 }]));
  const booked = {}, cap = {};
  for (const m of state.masters) {
    booked[m.id] = 0; cap[m.id] = 0;
    for (const d of days) if (m.workDays.includes(isoWeekday(parseLocal(d)))) cap[m.id] += hmToMin(m.hours.end) - hmToMin(m.hours.start);
  }
  let done = 0, cancelled = 0, noShow = 0;
  for (const b of state.bookings) {
    const d = b.start.slice(0, 10), row = by[d];
    if (!row) continue;
    if (b.status === 'cancelled') { cancelled++; continue; }
    if (b.status === 'no_show') noShow++;
    row.bookings++;
    booked[b.masterId] += minutesOfDay(b.end) - minutesOfDay(b.start);
    if (b.status === 'done') { row.services += b.price; done++; }
    else if ((b.status === 'new' || b.status === 'confirmed') && parseLocal(b.end) > now) row.expected += b.price;
  }
  for (const o of state.orders) {
    const row = by[o.createdAt.slice(0, 10)];
    if (!row || o.status === 'cancelled') continue;
    if (o.status === 'new') { row.expected += o.total; continue; }
    row.products += o.total; row.orders++;
  }
  const rows = days.map((d) => { const r = by[d]; r.revenue = r.services + r.products; return r; });
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  const load = {};
  for (const m of state.masters) load[m.id] = cap[m.id] ? Math.min(100, Math.round((booked[m.id] / cap[m.id]) * 100)) : 0;
  const capSum = Object.values(cap).reduce((a, b) => a + b, 0), bookedSum = Object.values(booked).reduce((a, b) => a + b, 0);
  return {
    from: f, to: t, revenue: sum('revenue'), servicesRevenue: sum('services'), productsRevenue: sum('products'), expected: sum('expected'),
    bookings: sum('bookings'), done, cancelled, noShow, avgCheck: done ? Math.round(sum('services') / done) : 0,
    newClients: state.clients.filter((c) => { const d = c.createdAt.slice(0, 10); return d >= f && d <= t; }).length,
    load, loadAvg: capSum ? Math.min(100, Math.round((bookedSum / capSum) * 100)) : 0, byDay: rows,
  };
}
export function clientStats(state, clientId) {
  const bs = state.bookings.filter((b) => b.clientId === clientId);
  const done = bs.filter((b) => b.status === 'done');
  const os = state.orders.filter((o) => o.clientId === clientId && o.status !== 'cancelled' && o.status !== 'new');
  const ltv = done.reduce((a, b) => a + b.price, 0) + os.reduce((a, o) => a + o.total, 0);
  return { visits: done.length, noShow: bs.filter((b) => b.status === 'no_show').length, ltv, avgCheck: done.length ? Math.round(done.reduce((a, b) => a + b.price, 0) / done.length) : 0, ordersCount: os.length, upcoming: bs.filter((b) => (b.status === 'new' || b.status === 'confirmed') && parseLocal(b.end) > new Date()).length };
}
export function segmentClients(state, segment, now = new Date()) {
  if (segment === 'lapsed') return state.clients.filter((c) => c.lastVisit && tsOf(c.lastVisit) < now.getTime() - 30 * 86400000);
  if (segment === 'bonus') return state.clients.filter((c) => c.bonus > 0);
  if (segment?.startsWith('tag:')) return state.clients.filter((c) => c.tags.includes(segment.slice(4)));
  return state.clients.slice();
}
export const segmentLabel = (s) => (s === 'lapsed' ? 'Давно не были (>30 дней)' : s === 'bonus' ? 'С бонусами' : s?.startsWith('tag:') ? `Тег «${s.slice(4)}»` : 'Все клиенты');
export const allTags = (state) => [...new Set(state.clients.flatMap((c) => c.tags))].sort();

/* ───────────── движок мутаций (общий для адаптеров) ───────────── */
const BOOKING_PATCH = ['status', 'masterId', 'start', 'end', 'serviceIds', 'comment', 'price'];
const E = (type, payload, prev) => ({ type, payload, ...(prev !== undefined ? { prev } : {}) });
const clone = (x) => JSON.parse(JSON.stringify(x));

function upsertClientIn(state, data, events) {
  let c = (data.id && state.clients.find((x) => x.id === data.id)) || (data.tgId && state.clients.find((x) => x.tgId === data.tgId));
  const now = nowISO();
  if (c) {
    const prev = clone(c);
    for (const k of ['name', 'phone', 'username', 'tags', 'bonus', 'notes', 'lastVisit', 'tgId']) if (data[k] !== undefined) c[k] = data[k];
    events.push(E('client.updated', clone(c), prev));
  } else {
    c = { id: nextId(state, 'c'), tgId: data.tgId ?? null, username: data.username || '', name: data.name || 'Новый клиент', phone: data.phone || '', tags: data.tags || [], bonus: data.bonus || 0, source: data.source || 'telegram', createdAt: now, lastVisit: null, notes: data.notes || '' };
    if (!c.tags.length) c.tags.push('Новичок');
    state.clients.push(c);
    events.push(E('client.updated', clone(c), null));
  }
  return c;
}

const engine = {
  createBooking(state, data, ctx) {
    const events = [];
    const serviceIds = (data.serviceIds || []).filter((id) => state.services.some((s) => s.id === id));
    if (!serviceIds.length) throw err('no_services', 'Выберите хотя бы одну услугу');
    const client = data.clientId ? state.clients.find((c) => c.id === data.clientId) : null;
    if (!client && !data.client) throw err('no_client', 'Не указан клиент');
    const dur = durationOf(state, serviceIds);
    const start = data.start;
    const end = data.end || toLocalISO(addMin(parseLocal(start), dur));
    let masterId = data.masterId;
    if (!masterId || masterId === 'any') {
      const day = start.slice(0, 10);
      const slot = computeSlots(state, { masterId: 'any', date: day, serviceIds }, new Date(0)).find((s) => s.time === start.split('T')[1].slice(0, 5));
      if (!slot) throw err('conflict', 'На это время нет свободных мастеров');
      masterId = slot.masterId;
    }
    const bad = checkPlacement(state, { masterId, start, end });
    if (bad) throw err(bad.code, bad.message);
    const c = client || upsertClientIn(state, data.client, events);
    const source = data.source || ctx.source || 'crm';
    const b = {
      id: nextId(state, 'b'), clientId: c.id, masterId, serviceIds, start, end,
      price: data.price ?? serviceIds.reduce((a, id) => a + state.services.find((s) => s.id === id).price, 0),
      status: data.status || (source === 'crm' ? 'confirmed' : 'new'), source, comment: data.comment || '', createdAt: nowISO(ctx.now()),
    };
    state.bookings.push(b);
    events.push(E('booking.created', clone(b)));
    const vars = bookingVars(state, b);
    const m1 = pushMsg(state, ctx, 'client', b.status === 'confirmed' ? 'booking_confirmed_client' : 'booking_created_client', vars, c.id);
    if (m1) events.push(E('bot.message', m1));
    if (source === 'telegram') { const m2 = pushMsg(state, ctx, 'owner', 'booking_new_owner', vars, c.id); if (m2) events.push(E('bot.message', m2)); }
    return { result: clone(b), events };
  },

  updateBooking(state, [id, patch, opts = {}], ctx) {
    const b = state.bookings.find((x) => x.id === id);
    if (!b) throw err('not_found', 'Запись не найдена');
    const prev = clone(b);
    const next = { ...b };
    for (const k of BOOKING_PATCH) if (patch[k] !== undefined) next[k] = patch[k];
    if (patch.serviceIds) {
      next.serviceIds = patch.serviceIds.filter((sid) => state.services.some((s) => s.id === sid));
      if (patch.end === undefined) next.end = toLocalISO(addMin(parseLocal(next.start), durationOf(state, next.serviceIds)));
      if (patch.price === undefined) next.price = next.serviceIds.reduce((a, sid) => a + state.services.find((s) => s.id === sid).price, 0);
    } else if (patch.start && patch.end === undefined) {
      next.end = toLocalISO(addMin(parseLocal(next.start), minutesOfDay(b.end) - minutesOfDay(b.start)));
    }
    const moved = next.start !== b.start || next.masterId !== b.masterId || next.end !== b.end;
    if (moved && next.status !== 'cancelled') {
      const bad = checkPlacement(state, { masterId: next.masterId, start: next.start, end: next.end, ignoreId: id });
      if (bad) throw err(bad.code, bad.message);
    }
    Object.assign(b, next);
    const events = [E('booking.updated', clone(b), prev)];
    const vars = bookingVars(state, b);
    const say = (to, key, extra = {}) => { const m = pushMsg(state, ctx, to, key, { ...vars, ...extra }, b.clientId); if (m) events.push(E('bot.message', m)); };
    if (prev.status !== b.status) {
      if (b.status === 'confirmed') say('client', 'booking_confirmed_client');
      else if (b.status === 'cancelled') { say('client', 'booking_cancelled_client'); if (opts.by === 'client') say('owner', 'booking_cancelled_by_client_owner'); }
      else if (b.status === 'no_show') say('client', 'booking_no_show_client');
      else if (b.status === 'done') {
        const client = state.clients.find((c) => c.id === b.clientId);
        const bonus = Math.round((b.price * 0.05) / 10) * 10;
        if (client) {
          const cp = clone(client);
          client.bonus += bonus; client.lastVisit = b.end;
          client.tags = client.tags.filter((t) => t !== 'Новичок' || state.bookings.filter((x) => x.clientId === client.id && x.status === 'done').length < 2);
          events.push(E('client.updated', clone(client), cp));
        }
        say('client', 'booking_done_client', { bonus });
      }
    } else if (moved && b.status !== 'cancelled') say('client', 'booking_updated_client');
    return { result: clone(b), events };
  },

  createOrder(state, data, ctx) {
    const events = [];
    const client = data.clientId ? state.clients.find((c) => c.id === data.clientId) : null;
    if (!client && !data.client) throw err('no_client', 'Не указан клиент');
    const items = (data.items || []).map((it) => { const p = state.products.find((x) => x.id === it.productId); return p && it.qty > 0 ? { productId: p.id, qty: it.qty, price: it.price ?? p.price } : null; }).filter(Boolean);
    if (!items.length) throw err('no_items', 'Корзина пуста');
    const c = client || upsertClientIn(state, data.client, events);
    const now = ctx.now();
    const o = { id: nextId(state, 'o'), clientId: c.id, items, total: items.reduce((a, it) => a + it.qty * it.price, 0), status: 'new', pickupAt: data.pickupAt || toLocalISO(addDays(now, 1)), createdAt: nowISO(now) };
    state.orders.push(o);
    for (const it of items) { const p = state.products.find((x) => x.id === it.productId); p.stock = Math.max(0, p.stock - it.qty); }
    events.push(E('order.created', clone(o)));
    events.push(E('catalog.updated', { collection: 'products', stock: true }));
    const vars = orderVars(state, o);
    const m1 = pushMsg(state, ctx, 'client', 'order_created_client', vars, c.id); if (m1) events.push(E('bot.message', m1));
    const m2 = pushMsg(state, ctx, 'owner', 'order_new_owner', vars, c.id); if (m2) events.push(E('bot.message', m2));
    return { result: clone(o), events };
  },

  updateOrder(state, [id, patch], ctx) {
    const o = state.orders.find((x) => x.id === id);
    if (!o) throw err('not_found', 'Заказ не найден');
    const prev = clone(o);
    for (const k of ['status', 'pickupAt']) if (patch[k] !== undefined) o[k] = patch[k];
    const events = [E('order.updated', clone(o), prev)];
    if (prev.status !== o.status) {
      if (o.status === 'cancelled') { for (const it of o.items) { const p = state.products.find((x) => x.id === it.productId); if (p) p.stock += it.qty; } events.push(E('catalog.updated', { collection: 'products', stock: true })); }
      const key = { paid: 'order_paid_client', ready: 'order_ready_client', cancelled: 'order_cancelled_client' }[o.status];
      if (key) { const m = pushMsg(state, ctx, 'client', key, orderVars(state, o), o.clientId); if (m) events.push(E('bot.message', m)); }
    }
    return { result: clone(o), events };
  },

  upsertClient(state, data) {
    const events = [];
    const c = upsertClientIn(state, data, events);
    return { result: clone(c), events };
  },

  sendBotMessage(state, data, ctx) {
    const msg = { id: nextId(state, 'bm'), to: data.to || 'client', clientId: data.clientId, text: data.text, buttons: data.buttons || [], ts: ctx.now().getTime() };
    state.botMessages.push(msg);
    return { result: clone(msg), events: [E('bot.message', clone(msg))] };
  },

  sendBroadcast(state, data, ctx) {
    const targets = segmentClients(state, data.segment, ctx.now());
    const bc = { id: nextId(state, 'bc'), segment: data.segment || 'all', text: data.text, sentAt: nowISO(ctx.now()), recipients: targets.length };
    state.broadcasts.push(bc);
    const events = [E('broadcast.sent', clone(bc))];
    for (const c of targets) {
      const msg = { id: nextId(state, 'bm'), to: 'client', clientId: c.id, text: renderTpl(data.text, { name: c.name.split(' ')[0], shop: SHOP.name }), buttons: [{ text: 'Записаться', action: 'webapp' }], ts: ctx.now().getTime() };
      state.botMessages.push(msg);
      events.push(E('bot.message', clone(msg)));
    }
    return { result: clone(bc), events };
  },

  upsert(state, [collection, item], ctx) {
    if (!['services', 'products', 'masters'].includes(collection)) throw err('bad_collection', 'Недопустимая коллекция');
    const list = state[collection];
    const prefix = { services: 's', products: 'p', masters: 'm' }[collection];
    let cur = item.id && list.find((x) => x.id === item.id);
    if (cur) Object.assign(cur, item);
    else { cur = { id: nextId(state, prefix), ...item }; list.push(cur); }
    return { result: clone(cur), events: [E('catalog.updated', { collection, item: clone(cur) })] };
  },

  remove(state, [collection, id]) {
    if (!['services', 'products'].includes(collection)) throw err('bad_collection', 'Недопустимая коллекция');
    const i = state[collection].findIndex((x) => x.id === id);
    if (i < 0) throw err('not_found', 'Не найдено');
    state[collection].splice(i, 1);
    return { result: true, events: [E('catalog.updated', { collection, id, removed: true })] };
  },
};

/* ───────────── загрузка шаблонов ───────────── */
let textsPromise;
export function loadBotTexts() {
  textsPromise ||= (async () => {
    if (typeof process !== 'undefined' && process.versions?.node && typeof window === 'undefined') {
      const [{ readFile }, { fileURLToPath }] = await Promise.all([import('node:fs/promises'), import('node:url')]);
      return JSON.parse(await readFile(fileURLToPath(new URL('./bot-texts.json', import.meta.url)), 'utf8'));
    }
    const r = await fetch(new URL('./bot-texts.json', import.meta.url));
    if (!r.ok) throw new Error('bot-texts.json: ' + r.status);
    return r.json();
  })();
  return textsPromise;
}

/* ───────────── DemoAdapter ───────────── */
function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) };
}
export class DemoAdapter {
  constructor({ storage, key = STORAGE_KEY, channel = CHANNEL, texts, now = () => new Date(), seed } = {}) {
    this.storage = storage || (typeof window !== 'undefined' && window.localStorage ? window.localStorage : memoryStorage());
    this.key = key; this.channelName = channel; this.texts = texts; this.now = now; this.seed = seed;
    this.kind = 'demo'; this.origin = Math.random().toString(36).slice(2, 10); this.state = null; this.onEvent = () => {};
  }
  async init(onEvent) {
    this.onEvent = onEvent;
    this.texts ||= await loadBotTexts();
    this.state = this.#read();
    if (!this.state || this.state.meta?.v !== 1 || this.state.meta.day !== ymd(this.now())) { this.state = this.#fresh(); this.#write(); }
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(this.channelName);
      // localStorage между процессами синхронизируется с задержкой, поэтому состояние едет вместе с первым событием пачки
      this.bc.onmessage = (e) => { if (e.data?.state) this.#adopt(e.data.state); if (e.data?.event) this.onEvent(e.data.event); };
    }
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('storage', (e) => { if (e.key === this.key && e.newValue) { try { this.#adopt(JSON.parse(e.newValue)); } catch { /* пусто */ } } });
  }
  close() { this.bc?.close(); }
  #fresh() { return generateSeed({ today: this.now(), texts: this.texts, ...(this.seed ? { seed: this.seed } : {}) }); }
  #read() { try { const r = this.storage.getItem(this.key); return r ? JSON.parse(r) : null; } catch { return null; } }
  /** Чужое состояние принимаем только если оно новее нашего: запоздавшее storage-событие не должно затирать свежую запись */
  #adopt(st) { if (!st || typeof st !== 'object' || !st.meta) return; if ((st.meta.rev || 0) >= (this.state?.meta?.rev || 0)) this.state = st; }
  #write() { if (this.state?.meta) this.state.meta.rev = Math.max(Date.now(), (this.state.meta.rev || 0) + 1); try { this.storage.setItem(this.key, JSON.stringify(this.state)); } catch { /* квота */ } }
  #emit(events, source) {
    let first = true;
    for (const e of events) {
      const full = { ...e, ts: Date.now(), source, origin: this.origin };
      try { this.bc?.postMessage({ event: full, ...(first ? { state: this.state } : {}) }); } catch { /* нет канала */ }
      first = false;
      this.onEvent(full);
    }
  }
  #run(name, args, opts = {}) {
    const draft = clone(this.state); // откат при ошибке
    const { result, events } = engine[name](draft, args, { texts: this.texts, now: this.now, source: opts.source });
    this.state = draft; this.#write(); this.#emit(events, opts.source);
    return result;
  }
  get(c) { return this.state[c] || []; }
  createBooking(d, o) { return this.#run('createBooking', d, o); }
  updateBooking(id, p, o) { return this.#run('updateBooking', [id, p, o], o); }
  createOrder(d, o) { return this.#run('createOrder', d, o); }
  updateOrder(id, p, o) { return this.#run('updateOrder', [id, p], o); }
  upsertClient(d, o) { return this.#run('upsertClient', d, o); }
  sendBotMessage(d, o) { return this.#run('sendBotMessage', d, o); }
  sendBroadcast(d, o) { return this.#run('sendBroadcast', d, o); }
  upsert(c, item, o) { return this.#run('upsert', [c, item], o); }
  remove(c, id, o) { return this.#run('remove', [c, id], o); }
  slots(q) { return computeSlots(this.state, q, this.now()); }
  stats(q) { return computeStats(this.state, q, this.now()); }
  reset(o = {}) {
    this.state = this.#fresh(); this.#write();
    this.#emit([E('demo.reset', { at: nowISO(this.now()) })], o.source);
  }
}

/* ───────────── RemoteAdapter (REST + WS, контракт §8) ─────────────
   Контракт сервера: /api/slots → {slots:[{start,end,masterId}]}; /api/botmessages (X-Source: crm → бот реально отправляет); *.updated несут prevStatus; broadcast.sent несёт tgIds. */
export class RemoteAdapter {
  constructor({ baseUrl, token = null, initData = null, source = null, reconnectMs = 2000 } = {}) {
    this.source = source;
    this.base = String(baseUrl).replace(/\/$/, ''); this.token = token; this.initData = initData; this.reconnectMs = reconnectMs;
    this.kind = 'remote'; this.cache = {}; this.onEvent = () => {};
    this.collections = ['masters', 'services', 'products', 'clients', 'bookings', 'orders', 'broadcasts', 'botmessages'];
  }
  #headers(extra = {}) {
    const h = { 'Content-Type': 'application/json', ...extra };
    if (this.source) h['X-Source'] = this.source;
    if (this.token) h.Authorization = `Bearer ${this.token}`;
    if (this.initData) h['X-Telegram-Init-Data'] = this.initData;
    return h;
  }
  async #req(method, path, body) {
    const r = await fetch(this.base + path, { method, headers: this.#headers(), body: body === undefined ? undefined : JSON.stringify(body) });
    if (!r.ok) { let m = r.statusText; try { const j = await r.json(); m = j.detail?.message || j.detail || j.message || m; } catch { /* пусто */ } throw err(r.status === 409 ? 'conflict' : 'http_' + r.status, typeof m === 'string' ? m : JSON.stringify(m)); }
    return r.status === 204 ? null : r.json();
  }
  async init(onEvent) {
    this.onEvent = onEvent;
    await this.#loadAll();
    this.#connect();
  }
  async #loadAll() {
    const res = await Promise.all(this.collections.map((c) => this.#req('GET', '/api/' + c).catch(() => [])));
    this.collections.forEach((c, i) => { this.cache[c === 'botmessages' ? 'botMessages' : c] = res[i]; });
  }
  #connect() {
    const url = this.base.replace(/^http/, 'ws') + '/ws' + (this.token ? `?token=${encodeURIComponent(this.token)}` : this.initData ? `?initData=${encodeURIComponent(this.initData)}` : '');
    const ws = (this.ws = new WebSocket(url));
    ws.onmessage = (m) => { try { const e = JSON.parse(m.data); this.#apply(e); this.onEvent(e); } catch { /* мусор */ } };
    ws.onclose = () => setTimeout(() => this.#loadAll().then(() => this.#connect()).catch(() => this.#connect()), this.reconnectMs);
  }
  #apply(e) {
    const put = (key, item) => { const l = (this.cache[key] ||= []); const i = l.findIndex((x) => x.id === item.id); if (i >= 0) l[i] = item; else l.push(item); };
    const t = e.type, p = e.payload;
    if (t.startsWith('booking.')) put('bookings', p);
    else if (t.startsWith('order.')) put('orders', p);
    else if (t === 'client.updated') put('clients', p);
    else if (t === 'broadcast.sent') put('broadcasts', p);
    else if (t === 'bot.message') put('botMessages', p);
    else if (t === 'catalog.updated') this.#loadAll().then(() => this.onEvent({ ...e, type: 'catalog.updated' }));
  }
  get(c) { return this.cache[c] || []; }
  createBooking(d) { return this.#req('POST', '/api/bookings', d); }
  updateBooking(id, p, o) { return this.#req('PATCH', `/api/bookings/${id}`, { ...p, ...(o?.by ? { by: o.by } : {}) }); }
  createOrder(d) { return this.#req('POST', '/api/orders', d); }
  updateOrder(id, p) { return this.#req('PATCH', `/api/orders/${id}`, p); }
  upsertClient(d) { return d.id ? this.#req('PATCH', `/api/clients/${d.id}`, d) : this.#req('POST', '/api/clients', d); }
  sendBotMessage(d) { return this.#req('POST', '/api/botmessages', d); }
  sendBroadcast(d) { return this.#req('POST', '/api/broadcasts', d); }
  upsert(c, item) { return item.id ? this.#req('PUT', `/api/${c}/${item.id}`, item) : this.#req('POST', `/api/${c}`, item); }
  remove(c, id) { return this.#req('DELETE', `/api/${c}/${id}`); }
  async slots({ masterId, date, serviceIds = [] }) { const r = await this.#req('GET', `/api/slots?${new URLSearchParams({ masterId: masterId || 'any', date, serviceIds: serviceIds.join(',') })}`); return (r.slots || r).map((x) => ({ ...x, time: x.time || fmtTime(x.start), masterIds: x.masterIds || [x.masterId] })); }
  stats({ from, to } = {}) { return this.#req('GET', `/api/stats?${new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) })}`); }
  reset() { return Promise.reject(err('unsupported', 'Сброс доступен только в демо-режиме')); }
}

/* ───────────── store ───────────── */
export function createStore(adapter, { source = 'app' } = {}) {
  const subs = new Set();
  const NO_PAYLOAD = new Set(['demo.reset', 'catalog.updated']);
  /** Битые события (не объект, нет type, нет payload) молча отбрасываются */
  const valid = (e) => !!e && typeof e === 'object' && typeof e.type === 'string' && e.type !== '' && (NO_PAYLOAD.has(e.type) || (e.payload && typeof e.payload === 'object'));
  const dispatch = (e) => { if (!valid(e)) return; for (const fn of [...subs]) { try { fn(e); } catch (x) { console.error(x); } } };
  const o = { source };
  const store = {
    adapter, source, kind: adapter.kind,
    get: (c) => adapter.get(c),
    byId: (c, id) => adapter.get(c).find((x) => x.id === id) || null,
    /** Снимок всего состояния (для расчётов computeStats/checkPlacement/…) */
    snapshot: () => ({ masters: adapter.get('masters'), services: adapter.get('services'), products: adapter.get('products'), clients: adapter.get('clients'), bookings: adapter.get('bookings'), orders: adapter.get('orders'), broadcasts: adapter.get('broadcasts'), botMessages: adapter.get('botMessages') }),
    createBooking: (d) => adapter.createBooking(d, o),
    updateBooking: (id, p, opts = {}) => adapter.updateBooking(id, p, { ...o, ...opts }),
    createOrder: (d) => adapter.createOrder(d, o),
    updateOrder: (id, p) => adapter.updateOrder(id, p, o),
    upsertClient: (d) => adapter.upsertClient(d, o),
    sendBroadcast: (d) => adapter.sendBroadcast(d, o),
    sendBotMessage: (d) => adapter.sendBotMessage(d, o),
    upsert: (c, item) => adapter.upsert(c, item, o),
    remove: (c, id) => adapter.remove(c, id, o),
    slots: (q) => adapter.slots(q),
    stats: (q) => adapter.stats(q),
    check: (q) => checkPlacement(store.snapshot(), q),
    reset: () => adapter.reset(o),
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    ready: null,
  };
  store.ready = Promise.resolve(adapter.init(dispatch)).then(() => store);
  return store;
}
/** Выбирает адаптер: ?api=https://… или globalThis.RITM_CONFIG.api → Remote, иначе Demo. */
export function openStore({ source = 'app', api, token } = {}) {
  const qs = new URLSearchParams(globalThis.location?.search || '');
  const url = api || qs.get('api') || globalThis.RITM_CONFIG?.api;
  const adapter = url ? new RemoteAdapter({ source, baseUrl: url, token: token || qs.get('token') || globalThis.RITM_CONFIG?.token, initData: globalThis.Telegram?.WebApp?.initData || null }) : new DemoAdapter();
  return createStore(adapter, { source });
}
export const resetDemo = (store) => store.reset();

/* ───────────── экспорт сида ───────────── */
export async function exportSeed({ today = new Date() } = {}) {
  const texts = await loadBotTexts();
  return generateSeed({ today, texts });
}
