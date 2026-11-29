// Themes – one click restyles the app and every desktop widget that follows the global theme
import { app, api, onState, h, esc, toast, preview } from '../core.js';
import { THEMES } from '../../../shared/themes.js';

export function render(root) {
  root.innerHTML = `
    <div class="view-head">
      <div><h1><span class="h-grad">Themes</span></h1><p>Pick a look for the whole verse. Widgets that follow the app theme update instantly on your desktop; widgets with their own style in the studio keep it.</p></div>
    </div>
    <div class="theme-grid"></div>`;
  const grid = root.querySelector('.theme-grid');
  const previews = [];

  function draw() {
    previews.splice(0).forEach(p => p.destroy());
    grid.innerHTML = '';
    const following = app.state.widgets.filter(w => !w.style || !w.style.theme || w.style.theme === 'inherit').length;
    THEMES.forEach((t, i) => {
      const active = app.state.activeTheme === t.id;
      const el = h(`<button class="theme-card ${active ? 'active' : ''}" style="--tc-accent:${t.accent};animation-delay:${i * 45}ms">
        <span class="theme-check"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
        <div class="theme-scene" style="background:radial-gradient(90% 120% at 15% 0%, ${t.accent2}55, transparent 60%), radial-gradient(80% 100% at 100% 100%, ${t.accent}33, transparent 60%), ${t.bg}">
          <div class="tw" style="width:150px;height:96px"></div><div class="tw" style="width:96px;height:96px"></div>
        </div>
        <div class="theme-meta"><div><b>${esc(t.name)}</b><small>${active ? `Active · ${following} widget${following === 1 ? '' : 's'} following` : esc(t.tagline)}</small></div>
          <div class="theme-dots"><i style="background:${t.accent}"></i><i style="background:${t.accent2}"></i><i style="background:${t.accent3}"></i></div></div>
      </button>`);
      el.onclick = async () => {
        if (app.state.activeTheme === t.id) return;
        await api().setTheme(t.id);
        toast(`${t.name} theme applied`);
      };
      grid.appendChild(el);
      requestAnimationFrame(() => {
        const [a, b] = el.querySelectorAll('.tw');
        previews.push(preview(a, { type: 'clock', w: 300, h: 190, props: { showSeconds: true } }, { maxW: 150, maxH: 96, themeId: t.id }));
        previews.push(preview(b, { type: 'battery', w: 200, h: 200 }, { maxW: 96, maxH: 96, themeId: t.id }));
        [a, b].forEach(x => x.querySelector('.pv').style.cssText += ';position:absolute;left:50%;top:50%');
      });
    });
  }
  draw();
  let sig = app.state.activeTheme;
  const unsub = onState((s) => { if (s.activeTheme !== sig) { sig = s.activeTheme; draw(); } });
  return () => { unsub(); previews.forEach(p => p.destroy()); };
}
