// WidgetVerse – shared app state, helpers and UI primitives
import { createStatsBus, mountWidget } from '../../shared/widget-host.js';
import { getType, esc } from '../../shared/widget-types.js';

export { esc };
export const api = () => window.wv;

export const app = {
  state: null,
  stats: createStatsBus(),
  listeners: new Set(),
  navigate: null // set by app.js
};

export function onState(fn) { app.listeners.add(fn); return () => app.listeners.delete(fn); }
export function setState(s) { app.state = s; app.listeners.forEach(fn => { try { fn(s); } catch (e) { console.error(e); } }); }

// ---- DOM helpers ----
export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

export const SVG = {
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20l4.5-1L19 8.5a2.1 2.1 0 0 0-3-3L5.5 16z"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 6.1A9 9 0 0 1 12 5c6 0 9.5 7 9.5 7a16 16 0 0 1-3 3.8M6.6 6.6A16 16 0 0 0 2.5 12S6 19 12 19a9 9 0 0 0 4.4-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  rocket: '<svg viewBox="0 0 24 24"><path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M9 15l-3-3c1-4 4.5-8.5 13-9-.5 8.5-5 12-9 13z"/><circle cx="14.5" cy="9.5" r="1.8"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  unlock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/></svg>',
  library: '<svg viewBox="0 0 24 24"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H9v16H5.5A1.5 1.5 0 0 1 4 18.5zM9 4h4v16H9zM14.5 5l3.6-1 3 15.3-3.6 1z"/></svg>',
  palette: '<svg viewBox="0 0 24 24"><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6s.8-1.7 1.8-1.7h2.1a3.8 3.8 0 0 0 3.8-3.8C20.5 6.6 16.7 3.5 12 3.5z"/></svg>',
  wand: '<svg viewBox="0 0 24 24"><path d="M4 20L15 9M14 4v3M18.5 5.5l-2 2M20 10h-3M12 6.5l2 2"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  upload: '<svg viewBox="0 0 24 24"><path d="M12 15V4M7 9l5-5 5 5M5 20h14"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3.5 7.5a2 2 0 0 1 2-2H10l2 2h6.5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/></svg>',
  reset: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5M4 4v4.5h4.5"/></svg>',
  pointer: '<svg viewBox="0 0 24 24"><path d="M6 3l12 9-5.5 1L10 19z"/></svg>'
};

// ---- toasts & dialogs ----
export function toast(msg, kind = 'ok') {
  const root = document.getElementById('toasts');
  const t = h(`<div class="toast ${kind === 'err' ? 'err' : ''}">${esc(msg)}</div>`);
  root.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 2800);
}

export function confirmDialog({ title, message, confirm = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    const root = document.getElementById('modal-root');
    const m = h(`<div class="modal" role="dialog" aria-modal="true"><h3>${esc(title)}</h3><p>${esc(message)}</p>
      <div class="row"><button class="btn ghost" data-a="no">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-a="yes">${esc(confirm)}</button></div></div>`);
    root.innerHTML = ''; root.appendChild(m);
    const done = (v) => { root.innerHTML = ''; document.removeEventListener('keydown', key); resolve(v); };
    const key = (e) => { if (e.key === 'Escape') done(false); if (e.key === 'Enter') done(true); };
    document.addEventListener('keydown', key);
    m.querySelector('[data-a=yes]').onclick = () => done(true);
    m.querySelector('[data-a=no]').onclick = () => done(false);
    root.onclick = (e) => { if (e.target === root) done(false); };
    m.querySelector('[data-a=yes]').focus();
  });
}

// ---- widget previews ----
export const previewApi = {
  saveProps() {},
  getWeather: (q) => api().getWeather(q),
  launch() { toast('Shortcuts open from the desktop widget'); },
  requestFocus() {},
  toast
};

// Render a widget scaled to fit inside `container` (absolute centered). Returns { destroy, scale }
export function preview(container, inst, { maxW, maxH, interactive = false, apiOverride, themeId } = {}) {
  const type = getType(inst.type);
  const w = inst.w || (type ? type.size.w : 260);
  const hgt = inst.h || (type ? type.size.h : 160);
  const box = container.getBoundingClientRect();
  const mw = maxW ?? box.width - 24, mh = maxH ?? box.height - 24;
  const scale = Math.min(1, mw / w, mh / hgt);
  const pv = document.createElement('div');
  pv.className = 'pv';
  pv.style.width = `${w}px`; pv.style.height = `${hgt}px`;
  pv.style.transform = `translate(-50%, -50%) scale(${scale})`;
  container.appendChild(pv);
  const m = mountWidget(pv, inst, { themeId: themeId || app.state.activeTheme, stats: app.stats, api: apiOverride || previewApi, preview: true, interactive });
  return { destroy: () => { m.destroy(); pv.remove(); }, scale, el: pv };
}

// Default instance spec for a type (used by library & studio)
export function specFor(typeId, overrides = {}) {
  const t = getType(typeId);
  return { type: typeId, name: t ? t.name : 'Widget', props: {}, style: {}, w: t ? t.size.w : 260, h: t ? t.size.h : 160, ...overrides };
}

export function relTime(ts) {
  if (!ts) return '';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
