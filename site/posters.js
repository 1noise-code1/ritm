/* Рисованные «постеры» экранов: для мобильных, запасного режима и пока iframe не загрузился. */
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }

export function drawPoster(kind, w, h) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  kind === 'crm' ? crm(c, w, h) : app(c, w, h);
  return cv;
}

function crm(c, w, h) {
  const k = w / 1280, S = (v) => v * k;
  const F = (px, wt = 500, mono) => `${wt} ${S(px)}px ${mono ? 'JetBrains Mono, monospace' : 'Inter, system-ui, sans-serif'}`;
  c.fillStyle = '#0E0F13'; c.fillRect(0, 0, w, h);
  // сайдбар
  c.fillStyle = '#16181D'; c.fillRect(0, 0, S(52), h);
  c.fillStyle = '#FF6A3D'; rr(c, S(12), S(12), S(28), S(28), S(8)); c.fill();
  for (let i = 0; i < 8; i++) { c.fillStyle = i === 0 ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.06)'; rr(c, S(12), S(64 + i * 40), S(28), S(28), S(8)); c.fill(); }
  // шапка
  c.fillStyle = '#ECEDEF'; c.font = F(15, 600); c.fillText('Сводка', S(76), S(30));
  c.fillStyle = '#8A8F98'; c.font = F(12); c.fillText('Кедр и Сталь · сегодня', S(76), S(48));
  c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 1; c.beginPath(); c.moveTo(S(52), S(60)); c.lineTo(w, S(60)); c.stroke();
  // KPI
  const kp = [['Выручка сегодня', '24 800 ₽'], ['Записи сегодня', '14'], ['Средний чек', '1 770 ₽'], ['Загрузка', '72%']];
  kp.forEach((q, i) => {
    const x = S(76 + i * 290), y = S(80);
    c.fillStyle = '#16181D'; rr(c, x, y, S(270), S(86), S(12)); c.fill(); c.strokeStyle = 'rgba(255,255,255,.08)'; c.stroke();
    c.fillStyle = '#8A8F98'; c.font = F(12); c.fillText(q[0], x + S(16), y + S(28));
    c.fillStyle = '#ECEDEF'; c.font = F(24, 600, true); c.fillText(q[1], x + S(16), y + S(62));
  });
  // график
  c.fillStyle = '#16181D'; rr(c, S(76), S(184), S(740), S(300), S(12)); c.fill(); c.strokeStyle = 'rgba(255,255,255,.08)'; c.stroke();
  c.fillStyle = '#ECEDEF'; c.font = F(13, 600); c.fillText('Выручка за 30 дней', S(96), S(214));
  const pts = []; for (let i = 0; i < 30; i++) pts.push(0.45 + 0.28 * Math.sin(i * 0.55) + 0.18 * Math.sin(i * 1.9 + 1) + i * 0.006);
  c.beginPath(); pts.forEach((p, i) => { const x = S(96 + i * 24), y = S(450 - p * 200); i ? c.lineTo(x, y) : c.moveTo(x, y); });
  c.strokeStyle = '#FF6A3D'; c.lineWidth = S(2.4); c.lineJoin = 'round'; c.stroke();
  c.lineTo(S(96 + 29 * 24), S(460)); c.lineTo(S(96), S(460)); c.closePath();
  const g = c.createLinearGradient(0, S(250), 0, S(460)); g.addColorStop(0, 'rgba(255,106,61,.28)'); g.addColorStop(1, 'rgba(255,106,61,0)');
  c.fillStyle = g; c.fill();
  // ближайшие записи
  c.fillStyle = '#16181D'; rr(c, S(836), S(184), S(400), S(300), S(12)); c.fill(); c.strokeStyle = 'rgba(255,255,255,.08)'; c.stroke();
  c.fillStyle = '#ECEDEF'; c.font = F(13, 600); c.fillText('Ближайшие записи', S(856), S(214));
  const rows = [['12:00', 'Стрижка + борода', '#2BD9C5'], ['12:45', 'Стрижка', '#FF6A3D'], ['13:30', 'Моделирование бороды', '#5B8DEF'], ['14:15', 'Королевское бритьё', '#2BD9C5'], ['15:00', 'Стрижка', '#FF6A3D']];
  rows.forEach((r, i) => {
    const y = S(244 + i * 46);
    c.fillStyle = r[2]; rr(c, S(856), y, S(3), S(30), S(2)); c.fill();
    c.fillStyle = '#8A8F98'; c.font = F(12, 500, true); c.fillText(r[0], S(870), y + S(20));
    c.fillStyle = '#ECEDEF'; c.font = F(13); c.fillText(r[1], S(930), y + S(20));
  });
  // лента
  c.fillStyle = '#16181D'; rr(c, S(76), S(504), S(1160), S(260), S(12)); c.fill(); c.strokeStyle = 'rgba(255,255,255,.08)'; c.stroke();
  c.fillStyle = '#ECEDEF'; c.font = F(13, 600); c.fillText('Лента событий', S(96), S(534));
  [['booking.created', 'Новая запись из Telegram'], ['bot.message', 'Клиенту отправлено подтверждение'], ['order.created', 'Заказ: самовывоз']].forEach((r, i) => {
    const y = S(562 + i * 40);
    c.fillStyle = '#2BD9C5'; c.font = F(12, 500, true); c.fillText(r[0], S(96), y + S(14));
    c.fillStyle = '#8A8F98'; c.font = F(13); c.fillText(r[1], S(250), y + S(14));
  });
}

