// WidgetVerse – studio app bootstrap & router
import { app, setState, onState, api, $, $$, SVG, toast } from './core.js';
import { getTheme } from '../../shared/themes.js';

if (!window.wv) await import('./mock-api.js'); // browser preview mode

const views = {
  dashboard: { title: 'Dashboard', load: () => import('./views/dashboard.js') },
  library: { title: 'Widget Library', load: () => import('./views/library.js') },
  studio: { title: 'Widget Studio', load: () => import('./views/studio.js') },
  mywidgets: { title: 'My Widgets', load: () => import('./views/mywidgets.js') },
  themes: { title: 'Themes', load: () => import('./views/themes.js') },
  settings: { title: 'Settings', load: () => import('./views/settings.js') }
};

const content = $('#content');
let current = { name: null, cleanup: null };
let navToken = 0;

function moveGlider(btn) {
  const g = $('#nav-glider');
  if (!btn || !g) return;
  g.style.height = `${btn.offsetHeight}px`;
  g.style.transform = `translateY(${btn.offsetTop}px)`;
}

async function navigate(name, payload) {
  if (!views[name]) name = 'dashboard';
  const token = ++navToken;
  const mod = await views[name].load();
  if (token !== navToken) return;
  if (current.cleanup) { try { current.cleanup(); } catch (e) { console.error(e); } }
  content.innerHTML = '';
  content.scrollTop = 0;
  const root = document.createElement('section');
  root.className = `view view-${name}`;
  content.appendChild(root);
  current = { name, cleanup: mod.render(root, payload || {}) || null };
  $$('#nav button').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  moveGlider($(`#nav button[data-view="${name}"]`));
  $('#crumb-view').textContent = views[name].title;
}
app.navigate = navigate;

// Apply the active theme's colours to the app chrome too
function applyAppTheme(themeId) {
  const t = getTheme(themeId);
  const r = document.documentElement.style;
  r.setProperty('--accent', t.accent);
  r.setProperty('--accent2', t.accent2);
  r.setProperty('--accent3', t.accent3);
}

function renderChrome(s) {
  const visible = s.widgets.filter(w => w.visible).length;
  const live = s.hiddenAll ? 0 : visible;
  $('#nav-count').textContent = s.widgets.length;
  const pill = $('#live-pill');
  pill.querySelector('span').textContent = s.hiddenAll ? 'widgets hidden' : `${live} live on desktop`;
  pill.classList.toggle('off', s.hiddenAll || !live);
  $('#tb-toggle').innerHTML = s.hiddenAll ? `${SVG.eye}<span>Show widgets</span>` : `${SVG.eyeOff}<span>Hide widgets</span>`;
  $('#side-version').textContent = `v${s.appVersion || '1.0.0'} · ${s.platform === 'win32' ? 'Windows' : s.platform}`;
  document.body.classList.toggle('no-anim', s.settings && s.settings.animations === false);
  applyAppTheme(s.activeTheme);
}

function renderMeters(st) {
  $('#mm-cpu').style.width = `${st.cpu.load}%`;
  $('#mm-ram').style.width = `${st.mem.pct}%`;
  $('#mm-cpu-v').textContent = `${Math.round(st.cpu.load)}%`;
  $('#mm-ram-v').textContent = `${Math.round(st.mem.pct)}%`;
}

async function boot() {
  const { state, stats } = await api().getState();
  setState(state);
  if (stats) app.stats.push(stats);
  renderChrome(state);
  onState(renderChrome);
  api().onState((s) => setState(s));
  api().onStats((s) => app.stats.push(s));
  app.stats.subscribe(renderMeters);
  api().onNavigate(({ view, payload }) => navigate(view, payload));

  $$('#nav button').forEach(b => b.addEventListener('click', () => navigate(b.dataset.view)));
  $('#tb-toggle').addEventListener('click', async () => {
    const hidden = await api().toggleAllWidgets();
    toast(hidden ? 'All desktop widgets hidden' : 'Widgets are back on your desktop');
  });
  window.addEventListener('resize', () => moveGlider($('#nav button.active')));

  // Keyboard shortcuts: Ctrl+1..6 switch views
  const order = Object.keys(views);
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && !e.altKey && /^[1-6]$/.test(e.key)) { e.preventDefault(); navigate(order[Number(e.key) - 1]); }
  });

  await document.fonts.ready.catch(() => {});
  navigate('dashboard');
}
boot();
