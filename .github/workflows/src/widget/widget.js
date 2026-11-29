// WidgetVerse – desktop widget window runtime
import { mountWidget, createStatsBus } from '../shared/widget-host.js';

const stage = document.getElementById('stage');
const bus = createStatsBus();
let mounted = null;
let lastKey = '';

const api = {
  saveProps: (patch) => window.wv.widget.saveProps(patch),
  getWeather: (q) => window.wv.getWeather(q),
  launch: (i) => window.wv.launch(i),
  requestFocus: () => window.wv.widget.requestFocus(),
  toast: () => {}
};

function render({ instance, themeId }) {
  document.body.classList.toggle('drag', !instance.locked);
  document.body.classList.toggle('locked', !!instance.locked);
  document.title = `WidgetVerse – ${instance.name}`;
  // Only remount when something visual changed (position moves don't need a re-render)
  const key = JSON.stringify([instance.type, instance.props, instance.style, themeId]);
  if (key === lastKey && mounted) return;
  lastKey = key;
  if (mounted) mounted.destroy();
  mounted = mountWidget(stage, instance, { themeId, stats: bus, api });
}

async function boot() {
  const cfg = await window.wv.widget.get();
  if (!cfg) { stage.innerHTML = '<div style="color:#fff;font:12px sans-serif;padding:8px">Widget not found</div>'; return; }
  if (cfg.stats) bus.push(cfg.stats);
  render(cfg);
  window.wv.widget.onConfig(render);
  window.wv.onStats((s) => bus.push(s));
  // Custom context menu (when locked the drag region is off, so the DOM receives right-clicks)
  window.addEventListener('contextmenu', (e) => { e.preventDefault(); window.wv.widget.contextMenu(); });
}
boot();
