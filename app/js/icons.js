const s = (d, w = 20, extra = '') => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;

export const I = {
  scissors: (w) => s('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12"/>', w),
  bag: (w) => s('<path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4zM3 6h18"/><path d="M16 10a4 4 0 01-8 0"/>', w),
  cal: (w) => s('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/>', w),
  user: (w) => s('<path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/>', w),
  check: (w = 14) => s('<path d="M20 6L9 17l-5-5"/>', w, 'stroke-width="3"'),
  plus: (w = 18) => s('<path d="M12 5v14M5 12h14"/>', w),
  minus: (w = 18) => s('<path d="M5 12h14"/>', w),
  star: (w = 14) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/></svg>`,
  clock: (w = 14) => s('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', w),
  shuffle: (w = 24) => s('<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>', w),
  pin: (w = 14) => s('<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>', w),
  info: (w = 14) => s('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>', w),
  gift: (w = 40) => s('<path d="M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 010-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 000-5C13 2 12 7 12 7z"/>', w),
  bell: (w = 20) => s('<path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0"/>', w),
};

/* Заглушки товаров: SVG по категории (картинки появятся позже) */
const A = (body) => `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ART = {
  'Волосы': A('<rect x="14" y="26" width="36" height="28" rx="6" fill="currentColor" fill-opacity=".12"/><rect x="18" y="16" width="28" height="10" rx="3"/><path d="M22 36h20M22 44h12"/>'),
  'Борода': A('<path d="M28 8h8v8h-8z"/><path d="M26 16h12l4 8v26a6 6 0 01-6 6H28a6 6 0 01-6-6V24z" fill="currentColor" fill-opacity=".12"/><path d="M26 34h12"/><circle cx="32" cy="43" r="3"/>'),
  'Бритьё': A('<path d="M27 6h10v10H27z"/><path d="M24 16h16v8l2 4v24a4 4 0 01-4 4H26a4 4 0 01-4-4V28l2-4z" fill="currentColor" fill-opacity=".12"/><path d="M28 38c3-3 5 3 8 0"/>'),
  'Аксессуары': A('<rect x="8" y="22" width="48" height="16" rx="5" fill="currentColor" fill-opacity=".12"/><path d="M16 38v10M23 38v10M30 38v10M37 38v10M44 38v10M51 38v10"/>'),
  'Наборы': A('<rect x="10" y="26" width="44" height="28" rx="4" fill="currentColor" fill-opacity=".12"/><path d="M8 18h48v8H8zM32 18v36"/><path d="M32 18c-4-8-14-8-14-2s10 2 14 2zM32 18c4-8 14-8 14-2s-10 2-14 2z"/>'),
};
export const productArt = (cat) => ART[cat] || ART['Наборы'];