function app(c, w, h) {
  const k = w / 390, S = (v) => v * k;
  const F = (px, wt = 500) => `${wt} ${S(px)}px Inter, system-ui, sans-serif`;
  c.fillStyle = '#17181C'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#ECEDEF'; c.font = F(20, 650); c.fillText('Кедр и Сталь', S(20), S(86));
  c.fillStyle = '#8A8F98'; c.font = F(13); c.fillText('Барбершоп · Выберите услуги', S(20), S(108));
  const sv = [['Стрижка', '45 мин', '1 200 ₽', 1], ['Борода', '30 мин', '600 ₽', 1], ['Королевское бритьё', '40 мин', '1 400 ₽', 0], ['Стрижка + борода', '75 мин', '1 800 ₽', 0], ['Камуфляж седины', '30 мин', '900 ₽', 0]];
  sv.forEach((s, i) => {
    const y = S(132 + i * 78);
    c.fillStyle = s[3] ? 'rgba(200,131,75,.16)' : '#202228'; rr(c, S(16), y, S(358), S(66), S(14)); c.fill();
    c.strokeStyle = s[3] ? '#C8834B' : 'rgba(255,255,255,.06)'; c.lineWidth = s[3] ? S(1.5) : 1; c.stroke();
    c.fillStyle = '#ECEDEF'; c.font = F(15, 600); c.fillText(s[0], S(32), y + S(28));
    c.fillStyle = '#8A8F98'; c.font = F(12.5); c.fillText(s[1], S(32), y + S(48));
    c.fillStyle = '#ECEDEF'; c.font = F(15, 600); c.textAlign = 'right'; c.fillText(s[2], S(358), y + S(38)); c.textAlign = 'left';
  });
  c.fillStyle = '#C8834B'; rr(c, S(16), S(690), S(358), S(50), S(14)); c.fill();
  c.fillStyle = '#17181C'; c.font = F(15.5, 650); c.textAlign = 'center'; c.fillText('Записаться · 1 800 ₽', S(195), S(721)); c.textAlign = 'left';
  c.fillStyle = '#1D2027'; c.fillRect(0, S(770), w, h - S(770));
  ['Запись', 'Магазин', 'Записи', 'Профиль'].forEach((t, i) => {
    c.fillStyle = i === 0 ? '#C8834B' : '#8A8F98'; c.font = F(11, 600); c.textAlign = 'center'; c.fillText(t, S(49 + i * 97), S(812)); c.textAlign = 'left';
    c.beginPath(); c.arc(S(49 + i * 97), S(790), S(5), 0, 7); c.fill();
  });
}
