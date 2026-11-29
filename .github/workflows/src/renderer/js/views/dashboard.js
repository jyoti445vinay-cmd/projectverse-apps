// Dashboard – live overview of the system and every widget on the desktop
import { app, api, onState, h, $, esc, SVG, toast } from '../core.js';
import { getType, iconSvg, sparkPath, fmtBytes, fmtRate, fmtUptime } from '../../../shared/widget-types.js';

const greet = () => { const hr = new Date().getHours(); return hr < 5 ? 'Late night creating' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : hr < 21 ? 'Good evening' : 'Good night'; };

export function render(root) {
  root.innerHTML = `
    <div class="dash-grid">
      <div class="panel hero glass-glow">
        <svg class="hero-orbit" viewBox="0 0 340 340" aria-hidden="true">
          <circle cx="170" cy="170" r="160"/><circle cx="170" cy="170" r="115"/><circle cx="170" cy="170" r="70"/>
          <g><circle class="sat" cx="170" cy="10" r="5"/></g><g class="r2"><circle class="sat" cx="285" cy="170" r="3.5" style="fill:var(--accent3)"/></g>
        </svg>
        <div>
          <div class="eyebrow">Projectverse · Desktop Widget Studio</div>
          <h2><span class="greet"></span>, <span class="h-grad uname">creator</span></h2>
          <p class="hero-sub"></p>
        </div>
        <div class="row" style="margin-top:22px">
          <button class="btn primary" data-go="library">${SVG.plus} Add a widget</button>
          <button class="btn" data-go="studio">${SVG.wand} Open Studio</button>
          <span class="spacer"></span><span class="hero-time"></span>
        </div>
      </div>
      <div class="quick">
        <button class="qa" data-go="library"><span class="qa-ic">${SVG.library}</span><span><b>Widget Library</b><small>17 ready-made widgets</small></span></button>
        <button class="qa" data-go="studio"><span class="qa-ic">${SVG.wand}</span><span><b>Create custom</b><small>Design or code your own</small></span></button>
        <button class="qa" data-go="themes"><span class="qa-ic">${SVG.palette}</span><span><b>Themes</b><small class="theme-name"></small></span></button>
        <button class="qa" data-act="lock"><span class="qa-ic lock-ic">${SVG.lock}</span><span><b class="lock-lbl">Lock all</b><small>Freeze widget positions</small></span></button>
      </div>

      ${['cpu', 'ram', 'net', 'disk'].map(k => `
        <div class="panel stat" data-stat="${k}">
          <div class="stat-top"><span>${{ cpu: 'Processor', ram: 'Memory', net: 'Network', disk: 'Storage' }[k]}</span>${iconSvg({ cpu: 'pulse', ram: 'graph', net: 'network', disk: 'disk' }[k])}</div>
          <div class="stat-val">–</div><div class="stat-sub">&nbsp;</div>
          <svg class="spark" viewBox="0 0 300 54" preserveAspectRatio="none">
            <defs><linearGradient id="sg-${k}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".35"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
            <path class="a" fill="url(#sg-${k})"/><path class="l" fill="none" stroke="var(--accent)" stroke-width="1.8"/>
          </svg>
        </div>`).join('')}

      <div class="panel desk-map-panel">
        <div class="panel-title"><span>Desktop map</span><small style="text-transform:none;letter-spacing:0;color:var(--faint);font-weight:500">Click a widget to edit it</small></div>
        <div class="desk-map"><div class="taskbar"><i></i><i></i><i></i><i></i><i></i></div></div>
      </div>
      <div class="panel active-panel">
        <div class="panel-title"><span>On your desktop</span><button class="btn sm ghost" data-go="mywidgets">Manage</button></div>
        <div class="active-list"></div>
      </div>
    </div>`;

  root.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => app.navigate(b.dataset.go)));
  $('[data-act=lock]', root).addEventListener('click', async () => {
    const allLocked = app.state.widgets.length && app.state.widgets.every(w => w.locked);
    await api().bulkUpdate({ locked: !allLocked });
    toast(allLocked ? 'Widgets unlocked – drag them anywhere' : 'All widget positions locked');
  });

  // ---- live clock & greeting
  const tick = () => {
    $('.greet', root).textContent = greet();
    $('.hero-time', root).textContent = new Date().toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };
  tick();
  const clock = setInterval(tick, 1000);

  // ---- stats tiles
  const setStat = (k, val, sub, hist, max = 100) => {
    const el = root.querySelector(`[data-stat="${k}"]`);
    el.querySelector('.stat-val').innerHTML = val;
    el.querySelector('.stat-sub').textContent = sub;
    el.querySelector('.a').setAttribute('d', sparkPath(hist, 300, 54, max));
    el.querySelector('.l').setAttribute('d', sparkPath(hist, 300, 54, max, false));
  };
  const diskHist = [];
  const unsubStats = app.stats.subscribe((s) => {
    const H = app.stats.history;
    if (s.user) $('.uname', root).textContent = s.user.charAt(0).toUpperCase() + s.user.slice(1);
    setStat('cpu', `${Math.round(s.cpu.load)}<small>%</small>`, `${s.cpu.cores.length} threads · up ${fmtUptime(s.uptime)}`, H.cpu.slice(-50));
    setStat('ram', `${Math.round(s.mem.pct)}<small>%</small>`, `${fmtBytes(s.mem.used)} of ${fmtBytes(s.mem.total)}`, H.ram.slice(-50));
    const rx = H.rx.slice(-50), tx = H.tx.slice(-50);
    setStat('net', `${fmtBytes(s.net.rx).split(' ')[0]}<small>${fmtBytes(s.net.rx).split(' ')[1]}/s</small>`, `▲ ${fmtRate(s.net.tx)}${s.net.iface ? ' · ' + s.net.iface : ''}`, rx, Math.max(1024, ...rx, ...tx) * 1.1);
    const d = s.disk && s.disk[0];
    if (d) { diskHist.push(d.pct); if (diskHist.length > 50) diskHist.shift(); }
    setStat('disk', d ? `${Math.round(d.pct)}<small>%</small>` : '–', d ? `${d.mount} · ${fmtBytes(d.size - d.used)} free` : 'Scanning drives…', diskHist.length > 1 ? diskHist : [0, 0]);
  });

  // ---- widgets map & list
  const drawWidgets = (s) => {
    const n = s.widgets.length, live = s.widgets.filter(w => w.visible).length;
    $('.hero-sub', root).textContent = n
      ? `${live} of ${n} widget${n === 1 ? '' : 's'} floating on your desktop${s.hiddenAll ? ' (currently hidden)' : ''}. Drag them anywhere, right-click for options.`
      : 'Your desktop is a blank canvas. Add your first widget from the library or build one in the studio.';
    $('.theme-name', root).textContent = `Active: ${s.activeTheme.charAt(0).toUpperCase() + s.activeTheme.slice(1)}`;
    const allLocked = n && s.widgets.every(w => w.locked);
    $('.lock-lbl', root).textContent = allLocked ? 'Unlock all' : 'Lock all';
    $('.lock-ic', root).innerHTML = allLocked ? SVG.unlock : SVG.lock;

    const map = $('.desk-map', root);
    map.querySelectorAll('.dm-w').forEach(e => e.remove());
    const sw = window.screen.width || 1920, sh = window.screen.height || 1080;
    s.widgets.forEach(w => {
      const t = getType(w.type);
      const el = h(`<button class="dm-w ${w.visible ? '' : 'hidden'}" title="${esc(w.name)}">${iconSvg(t ? t.icon : 'grid')}</button>`);
      const ww = Math.max(2.5, (w.w / sw) * 100), hh = Math.max(4, (w.h / sh) * 100);
      Object.assign(el.style, {
        left: `${Math.max(0, Math.min(100 - ww, (w.x / sw) * 100))}%`, top: `${Math.max(0, Math.min(94 - hh, (w.y / sh) * 100))}%`,
        width: `${ww}%`, height: `${hh}%`
      });
      el.onclick = () => app.navigate('studio', { instanceId: w.id });
      map.appendChild(el);
    });

    const list = $('.active-list', root);
    list.innerHTML = n ? '' : `<div class="empty">${iconSvg('grid')}<h3>No widgets yet</h3><p>Head to the library to drop one on your desktop.</p></div>`;
    s.widgets.slice().sort((a, b) => (b.visible - a.visible)).forEach(w => {
      const t = getType(w.type);
      const el = h(`<div class="al-item"><span class="al-ic">${iconSvg(t ? t.icon : 'grid')}</span>
        <div class="al-meta"><b>${esc(w.name)}</b><small>${t ? t.name : w.type} · ${{ bottom: 'On desktop', normal: 'Normal', top: 'Always on top' }[w.layer] || 'On desktop'}</small></div>
        ${w.visible ? '<span class="tag live">Live</span>' : '<span class="tag">Hidden</span>'}
        <label class="switch" title="Show on desktop"><input type="checkbox" ${w.visible ? 'checked' : ''}><span></span></label></div>`);
      el.querySelector('input').onchange = (e) => api().updateWidget(w.id, { visible: e.target.checked });
      list.appendChild(el);
    });
  };
  drawWidgets(app.state);
  const unsubState = onState(drawWidgets);

  return () => { clearInterval(clock); unsubStats(); unsubState(); };
}
