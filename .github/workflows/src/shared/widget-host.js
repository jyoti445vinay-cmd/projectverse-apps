// WidgetVerse – shared widget host: mounts any widget type into a container with theme + live stats.
import { getType, esc } from './widget-types.js';
import { resolveStyle, styleVars, applyVars } from './themes.js';

// A tiny pub/sub for system stats with rolling history used by graphs
export function createStatsBus(max = 120) {
  const subs = new Set();
  const bus = {
    last: null,
    history: { cpu: [], ram: [], rx: [], tx: [] },
    subscribe(fn) { subs.add(fn); if (bus.last) { try { fn(bus.last); } catch (e) { console.error(e); } } return () => subs.delete(fn); },
    push(s) {
      if (!s) return;
      bus.last = s;
      const h = bus.history;
      h.cpu.push(s.cpu.load); h.ram.push(s.mem.pct); h.rx.push(s.net.rx); h.tx.push(s.net.tx);
      for (const k in h) if (h[k].length > max) h[k].splice(0, h[k].length - max);
      subs.forEach(fn => { try { fn(s); } catch (e) { console.error(e); } });
    }
  };
  return bus;
}

// Mount a widget instance. Returns { el, destroy }.
export function mountWidget(container, inst, { themeId, stats, api, preview = false, interactive = true }) {
  const type = getType(inst.type);
  const style = resolveStyle(inst.style || {}, themeId);
  const vars = styleVars(style);
  const el = document.createElement('div');
  el.className = `wv-w wv-type-${inst.type}${style.glow ? ' glow' : ''}${preview ? ' preview' : ''}${interactive ? '' : ' inert'}`;
  applyVars(el, vars);
  const body = document.createElement('div');
  body.className = 'wv-body';
  el.appendChild(body);
  container.innerHTML = '';
  container.appendChild(el);

  let cleanup = () => {};
  if (!type) {
    body.innerHTML = `<div class="w-muted">Unknown widget type “${esc(inst.type)}”</div>`;
  } else {
    try {
      const props = { ...type.defaults, ...(inst.props || {}) };
      const r = type.mount(body, { props, inst, style, stats, api, preview, vars });
      if (typeof r === 'function') cleanup = r;
    } catch (e) {
      console.error(e);
      body.innerHTML = `<div class="w-error">Widget error<br><small>${esc(e.message)}</small></div>`;
    }
  }
  return { el, destroy: () => { try { cleanup(); } catch { /* ignore */ } container.innerHTML = ''; } };
}
