import { store, snap, flash } from '../app.js';
import { esc, icon, empty, toast, tgText, confirmDialog } from '../ui.js';
import { act } from '../components.js';
import { fmtDateTime, segmentClients, segmentLabel, allTags, fmtCount, SHOP } from '../core.js';

export const title = 'Рассылки';
const st = { segment: 'all', tag: '', text: 'Привет, {name}! В эту субботу у нас осталось несколько свободных окон — записывайтесь заранее, чтобы выбрать удобное время.' };
const seg = () => (st.segment === 'tag' ? `tag:${st.tag || allTags(snap())[0] || ''}` : st.segment);
const recipients = () => segmentClients(snap(), seg(), new Date());
const sample = () => (recipients()[0]?.name || 'Иван Петров').split(' ')[0];
const prev = () => `<div class="tg-top"><span class="av" style="--sz:34px;--ac:#6ab2f2">К</span><div><b>${esc(SHOP.name)}</b><small>бот</small></div></div><div class="tg-body"><div class="tg-msg"><span class="nm">${esc(SHOP.name)}</span>${st.text.trim() ? tgText(st.text.replaceAll('{name}', sample())) : '<span style="color:#7f91a4">Текст сообщения…</span>'}<time>${new Date().toTimeString().slice(0, 5)}</time></div><div class="tg-btns"><span>Записаться</span></div></div>`;

export function render() {
  const S = snap();
  const r = recipients();
  return `<div class="view"><div class="page-head"><h2>Рассылки</h2><span class="sub">сообщения клиентам от имени бота</span></div>
  <div class="bc-grid"><div class="card"><div class="card-h">Новая рассылка</div><div class="card-b">
    <div class="row"><div class="field"><label for="bc-seg">Сегмент</label><select class="select" id="bc-seg"><option value="all" ${st.segment === 'all' ? 'selected' : ''}>Все клиенты</option><option value="lapsed" ${st.segment === 'lapsed' ? 'selected' : ''}>Давно не были (&gt;30 дней)</option><option value="bonus" ${st.segment === 'bonus' ? 'selected' : ''}>С бонусами</option><option value="tag" ${st.segment === 'tag' ? 'selected' : ''}>По тегу…</option></select></div>
    <div class="field" id="bc-tagw" ${st.segment === 'tag' ? '' : 'hidden'}><label for="bc-tag">Тег</label><select class="select" id="bc-tag">${allTags(S).map((t) => `<option ${st.tag === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div></div>
    <div class="field"><label for="bc-text">Текст</label><textarea class="textarea" id="bc-text" rows="5" maxlength="600">${esc(st.text)}</textarea></div>
    <div class="tags" style="margin-bottom:14px"><span class="muted" style="font-size:12px">Подстановка:</span><button class="chip" data-ins="{name}" style="border:0;cursor:pointer">{name}</button></div>
    <div style="display:flex;align-items:center;gap:12px"><button class="btn primary" id="bc-send">${icon('send', 14)}Отправить</button><span class="muted" id="bc-rcpt"></span></div></div></div>
    <div><div class="lbl-s" style="margin:0 2px 8px">Предпросмотр в Telegram</div><div class="tg" id="bc-prev">${prev()}</div></div></div>
  <div class="card"><div class="card-h">История рассылок</div><div class="list" style="margin-top:8px">${S.broadcasts.slice().sort((a, b) => b.sentAt.localeCompare(a.sentAt)).map((b) => `<div class="li" style="cursor:default" data-fid="${b.id}"><span class="feed-ic tg">${icon('send', 14)}</span><div class="grow"><b>${esc(segmentLabel(b.segment))}</b><small>${esc(b.text)}</small></div><span class="end" style="text-align:right">${fmtCount(b.recipients, ['получатель', 'получателя', 'получателей'])}<br>${esc(fmtDateTime(b.sentAt))}</span></div>`).join('') || empty('send', 'Рассылок ещё не было')}</div></div></div>`;
}
export function mount(root) {
  const upd = () => { const n = recipients().length; root.querySelector('#bc-rcpt').textContent = `Получателей: ${n}`; root.querySelector('#bc-send').disabled = !n || !st.text.trim(); root.querySelector('#bc-prev').innerHTML = prev(); root.querySelector('#bc-tagw').hidden = st.segment !== 'tag'; };
  upd();
  root.querySelector('#bc-seg').addEventListener('change', (e) => { st.segment = e.target.value; if (st.segment === 'tag' && !st.tag) st.tag = allTags(snap())[0]; upd(); });
  root.querySelector('#bc-tag').addEventListener('change', (e) => { st.tag = e.target.value; upd(); });
  root.querySelector('#bc-text').addEventListener('input', (e) => { st.text = e.target.value; upd(); });
  root.addEventListener('click', async (e) => {
    const ins = e.target.closest('[data-ins]'); if (ins) { const ta = root.querySelector('#bc-text'); ta.setRangeText(ins.dataset.ins, ta.selectionStart, ta.selectionEnd, 'end'); st.text = ta.value; ta.focus(); return upd(); }
    if (e.target.closest('#bc-send')) {
      const n = recipients().length;
      if (!(await confirmDialog({ title: 'Отправить рассылку?', text: `${fmtCount(n, ['клиент получит', 'клиента получат', 'клиентов получат'])} сообщение. В демо оно появится в логе бота.`, confirm: 'Отправить' }))) return;
      const bc = await act(() => store.sendBroadcast({ segment: seg(), text: st.text.trim() }));
      if (bc) { flash(bc.id); toast({ title: 'Рассылка отправлена', text: `Получателей: ${bc.recipients}`, kind: 'ok' }); }
    }
  });
}
