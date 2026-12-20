import { store, snap } from '../app.js';
import { esc, icon, empty, openModal, confirmDialog, toast, $ } from '../ui.js';
import { act } from '../components.js';
import { fmtMoney, plural } from '../core.js';

export const title = 'Каталог';
let tab = 'services';

const glyph = (p) => `<span class="av" style="--sz:34px;border-radius:9px">${esc(p.title[0])}</span>`;
function services() {
  const S = snap();
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Услуга</th><th class="hide-m">Категория</th><th class="r">Длительность</th><th class="r">Цена</th><th></th></tr></thead><tbody>${S.services.map((s) => `<tr data-edit="${s.id}"><td><div class="cell-p"><div style="min-width:0"><b>${esc(s.title)}</b><small>${esc(s.description)}</small></div></div></td><td class="hide-m"><span class="chip">${esc(s.category)}</span></td><td class="r mono">${s.durationMin} мин</td><td class="r mono">${fmtMoney(s.price)}</td><td class="r"><button class="btn ghost icon sm danger" data-del="${s.id}" aria-label="Удалить">${icon('trash', 14)}</button></td></tr>`).join('')}</tbody></table></div>`;
}
function products() {
  const S = snap();
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Товар</th><th class="hide-m">Категория</th><th class="r">Цена</th><th class="r">Остаток</th><th></th></tr></thead><tbody>${S.products.map((p) => `<tr data-edit="${p.id}"><td><div class="cell-p">${glyph(p)}<div style="min-width:0"><b>${esc(p.title)}</b><small>${esc(p.description)}</small></div></div></td><td class="hide-m"><span class="chip">${esc(p.category)}</span></td><td class="r mono">${fmtMoney(p.price)}</td><td class="r"><span class="stock"><button class="btn ghost icon sm" data-stock="${p.id}:-1" aria-label="Уменьшить остаток">−</button><span class="mono ${p.stock <= 5 ? 'neg' : ''}" style="display:inline-block;min-width:28px;text-align:center">${p.stock}</span><button class="btn ghost icon sm" data-stock="${p.id}:1" aria-label="Увеличить остаток">+</button></span></td><td class="r"><button class="btn ghost icon sm danger" data-del="${p.id}" aria-label="Удалить">${icon('trash', 14)}</button></td></tr>`).join('')}</tbody></table></div>`;
}
export function render() {
  const S = snap();
  return `<div class="view"><div class="page-head"><h2>Каталог</h2><span class="grow"></span><button class="btn primary" data-add>${icon('plus', 14)}${tab === 'services' ? 'Услуга' : 'Товар'}</button></div>
  <div class="toolbar"><div class="seg" role="group"><button data-tab="services" aria-pressed="${tab === 'services'}">Услуги · ${S.services.length}</button><button data-tab="products" aria-pressed="${tab === 'products'}">Товары · ${S.products.length}</button></div></div>
  ${(tab === 'services' ? S.services : S.products).length ? (tab === 'services' ? services() : products()) : empty('package', 'Каталог пуст', 'Добавьте первую позицию.')}</div>`;
}
function form(item) {
  const svc = tab === 'services';
  const cats = [...new Set(snap()[tab].map((x) => x.category))];
  openModal({
    title: item ? 'Редактировать' : svc ? 'Новая услуга' : 'Новый товар',
    body: `<div class="field"><label for="k-t">Название</label><input class="input" id="k-t" value="${esc(item?.title)}" autofocus></div>
    <div class="row"><div class="field"><label for="k-c">Категория</label><input class="input" id="k-c" list="k-cl" value="${esc(item?.category)}"><datalist id="k-cl">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div class="field"><label for="k-p">Цена, ₽</label><input class="input mono" id="k-p" type="number" min="0" step="50" value="${item?.price ?? ''}"></div>
    <div class="field"><label for="k-x">${svc ? 'Минут' : 'Остаток'}</label><input class="input mono" id="k-x" type="number" min="${svc ? 15 : 0}" step="${svc ? 15 : 1}" value="${(svc ? item?.durationMin : item?.stock) ?? ''}"></div></div>
    <div class="field"><label for="k-d">Описание</label><textarea class="textarea" id="k-d" style="min-height:56px">${esc(item?.description)}</textarea></div><div class="form-err" id="k-e"></div>`,
    footer: '<button class="btn" data-close>Отмена</button><button class="btn primary" id="k-ok">Сохранить</button>',
    onMount(el, api) {
      $('#k-ok', el).onclick = async () => {
        const title = $('#k-t', el).value.trim(), price = Number($('#k-p', el).value), x = Number($('#k-x', el).value);
        if (!title || !(price >= 0) || $('#k-p', el).value === '' || (svc && x < 15)) return ($('#k-e', el).textContent = 'Заполните название, цену' + (svc ? ' и длительность (от 15 мин)' : ''));
        const base = { ...(item || {}), title, category: $('#k-c', el).value.trim() || 'Прочее', price, description: $('#k-d', el).value.trim() };
        if (svc) base.durationMin = x; else { base.stock = x || 0; base.image = item?.image ?? null; }
        if (await act(() => store.upsert(tab, base))) { api.close(); toast({ title: 'Сохранено', kind: 'ok', ms: 2200 }); }
      };
    },
  });
}
export function mount(root) {
  root.addEventListener('click', async (e) => {
    const t = e.target;
    const tb = t.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; return root.__rerender(); }
    if (t.closest('[data-add]')) return form(null);
    const st = t.closest('[data-stock]'); if (st) { const [id, d] = st.dataset.stock.split(':'); const p = store.byId('products', id); return act(() => store.upsert('products', { ...p, stock: Math.max(0, p.stock + Number(d)) })); }
    const del = t.closest('[data-del]'); if (del) { const it = store.byId(tab, del.dataset.del); if (await confirmDialog({ title: 'Удалить позицию?', text: `«${it.title}» исчезнет из каталога. Прошлые записи и заказы сохранятся.`, confirm: 'Удалить', danger: true })) act(() => store.remove(tab, it.id)); return; }
    const tr = t.closest('tr[data-edit]'); if (tr) form(store.byId(tab, tr.dataset.edit));
  });
}
