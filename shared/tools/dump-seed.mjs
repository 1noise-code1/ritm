// Пишет shared/seed.json из того же генератора, что использует демо-режим.
// Запуск: node shared/tools/dump-seed.mjs
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { exportSeed } from '../ritm-core.js';

const seed = await exportSeed();
const out = fileURLToPath(new URL('../seed.json', import.meta.url));
await writeFile(out, JSON.stringify(seed, null, 2) + '\n', 'utf8');
console.log(`seed.json: ${seed.bookings.length} записей, ${seed.clients.length} клиентов, ${seed.orders.length} заказов, ${seed.botMessages.length} сообщений бота (день ${seed.meta.day})`);
