// node shared/tests.mjs
import assert from 'node:assert/strict';
import { generateSeed, loadBotTexts, DemoAdapter, createStore, computeSlots, checkPlacement, parseLocal, tsOf, isoWeekday, hmToMin, minutesOfDay, computeStats, segmentClients } from './ritm-core.js';

let passed = 0;
const t = async (name, fn) => { try { await fn(); passed++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL  ' + name + '\n' + (e.stack || e)); process.exitCode = 1; } };
const NOW = new Date(2026, 11, 20, 14, 7);
const texts = await loadBotTexts();
const seed = generateSeed({ today: NOW, texts });

await t('seed: counts per spec', () => {
  assert.equal(seed.masters.length, 4); assert.equal(seed.services.length, 10); assert.equal(seed.products.length, 12);
  assert.equal(seed.clients.length, 120); assert.equal(seed.orders.length, 60);
  assert.ok(seed.bookings.length >= 700 && seed.bookings.length <= 1300, 'bookings ' + seed.bookings.length);
});
await t('seed: deterministic', () => assert.equal(JSON.stringify(generateSeed({ today: NOW, texts })), JSON.stringify(seed)));
await t('seed: no overlaps, inside hours and work days', () => {
  for (const m of seed.masters) {
    const list = seed.bookings.filter((b) => b.masterId === m.id && b.status !== 'cancelled').sort((a, b) => a.start.localeCompare(b.start));
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      assert.ok(m.workDays.includes(isoWeekday(parseLocal(b.start))), `${b.id} day off`);
      assert.ok(minutesOfDay(b.start) >= hmToMin(m.hours.start) && minutesOfDay(b.end) <= hmToMin(m.hours.end), `${b.id} outside hours`);
      if (i) assert.ok(tsOf(list[i - 1].end) <= tsOf(b.start), `${list[i - 1].id} overlaps ${b.id}`);
    }
  }
});
await t('seed: dates relative to today (30d back, 7d forward)', () => {
  const min = seed.bookings[0].start.slice(0, 10), max = seed.bookings.at(-1).start.slice(0, 10);
  assert.ok(max <= '2026-12-27' && max >= '2026-12-25', max);
  assert.ok(min < '2026-11-20', min);
  assert.ok(seed.bookings.some((b) => b.start.startsWith('2026-12-20')));
});
await t('seed: realistic load (past ~65-75%, today ~60%, future declining)', () => {
  const past = computeStats(seed, { from: '2026-11-20', to: '2026-12-19' }, NOW).loadAvg;
  const today = computeStats(seed, { from: '2026-12-20', to: '2026-12-20' }, NOW).loadAvg;
  const d1 = computeStats(seed, { from: '2026-12-21', to: '2026-12-21' }, NOW).loadAvg;
  const d7 = computeStats(seed, { from: '2026-12-27', to: '2026-12-27' }, NOW).loadAvg;
  console.log('      load past/today/+1/+7:', past, today, d1, d7);
  assert.ok(past >= 55 && past <= 80, 'past ' + past);
  assert.ok(today >= 45 && today <= 70, 'today ' + today);
  assert.ok(d1 > d7 && d7 >= 8 && d7 <= 25, 'future');
});
await t('seed: lapsed segment and bot log are non-empty', () => {
  assert.ok(segmentClients(seed, 'lapsed', NOW).length >= 15);
  assert.ok(seed.botMessages.length > 10);
});
await t('slots: never overlap bookings or hours, 15-min step, no past', () => {
  let total = 0;
  for (let d = 0; d < 8; d++) {
    const date = `2026-12-${String(20 + d).padStart(2, '0')}`;
    for (const serviceIds of [['s2'], ['s1'], ['s5', 's8']]) {
      for (const masterId of ['m1', 'm2', 'm3', 'm4', 'any']) {
        for (const s of computeSlots(seed, { masterId, date, serviceIds }, NOW)) {
          total++;
          assert.ok(parseLocal(s.start) >= NOW, 'past slot ' + s.start);
          assert.equal(minutesOfDay(s.start) % 15, 0);
          for (const mid of s.masterIds) assert.equal(checkPlacement(seed, { masterId: mid, start: s.start, end: s.end }), null, `${mid} ${s.start}`);
        }
      }
    }
  }
  assert.ok(total > 100, 'slots found: ' + total);
});

const mkStore = async () => {
  const adapter = new DemoAdapter({ now: () => NOW, texts, channel: 'ritm-test-' + Math.random() });
  const store = createStore(adapter, { source: 'test' });
  await store.ready;
  return { store, adapter };
};
await t('store: events fire on create/update, bot log grows', async () => {
  const { store, adapter } = await mkStore();
  const seen = [];
  store.subscribe((e) => seen.push(e));
  const slot = store.slots({ masterId: 'any', date: '2026-12-22', serviceIds: ['s1'] })[0];
  assert.ok(slot);
  const botBefore = store.get('botMessages').length;
  const b = store.createBooking({ clientId: 'c1', masterId: slot.masterId, serviceIds: ['s1'], start: slot.start, source: 'telegram' });
  assert.equal(b.status, 'new');
  assert.ok(seen.some((e) => e.type === 'booking.created' && e.payload.id === b.id && e.source === 'test'));
  assert.ok(store.get('botMessages').length >= botBefore + 2, 'client+owner messages');
  assert.ok(!store.slots({ masterId: slot.masterId, date: '2026-12-22', serviceIds: ['s1'] }).some((s) => s.time === slot.time), 'slot still offered');
  assert.throws(() => store.createBooking({ clientId: 'c2', masterId: slot.masterId, serviceIds: ['s1'], start: slot.start }), /занято/);
  store.updateBooking(b.id, { status: 'confirmed' });
  assert.ok(seen.some((e) => e.type === 'booking.updated' && e.payload.status === 'confirmed' && e.prev.status === 'new'));
  store.updateBooking(b.id, { status: 'done' });
  assert.ok(seen.some((e) => e.type === 'client.updated' && e.payload.id === 'c1'), 'bonus accrued');
  const o = store.createOrder({ clientId: 'c3', items: [{ productId: 'p1', qty: 2 }] });
  store.updateOrder(o.id, { status: 'ready' });
  assert.ok(seen.some((e) => e.type === 'order.created') && seen.some((e) => e.type === 'order.updated'));
  const bc = store.sendBroadcast({ segment: 'bonus', text: '{name}, привет' });
  assert.ok(seen.some((e) => e.type === 'broadcast.sent') && bc.recipients > 0);
  assert.ok(store.stats({}).byDay.length === 30);
  store.reset();
  assert.ok(seen.some((e) => e.type === 'demo.reset'));
  adapter.close();
});
await t('store: moving a booking checks conflicts and rolls back', async () => {
  const { store, adapter } = await mkStore();
  const [a, b] = store.get('bookings').filter((x) => x.masterId === 'm1' && x.status !== 'cancelled' && x.start.startsWith('2026-12-21'));
  assert.ok(a && b);
  const before = JSON.stringify(store.get('bookings'));
  assert.throws(() => store.updateBooking(b.id, { start: a.start }), (e) => e.code === 'conflict');
  assert.equal(JSON.stringify(store.get('bookings')), before);
  adapter.close();
});
console.log(`\n${passed} test groups passed`);
if (process.exitCode) process.exit(1);
