// Синглтон приложения: стор и общие хелперы для видов
import { openStore, fmtMoney, fmtDate, fmtTime, serviceTitles, clientStats } from './core.js';

export const store = openStore({ source: 'crm' });
// Приглушённые цвета мастеров — песок, шалфей, сталь, глина (на чёрном фоне; общие данные не трогаем)
const MASTER_TONE = { m1: '#C9A66B', m2: '#8FAE92', m3: '#7F9BB8', m4: '#C47F65' };
const tone = (m) => (m && MASTER_TONE[m.id] ? { ...m, color: MASTER_TONE[m.id] } : m);
const _snapshot = store.snapshot.bind(store), _byId = store.byId.bind(store);
store.snapshot = () => { const s = _snapshot(); return { ...s, masters: s.masters.map(tone) }; };
store.byId = (c, id) => (c === 'masters' ? tone(_byId(c, id)) : _byId(c, id));
export const snap = () => store.snapshot();
export const go = (path) => { location.hash = '#/' + path.replace(/^#?\/?/, ''); };
export const client = (id) => store.byId('clients', id);
export const master = (id) => store.byId('masters', id);
export const svcTitle = (b) => serviceTitles(snap(), b.serviceIds);
export const clientName = (id) => client(id)?.name || '—';
export const masterColor = (id) => master(id)?.color || 'var(--gray)';
export const isMobile = () => matchMedia('(max-width: 760px)').matches;
export const isEmbed = new URLSearchParams(location.search).get('embed') === '1';
export const stats = (q) => store.stats(q);
export const cstats = (id) => clientStats(snap(), id);
export const orderSummary = (o) => o.items.map((it) => `${store.byId('products', it.productId)?.title || '—'}${it.qty > 1 ? ' ×' + it.qty : ''}`).join(', ');

/** Мягкая подсветка новых элементов после перерисовки */
export const flashQueue = new Set();
export const flash = (...ids) => ids.forEach((i) => flashQueue.add(i));
export function applyFlash(root = document) {
  for (const id of flashQueue) root.querySelectorAll(`[data-fid="${id}"]`).forEach((el) => { el.classList.remove('flash', 'flash-card'); void el.offsetWidth; el.classList.add(el.tagName === 'TR' ? 'flash' : 'flash-card'); });
  flashQueue.clear();
}
export { fmtMoney, fmtDate, fmtTime };
