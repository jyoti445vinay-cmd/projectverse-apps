// WidgetVerse – widget type registry.
// Every type renders identically inside the studio (live preview) and in a floating desktop window.
// mount(root, ctx) receives a container and returns a cleanup function.
//   ctx = { props, inst, style, stats, api, preview }
//   stats.subscribe(fn) -> unsubscribe ; stats.history = { cpu, ram, rx, tx }
//   api = { saveProps(patch), getWeather(q), launch(i), requestFocus(), toast(msg) }

// ------------------------------------------------------------------ helpers
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function fmtBytes(b, digits = 1) {
  if (!b || b < 0) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(u.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
  return `${(b / Math.pow(1024, i)).toFixed(i ? digits : 0)} ${u[i]}`;
}
export const fmtRate = (b) => `${fmtBytes(b)}/s`;
export function fmtUptime(sec) {
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  return d ? `${d}d ${h}h ${m}m` : `${h}h ${m}m`;
}

function every(ms, fn, align = false) {
  let t1, t2;
  const run = () => { fn(); };
  run();
  if (align) {
    t1 = setTimeout(() => { run(); t2 = setInterval(run, ms); }, ms - (Date.now() % ms));
  } else t2 = setInterval(run, ms);
  return () => { clearTimeout(t1); clearInterval(t2); };
}

// SVG area/line path from values (0..max) for a w×h box
export function sparkPath(values, w, h, max = 100, area = true) {
  if (!values.length) return '';
  const n = values.length;
  const step = n > 1 ? w / (n - 1) : w;
  const pts = values.map((v, i) => [i * step, h - (clamp(v, 0, max) / (max || 1)) * (h - 2) - 1]);
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx.toFixed(1)},${y0.toFixed(1)} ${cx.toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return area ? `${d} L${w},${h} L0,${h} Z` : d;
}

let gid = 0;
const uidSvg = () => `g${Date.now().toString(36)}${(gid++).toString(36)}`;

function ringSvg(pct, { size = 100, stroke = 9, id } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const g = id || uidSvg();
  return `<svg viewBox="0 0 ${size} ${size}" class="wv-ring">
    <defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--w-accent)"/><stop offset="1" stop-color="var(--w-accent2)"/></linearGradient></defs>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--w-track)" stroke-width="${stroke}"/>
    <circle class="arc" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#${g})" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - clamp(pct, 0, 100) / 100)).toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
  </svg>`;
}
function setRing(svgEl, pct) {
  const arc = svgEl && svgEl.querySelector('.arc');
  if (!arc) return;
  const c = parseFloat(arc.getAttribute('stroke-dasharray'));
  arc.setAttribute('stroke-dashoffset', (c * (1 - clamp(pct, 0, 100) / 100)).toFixed(2));
}

const gradDefs = (id) => `<defs>
  <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--w-accent)" stop-opacity=".55"/><stop offset="1" stop-color="var(--w-accent)" stop-opacity="0"/></linearGradient>
  <linearGradient id="${id}l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="var(--w-accent)"/><stop offset="1" stop-color="var(--w-accent2)"/></linearGradient>
</defs>`;

// Weather icons (WMO codes)
function wxKind(code, day = 1) {
  if (code === 0) return day ? 'sun' : 'moon';
  if (code <= 2) return day ? 'partly' : 'partly-night';
  if (code === 3) return 'cloud';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 51) return 'rain';
  return 'cloud';
}
const WX_LABEL = { sun: 'Clear', moon: 'Clear night', partly: 'Partly cloudy', 'partly-night': 'Partly cloudy', cloud: 'Overcast', fog: 'Fog', storm: 'Thunderstorm', snow: 'Snow', rain: 'Rain' };
export function wxIcon(code, day = 1) {
  const k = wxKind(code, day);
  const cloud = '<path d="M18 40h24a9 9 0 0 0 0-18 13 13 0 0 0-25-3A10 10 0 0 0 18 40z" fill="var(--w-text)" fill-opacity=".9"/>';
  const sun = (cx = 32, cy = 30, r = 9) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--w-accent3)"/>` +
    [...Array(8)].map((_, i) => { const a = i * Math.PI / 4; return `<line x1="${cx + Math.cos(a) * (r + 4)}" y1="${cy + Math.sin(a) * (r + 4)}" x2="${cx + Math.cos(a) * (r + 8)}" y2="${cy + Math.sin(a) * (r + 8)}" stroke="var(--w-accent3)" stroke-width="3" stroke-linecap="round"/>`; }).join('');
  const moon = '<path d="M38 14a16 16 0 1 0 12 26A13 13 0 0 1 38 14z" fill="var(--w-accent3)"/>';
  const drops = (c) => [20, 30, 40].map(x => `<line x1="${x}" y1="46" x2="${x - 3}" y2="54" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`).join('');
  const body = {
    sun: sun(32, 32, 11),
    moon,
    partly: `<g transform="translate(8,-6) scale(.7)">${sun()}</g>${cloud}`,
    'partly-night': `<g transform="translate(14,-4) scale(.6)">${moon}</g>${cloud}`,
    cloud,
    fog: `${cloud}<line x1="14" y1="48" x2="50" y2="48" stroke="var(--w-muted)" stroke-width="3" stroke-linecap="round"/><line x1="20" y1="55" x2="44" y2="55" stroke="var(--w-muted)" stroke-width="3" stroke-linecap="round"/>`,
    rain: cloud + drops('var(--w-accent)'),
    snow: cloud + [20, 32, 44].map(x => `<circle cx="${x}" cy="51" r="2.6" fill="var(--w-text)"/>`).join(''),
    storm: cloud + '<path d="M34 40l-8 11h7l-4 10 11-14h-7l4-7z" fill="var(--w-accent3)"/>'
  }[k];
  return `<svg viewBox="0 0 64 64" class="wx-ico">${body}</svg>`;
}

const noDrag = 'nodrag';

// Text tokens for the banner widget
function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 21 ? 'Good evening' : 'Good night';
}

// ------------------------------------------------------------------ registry
export const WIDGET_TYPES = [
  // ================= TIME =================
  {
    id: 'clock', name: 'Digital Clock', category: 'Time', icon: 'clock',
    description: 'Big gradient time readout with date and a live seconds track.',
    size: { w: 320, h: 170 },
    defaults: { label: '', format24: false, showSeconds: true, showDate: true, showBar: true },
    schema: [
      { key: 'label', label: 'Label', type: 'text', placeholder: 'e.g. Mumbai' },
      { key: 'format24', label: '24-hour time', type: 'toggle' },
      { key: 'showSeconds', label: 'Show seconds', type: 'toggle' },
      { key: 'showDate', label: 'Show date', type: 'toggle' },
      { key: 'showBar', label: 'Seconds track', type: 'toggle' }
    ],
    mount(root, { props: p }) {
      root.innerHTML = `<div class="wc-clock">
        ${p.label ? `<div class="w-eyebrow">${esc(p.label)}</div>` : ''}
        <div class="wc-time"><span class="hm"></span>${p.showSeconds ? '<span class="sec"></span>' : ''}<span class="ampm"></span></div>
        ${p.showDate ? '<div class="wc-date"></div>' : ''}
        ${p.showBar ? '<div class="w-track"><i></i></div>' : ''}
      </div>`;
      const $ = (s) => root.querySelector(s);
      return every(1000, () => {
        const d = new Date();
        let h = d.getHours();
        const ampm = h >= 12 ? 'PM' : 'AM';
        if (!p.format24) h = h % 12 || 12;
        $('.hm').textContent = `${p.format24 ? pad(h) : h}:${pad(d.getMinutes())}`;
        if ($('.sec')) $('.sec').textContent = pad(d.getSeconds());
        $('.ampm').textContent = p.format24 ? '' : ampm;
        if ($('.wc-date')) $('.wc-date').textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
        if ($('.w-track i')) $('.w-track i').style.width = `${((d.getSeconds() + 1) / 60) * 100}%`;
      }, true);
    }
  },
  {
    id: 'analog', name: 'Analog Orbit', category: 'Time', icon: 'analog',
    description: 'A sweeping analog clock with orbiting seconds ring.',
    size: { w: 220, h: 220 },
    defaults: { showNumbers: true, smooth: true, showDigital: false },
    schema: [
      { key: 'showNumbers', label: 'Hour numbers', type: 'toggle' },
      { key: 'smooth', label: 'Smooth sweep', type: 'toggle' },
      { key: 'showDigital', label: 'Digital readout', type: 'toggle' }
    ],
    mount(root, { props: p }) {
      const g = uidSvg();
      const ticks = [...Array(60)].map((_, i) => {
        const major = i % 5 === 0, a = (i * 6) * Math.PI / 180, r1 = major ? 80 : 84, r2 = 88;
        return `<line x1="${100 + Math.sin(a) * r1}" y1="${100 - Math.cos(a) * r1}" x2="${100 + Math.sin(a) * r2}" y2="${100 - Math.cos(a) * r2}" stroke="var(--w-${major ? 'text' : 'muted'})" stroke-opacity="${major ? .9 : .45}" stroke-width="${major ? 2.4 : 1}" stroke-linecap="round"/>`;
      }).join('');
      const nums = p.showNumbers ? [12, 3, 6, 9].map((n, i) => {
        const a = i * Math.PI / 2;
        return `<text x="${100 + Math.sin(a) * 66}" y="${100 - Math.cos(a) * 66 + 6}" text-anchor="middle" font-size="17" font-weight="600" fill="var(--w-text)">${n}</text>`;
      }).join('') : '';
      root.innerHTML = `<div class="wc-analog"><svg viewBox="0 0 200 200">
        <defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--w-accent)"/><stop offset="1" stop-color="var(--w-accent2)"/></linearGradient></defs>
        <circle cx="100" cy="100" r="95" fill="none" stroke="var(--w-track)" stroke-width="2"/>
        <circle class="orbit" cx="100" cy="100" r="95" fill="none" stroke="url(#${g})" stroke-width="3" stroke-linecap="round" stroke-dasharray="596.9" stroke-dashoffset="596.9" transform="rotate(-90 100 100)"/>
        ${ticks}${nums}
        ${p.showDigital ? '<text class="dig" x="100" y="140" text-anchor="middle" font-size="13" fill="var(--w-muted)" font-family="var(--w-font)"></text>' : ''}
        <line class="h" x1="100" y1="106" x2="100" y2="56" stroke="var(--w-text)" stroke-width="6" stroke-linecap="round"/>
        <line class="m" x1="100" y1="110" x2="100" y2="34" stroke="var(--w-text)" stroke-width="4" stroke-linecap="round"/>
        <line class="s" x1="100" y1="118" x2="100" y2="24" stroke="url(#${g})" stroke-width="2" stroke-linecap="round"/>
        <circle cx="100" cy="100" r="6" fill="var(--w-accent)"/><circle cx="100" cy="100" r="2.5" fill="var(--w-bg)"/>
      </svg></div>`;
      const h = root.querySelector('.h'), m = root.querySelector('.m'), s = root.querySelector('.s'), orbit = root.querySelector('.orbit'), dig = root.querySelector('.dig');
      let raf, timer;
      const draw = () => {
        const d = new Date();
        const ms = p.smooth ? d.getMilliseconds() / 1000 : 0;
        const sec = d.getSeconds() + ms, min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
        h.setAttribute('transform', `rotate(${hr * 30} 100 100)`);
        m.setAttribute('transform', `rotate(${min * 6} 100 100)`);
        s.setAttribute('transform', `rotate(${sec * 6} 100 100)`);
        orbit.setAttribute('stroke-dashoffset', (596.9 * (1 - sec / 60)).toFixed(1));
        if (dig) dig.textContent = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
      };
      if (p.smooth) { const loop = () => { draw(); raf = requestAnimationFrame(loop); }; loop(); }
      else timer = every(1000, draw, true);
      return () => { cancelAnimationFrame(raf); timer && timer(); };
    }
  },
  {
    id: 'calendar', name: 'Month Calendar', category: 'Time', icon: 'calendar',
    description: 'A compact month view with today highlighted. Click arrows to browse.',
    size: { w: 300, h: 290 },
    defaults: { weekStart: 'mon', highlightWeekend: true },
    schema: [
      { key: 'weekStart', label: 'Week starts on', type: 'select', options: [['mon', 'Monday'], ['sun', 'Sunday']] },
      { key: 'highlightWeekend', label: 'Tint weekends', type: 'toggle' }
    ],
    mount(root, { props: p }) {
      let offset = 0;
      const render = () => {
        const now = new Date();
        const view = new Date(now.getFullYear(), now.getMonth() + offset, 1);
        const startDow = p.weekStart === 'sun' ? 0 : 1;
        const names = [...Array(7)].map((_, i) => new Date(2024, 0, 7 + ((i + startDow) % 7)).toLocaleDateString(undefined, { weekday: 'narrow' }));
        const first = (view.getDay() - startDow + 7) % 7;
        const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
        let cells = '';
        for (let i = 0; i < first; i++) cells += '<span class="e"></span>';
        for (let d = 1; d <= days; d++) {
          const dow = new Date(view.getFullYear(), view.getMonth(), d).getDay();
          const today = offset === 0 && d === now.getDate();
          const we = p.highlightWeekend && (dow === 0 || dow === 6);
          cells += `<span class="${today ? 'today' : ''} ${we ? 'we' : ''}">${d}</span>`;
        }
        root.innerHTML = `<div class="wc-cal">
          <div class="cal-head"><button class="${noDrag} prev" aria-label="Previous month">‹</button>
            <div><div class="w-eyebrow">${view.getFullYear()}</div><div class="cal-month">${view.toLocaleDateString(undefined, { month: 'long' })}</div></div>
            <button class="${noDrag} next" aria-label="Next month">›</button></div>
          <div class="cal-grid names">${names.map(n => `<span>${n}</span>`).join('')}</div>
          <div class="cal-grid days">${cells}</div></div>`;
        root.querySelector('.prev').onclick = () => { offset--; render(); };
        root.querySelector('.next').onclick = () => { offset++; render(); };
        root.querySelector('.cal-month').ondblclick = () => { offset = 0; render(); };
      };
      render();
      // refresh at midnight
      return every(60000, () => { if (offset === 0) render(); });
    }
  },
  {
    id: 'countdown', name: 'Countdown', category: 'Time', icon: 'hourglass',
    description: 'Count down the days, hours and minutes to any moment.',
    size: { w: 330, h: 170 },
    defaults: { title: 'New Year', target: `${new Date().getFullYear() + 1}-01-01T00:00`, showSeconds: true },
    schema: [
      { key: 'title', label: 'Event name', type: 'text' },
      { key: 'target', label: 'Date & time', type: 'datetime' },
      { key: 'showSeconds', label: 'Show seconds', type: 'toggle' }
    ],
    mount(root, { props: p }) {
      const units = p.showSeconds ? ['days', 'hrs', 'min', 'sec'] : ['days', 'hrs', 'min'];
      root.innerHTML = `<div class="wc-count"><div class="w-eyebrow">Countdown</div><div class="cd-title">${esc(p.title)}</div>
        <div class="cd-row">${units.map(u => `<div class="cd-u"><b data-u="${u}">0</b><span>${u}</span></div>`).join('')}</div></div>`;
      const target = new Date(p.target).getTime();
      return every(1000, () => {
        let diff = Math.max(0, Math.floor((target - Date.now()) / 1000));
        if (isNaN(target)) diff = 0;
        const vals = { days: Math.floor(diff / 86400), hrs: Math.floor(diff % 86400 / 3600), min: Math.floor(diff % 3600 / 60), sec: diff % 60 };
        root.querySelectorAll('b[data-u]').forEach(b => { b.textContent = b.dataset.u === 'days' ? vals.days : pad(vals[b.dataset.u]); });
        root.querySelector('.wc-count').classList.toggle('done', diff === 0);
        if (diff === 0) root.querySelector('.w-eyebrow').textContent = isNaN(target) ? 'Set a date in Studio' : 'It’s here!';
      }, true);
    }
  },
  {
    id: 'pomodoro', name: 'Focus Timer', category: 'Productivity', icon: 'timer',
    description: 'Pomodoro-style focus and break cycles with a chime.',
    size: { w: 240, h: 270 },
    defaults: { work: 25, rest: 5, sound: true },
    schema: [
      { key: 'work', label: 'Focus minutes', type: 'number', min: 1, max: 120, step: 1 },
      { key: 'rest', label: 'Break minutes', type: 'number', min: 1, max: 60, step: 1 },
      { key: 'sound', label: 'Chime when done', type: 'toggle' }
    ],
    mount(root, { props: p }) {
      let mode = 'work', remaining = p.work * 60, running = false, timer = null;
      root.innerHTML = `<div class="wc-pomo"><div class="w-eyebrow mode">Focus</div>
        <div class="pomo-ring">${ringSvg(100, { size: 120, stroke: 8 })}<div class="pomo-time">00:00</div></div>
        <div class="pomo-btns"><button class="${noDrag} w-btn go">Start</button><button class="${noDrag} w-btn ghost reset">Reset</button></div></div>`;
      const ring = root.querySelector('.wv-ring'), t = root.querySelector('.pomo-time'), go = root.querySelector('.go'), modeEl = root.querySelector('.mode');
      const total = () => (mode === 'work' ? p.work : p.rest) * 60;
      const chime = () => {
        if (!p.sound) return;
        try {
          const ac = new AudioContext();
          [660, 880, 990].forEach((f, i) => {
            const o = ac.createOscillator(), g = ac.createGain();
            o.frequency.value = f; o.connect(g); g.connect(ac.destination);
            g.gain.setValueAtTime(0.0001, ac.currentTime + i * 0.18);
            g.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + i * 0.18 + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + i * 0.18 + 0.5);
            o.start(ac.currentTime + i * 0.18); o.stop(ac.currentTime + i * 0.18 + 0.55);
          });
        } catch { /* audio unavailable */ }
      };
      const draw = () => {
        t.textContent = `${pad(Math.floor(remaining / 60))}:${pad(remaining % 60)}`;
        setRing(ring, (remaining / total()) * 100);
        modeEl.textContent = mode === 'work' ? 'Focus' : 'Break';
        go.textContent = running ? 'Pause' : 'Start';
        root.querySelector('.wc-pomo').classList.toggle('rest', mode !== 'work');
      };
      const tick = () => {
        remaining--;
        if (remaining <= 0) { chime(); mode = mode === 'work' ? 'rest' : 'work'; remaining = total(); }
        draw();
      };
      go.onclick = () => { running = !running; clearInterval(timer); if (running) timer = setInterval(tick, 1000); draw(); };
      root.querySelector('.reset').onclick = () => { running = false; clearInterval(timer); mode = 'work'; remaining = total(); draw(); };
      draw();
      return () => clearInterval(timer);
    }
  },

  // ================= SYSTEM =================
  {
    id: 'sysmon', name: 'System Pulse', category: 'System', icon: 'pulse',
    description: 'Live CPU, memory and disk usage with glowing meters.',
    size: { w: 300, h: 210 },
    defaults: { showCpu: true, showRam: true, showDisk: true, showUptime: true },
    schema: [
      { key: 'showCpu', label: 'CPU', type: 'toggle' },
      { key: 'showRam', label: 'Memory', type: 'toggle' },
      { key: 'showDisk', label: 'Primary disk', type: 'toggle' },
      { key: 'showUptime', label: 'Uptime footer', type: 'toggle' }
    ],
    mount(root, { props: p, stats }) {
      const rows = [p.showCpu && ['cpu', 'CPU'], p.showRam && ['ram', 'Memory'], p.showDisk && ['disk', 'Disk']].filter(Boolean);
      root.innerHTML = `<div class="wc-sys"><div class="w-eyebrow">System pulse</div>
        ${rows.map(([k, l]) => `<div class="sys-row" data-k="${k}"><div class="sys-top"><span>${l}</span><b>–</b></div><div class="w-track"><i></i></div><small></small></div>`).join('')}
        ${p.showUptime ? '<div class="sys-foot"></div>' : ''}</div>`;
      return stats.subscribe((s) => {
        const set = (k, pct, sub) => {
          const r = root.querySelector(`[data-k="${k}"]`);
          if (!r) return;
          r.querySelector('b').textContent = `${Math.round(pct)}%`;
          r.querySelector('i').style.width = `${clamp(pct, 0, 100)}%`;
          r.querySelector('small').textContent = sub;
          r.classList.toggle('hot', pct > 85);
        };
        set('cpu', s.cpu.load, `${s.cpu.cores.length} threads`);
        set('ram', s.mem.pct, `${fmtBytes(s.mem.used)} / ${fmtBytes(s.mem.total)}`);
        const d = s.disk && s.disk[0];
        if (d) set('disk', d.pct, `${d.mount} · ${fmtBytes(d.size - d.used)} free`);
        const f = root.querySelector('.sys-foot');
        if (f) f.textContent = `${s.hostname} · up ${fmtUptime(s.uptime)}`;
      });
    }
  },
  {
    id: 'cpugraph', name: 'Load Graph', category: 'System', icon: 'graph',
    description: 'Scrolling area chart of CPU or memory load over time.',
    size: { w: 320, h: 170 },
    defaults: { metric: 'cpu', points: 40 },
    schema: [
      { key: 'metric', label: 'Metric', type: 'select', options: [['cpu', 'CPU load'], ['ram', 'Memory usage']] },
      { key: 'points', label: 'History points', type: 'number', min: 10, max: 120, step: 5 }
    ],
    mount(root, { props: p, stats }) {
      const g = uidSvg();
      root.innerHTML = `<div class="wc-graph"><div class="graph-head"><div><div class="w-eyebrow">${p.metric === 'ram' ? 'Memory' : 'CPU load'}</div><div class="graph-val">–</div></div><small class="graph-sub"></small></div>
        <svg viewBox="0 0 300 80" preserveAspectRatio="none" class="graph-svg">${gradDefs(g)}
          <line x1="0" y1="20" x2="300" y2="20" class="gl"/><line x1="0" y1="40" x2="300" y2="40" class="gl"/><line x1="0" y1="60" x2="300" y2="60" class="gl"/>
          <path class="area" fill="url(#${g})"/><path class="line" fill="none" stroke="url(#${g}l)" stroke-width="2"/></svg></div>`;
      return stats.subscribe((s) => {
        const hist = (p.metric === 'ram' ? stats.history.ram : stats.history.cpu).slice(-p.points);
        const cur = p.metric === 'ram' ? s.mem.pct : s.cpu.load;
        root.querySelector('.graph-val').textContent = `${Math.round(cur)}%`;
        root.querySelector('.graph-sub').textContent = p.metric === 'ram' ? fmtBytes(s.mem.used) : (s.cpu.model || '').replace(/\(R\)|\(TM\)|CPU|@.*$/g, '').trim().slice(0, 28);
        root.querySelector('.area').setAttribute('d', sparkPath(hist, 300, 80));
        root.querySelector('.line').setAttribute('d', sparkPath(hist, 300, 80, 100, false));
      });
    }
  },
  {
    id: 'network', name: 'Network Flow', category: 'System', icon: 'network',
    description: 'Download and upload throughput with dual live traces.',
    size: { w: 300, h: 170 },
    defaults: { points: 40 },
    schema: [{ key: 'points', label: 'History points', type: 'number', min: 10, max: 120, step: 5 }],
    mount(root, { props: p, stats }) {
      root.innerHTML = `<div class="wc-net"><div class="w-eyebrow">Network</div>
        <div class="net-vals"><div><span class="down">▼ Down</span><b class="rx">–</b></div><div><span class="up">▲ Up</span><b class="tx">–</b></div></div>
        <svg viewBox="0 0 300 60" preserveAspectRatio="none" class="graph-svg"><path class="lrx" fill="none" stroke="var(--w-accent)" stroke-width="2"/><path class="ltx" fill="none" stroke="var(--w-accent2)" stroke-width="2" stroke-dasharray="4 3"/></svg></div>`;
      return stats.subscribe((s) => {
        root.querySelector('.rx').textContent = fmtRate(s.net.rx);
        root.querySelector('.tx').textContent = fmtRate(s.net.tx);
        const rx = stats.history.rx.slice(-p.points), tx = stats.history.tx.slice(-p.points);
        const max = Math.max(1024, ...rx, ...tx) * 1.15;
        root.querySelector('.lrx').setAttribute('d', sparkPath(rx, 300, 60, max, false));
        root.querySelector('.ltx').setAttribute('d', sparkPath(tx, 300, 60, max, false));
      });
    }
  },
  {
    id: 'disk', name: 'Drive Space', category: 'System', icon: 'disk',
    description: 'Every drive with used and free space at a glance.',
    size: { w: 300, h: 200 },
    defaults: { maxDrives: 4 },
    schema: [{ key: 'maxDrives', label: 'Max drives', type: 'number', min: 1, max: 6, step: 1 }],
    mount(root, { props: p, stats }) {
      root.innerHTML = `<div class="wc-disk"><div class="w-eyebrow">Drives</div><div class="disk-list"><div class="w-muted">Scanning drives…</div></div></div>`;
      return stats.subscribe((s) => {
        const list = (s.disk || []).slice(0, p.maxDrives);
        if (!list.length) return;
        root.querySelector('.disk-list').innerHTML = list.map(d => `<div class="disk-row ${d.pct > 90 ? 'hot' : ''}">
          <div class="sys-top"><span>${esc(d.mount)}</span><b>${Math.round(d.pct)}%</b></div>
          <div class="w-track"><i style="width:${clamp(d.pct, 0, 100)}%"></i></div>
          <small>${fmtBytes(d.size - d.used)} free of ${fmtBytes(d.size)}</small></div>`).join('');
      });
    }
  },
  {
    id: 'battery', name: 'Power Cell', category: 'System', icon: 'battery',
    description: 'Battery level ring with charging state.',
    size: { w: 200, h: 200 },
    defaults: {},
    schema: [],
    mount(root, { stats }) {
      root.innerHTML = `<div class="wc-batt"><div class="batt-ring">${ringSvg(0, { size: 120, stroke: 10 })}<div class="batt-val"><b>–</b><small>battery</small></div></div><div class="batt-state w-muted"></div></div>`;
      return stats.subscribe((s) => {
        const b = s.battery;
        const val = root.querySelector('.batt-val b'), st = root.querySelector('.batt-state');
        if (!b || !b.hasBattery) { val.textContent = 'AC'; st.textContent = 'Plugged in · no battery'; setRing(root.querySelector('.wv-ring'), 100); return; }
        val.textContent = `${Math.round(b.percent)}%`;
        st.textContent = b.charging ? '⚡ Charging' : (b.timeRemaining > 0 ? `${Math.floor(b.timeRemaining / 60)}h ${b.timeRemaining % 60}m left` : 'On battery');
        setRing(root.querySelector('.wv-ring'), b.percent);
        root.querySelector('.wc-batt').classList.toggle('low', b.percent < 20 && !b.charging);
      });
    }
  },

  // ================= INFO =================
  {
    id: 'weather', name: 'Skycast Weather', category: 'Info', icon: 'weather',
    description: 'Current conditions and a 4-day outlook for any city (Open-Meteo).',
    size: { w: 330, h: 220 },
    defaults: { city: 'Mumbai', unit: 'celsius', showForecast: true },
    schema: [
      { key: 'city', label: 'City', type: 'text', placeholder: 'e.g. Bengaluru' },
      { key: 'unit', label: 'Units', type: 'select', options: [['celsius', '°C'], ['fahrenheit', '°F']] },
      { key: 'showForecast', label: 'Show 4-day forecast', type: 'toggle' }
    ],
    mount(root, { props: p, api }) {
      root.innerHTML = `<div class="wc-wx"><div class="w-muted wx-loading">Fetching sky data for ${esc(p.city)}…</div></div>`;
      const load = async () => {
        const res = await api.getWeather({ city: p.city, unit: p.unit });
        if (!res || !res.ok) {
          root.querySelector('.wc-wx').innerHTML = `<div class="w-eyebrow">Weather</div><div class="w-muted wx-loading">${esc(res ? res.error : 'Offline')}<br><small>Retrying in a minute</small></div>`;
          return false;
        }
        const { current: c, daily: d, place } = res.data;
        const u = '°';
        root.querySelector('.wc-wx').innerHTML = `
          <div class="wx-top"><div><div class="w-eyebrow">${esc(place)}</div>
            <div class="wx-temp">${Math.round(c.temperature_2m)}<sup>${u}${p.unit === 'fahrenheit' ? 'F' : 'C'}</sup></div>
            <div class="wx-desc">${WX_LABEL[wxKind(c.weather_code, c.is_day)]}</div>
            <div class="w-muted wx-meta">Feels ${Math.round(c.apparent_temperature)}${u} · ${c.relative_humidity_2m}% RH · ${Math.round(c.wind_speed_10m)} km/h</div></div>
            <div class="wx-big">${wxIcon(c.weather_code, c.is_day)}</div></div>
          ${p.showForecast && d ? `<div class="wx-days">${d.time.slice(1, 5).map((t, i) => `<div class="wx-day"><span>${new Date(t + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })}</span>${wxIcon(d.weather_code[i + 1], 1)}<b>${Math.round(d.temperature_2m_max[i + 1])}${u}</b><small>${Math.round(d.temperature_2m_min[i + 1])}${u}</small></div>`).join('')}</div>` : ''}`;
        return true;
      };
      let timer;
      const cycle = async () => { const ok = await load().catch(() => false); timer = setTimeout(cycle, ok ? 15 * 60000 : 60000); };
      cycle();
      return () => clearTimeout(timer);
    }
  },
  {
    id: 'banner', name: 'Greeting Banner', category: 'Info', icon: 'text',
    description: 'Big expressive text with live tokens like {greeting}, {user}, {time}.',
    size: { w: 440, h: 130 },
    defaults: { text: '{greeting}, {user}', subtitle: '{day} · {date} · {time}', align: 'left', size: 34 },
    schema: [
      { key: 'text', label: 'Headline', type: 'text', hint: 'Tokens: {greeting} {user} {time} {date} {day}' },
      { key: 'subtitle', label: 'Subtitle', type: 'text' },
      { key: 'align', label: 'Alignment', type: 'select', options: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']] },
      { key: 'size', label: 'Headline size', type: 'number', min: 16, max: 80, step: 1 }
    ],
    mount(root, { props: p, stats }) {
      root.innerHTML = `<div class="wc-banner" style="text-align:${esc(p.align)}"><div class="bn-h" style="font-size:${Number(p.size) || 34}px"></div><div class="bn-s"></div></div>`;
      let user = 'friend';
      const fill = (s) => {
        const d = new Date();
        return String(s || '')
          .replace(/\{greeting\}/g, greeting(d)).replace(/\{user\}/g, user)
          .replace(/\{time\}/g, d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }))
          .replace(/\{date\}/g, d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' }))
          .replace(/\{day\}/g, d.toLocaleDateString(undefined, { weekday: 'long' }));
      };
      const draw = () => { root.querySelector('.bn-h').textContent = fill(p.text); root.querySelector('.bn-s').textContent = fill(p.subtitle); };
      const unsub = stats.subscribe((s) => { if (s.user && s.user !== user) { user = s.user.charAt(0).toUpperCase() + s.user.slice(1); draw(); } });
      const stop = every(1000, draw, true);
      return () => { unsub(); stop(); };
    }
  },
  {
    id: 'quote', name: 'Daily Spark', category: 'Info', icon: 'quote',
    description: 'Rotating quotes or your own mantras, gently cross-fading.',
    size: { w: 360, h: 170 },
    defaults: {
      interval: 30,
      quotes: 'The best way to predict the future is to invent it. — Alan Kay\nSimplicity is prerequisite for reliability. — Edsger Dijkstra\nWhatever you are, be a good one. — Abraham Lincoln\nMake it work, make it right, make it fast. — Kent Beck\nStay curious. Ship often. — Projectverse'
    },
    schema: [
      { key: 'quotes', label: 'Quotes (one per line, “text — author”)', type: 'textarea', rows: 6 },
      { key: 'interval', label: 'Rotate every (seconds)', type: 'number', min: 5, max: 3600, step: 5 }
    ],
    mount(root, { props: p }) {
      const list = String(p.quotes || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [t, a] = l.split(/\s+—\s+|\s+--\s+/); return { t, a }; });
      if (!list.length) list.push({ t: 'Add your quotes in Widget Studio.', a: 'WidgetVerse' });
      let i = Math.floor(Math.random() * list.length);
      root.innerHTML = `<div class="wc-quote"><div class="q-mark">“</div><div class="q-body"><div class="q-text"></div><div class="q-author"></div></div></div>`;
      const body = root.querySelector('.q-body');
      const show = () => {
        body.classList.remove('in');
        setTimeout(() => {
          root.querySelector('.q-text').textContent = list[i].t;
          root.querySelector('.q-author').textContent = list[i].a ? `— ${list[i].a}` : '';
          body.classList.add('in');
          i = (i + 1) % list.length;
        }, 260);
      };
      show();
      const t = setInterval(show, Math.max(5, Number(p.interval) || 30) * 1000);
      root.querySelector('.wc-quote').ondblclick = show;
      return () => clearInterval(t);
    }
  },

  // ================= PRODUCTIVITY =================
  {
    id: 'notes', name: 'Sticky Note', category: 'Productivity', icon: 'note',
    description: 'A glassy note you can type into right on the desktop. Autosaves.',
    size: { w: 280, h: 240 },
    defaults: { title: 'Quick note', text: 'Double-check the launch checklist ✦\nCall back the design team\nBuy oat milk', fontSize: 15 },
    schema: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'text', label: 'Note text', type: 'textarea', rows: 5 },
      { key: 'fontSize', label: 'Font size', type: 'number', min: 10, max: 32, step: 1 }
    ],
    mount(root, { props: p, api }) {
      root.innerHTML = `<div class="wc-note"><div class="w-eyebrow">${esc(p.title)}</div><textarea class="${noDrag}" spellcheck="false" style="font-size:${Number(p.fontSize) || 15}px" placeholder="Type here…"></textarea></div>`;
      const ta = root.querySelector('textarea');
      ta.value = p.text || '';
      let t;
      ta.addEventListener('pointerdown', () => api.requestFocus());
      ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => api.saveProps({ text: ta.value }), 400); });
      return () => { clearTimeout(t); };
    }
  },
  {
    id: 'todo', name: 'Task Orbit', category: 'Productivity', icon: 'check',
    description: 'A checklist that lives on your desktop. Add, tick and clear tasks.',
    size: { w: 290, h: 300 },
    defaults: { title: 'Today', items: [{ text: 'Design new widget theme', done: true }, { text: 'Review pull requests', done: false }, { text: 'Plan sprint demo', done: false }] },
    schema: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'items', label: 'Tasks', type: 'items', fields: [{ key: 'text', label: 'Task', type: 'text' }, { key: 'done', label: 'Done', type: 'toggle' }] }
    ],
    mount(root, { props: p, api }) {
      let items = Array.isArray(p.items) ? p.items.map(x => ({ ...x })) : [];
      const save = () => api.saveProps({ items });
      const render = () => {
        const done = items.filter(i => i.done).length;
        root.innerHTML = `<div class="wc-todo"><div class="todo-head"><div class="w-eyebrow">${esc(p.title)}</div><small>${done}/${items.length}</small></div>
          <div class="w-track thin"><i style="width:${items.length ? (done / items.length) * 100 : 0}%"></i></div>
          <ul class="todo-list">${items.map((it, i) => `<li class="${it.done ? 'done' : ''}"><button class="${noDrag} chk" data-i="${i}" aria-label="Toggle"></button><span>${esc(it.text)}</span><button class="${noDrag} del" data-i="${i}" aria-label="Delete">×</button></li>`).join('')}</ul>
          <form class="todo-add ${noDrag}"><input class="${noDrag}" placeholder="Add a task…" maxlength="120"/></form></div>`;
        root.querySelectorAll('.chk').forEach(b => b.onclick = () => { items[b.dataset.i].done = !items[b.dataset.i].done; save(); render(); });
        root.querySelectorAll('.del').forEach(b => b.onclick = () => { items.splice(Number(b.dataset.i), 1); save(); render(); });
        const input = root.querySelector('input');
        input.addEventListener('pointerdown', () => api.requestFocus());
        root.querySelector('form').onsubmit = (e) => {
          e.preventDefault();
          const v = input.value.trim();
          if (!v) return;
          items.push({ text: v, done: false }); save(); render();
          root.querySelector('input').focus();
        };
      };
      render();
      return () => {};
    }
  },
  {
    id: 'launcher', name: 'Quick Launch', category: 'Productivity', icon: 'grid',
    description: 'One-click tiles for your favourite apps, folders and websites.',
    size: { w: 300, h: 190 },
    defaults: {
      title: 'Launchpad',
      items: [
        { name: 'Explorer', target: 'C:\\Windows\\explorer.exe', icon: '📁' },
        { name: 'Notepad', target: 'C:\\Windows\\System32\\notepad.exe', icon: '📝' },
        { name: 'GitHub', target: 'https://github.com', icon: '🐙' },
        { name: 'Calculator', target: 'C:\\Windows\\System32\\calc.exe', icon: '🧮' }
      ]
    },
    schema: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'items', label: 'Shortcuts', type: 'items', fields: [{ key: 'icon', label: 'Icon (emoji)', type: 'text', width: 70 }, { key: 'name', label: 'Name', type: 'text' }, { key: 'target', label: 'Path or https:// URL', type: 'text' }] }
    ],
    mount(root, { props: p, api }) {
      const items = Array.isArray(p.items) ? p.items : [];
      root.innerHTML = `<div class="wc-launch"><div class="w-eyebrow">${esc(p.title)}</div>
        <div class="launch-grid">${items.map((it, i) => `<button class="${noDrag} tile" data-i="${i}" title="${esc(it.target)}"><span class="ic">${esc(it.icon || (it.name || '?').charAt(0))}</span><span class="nm">${esc(it.name)}</span></button>`).join('') || '<div class="w-muted">Add shortcuts in Widget Studio</div>'}</div></div>`;
      root.querySelectorAll('.tile').forEach(b => b.onclick = () => api.launch(Number(b.dataset.i)));
      return () => {};
    }
  },

  // ================= CUSTOM =================
  {
    id: 'custom', name: 'Custom Code', category: 'Custom', icon: 'code',
    description: 'Write your own widget in HTML, CSS and JS with live system data.',
    size: { w: 300, h: 200 },
    defaults: {
      html: '<div class="hello">\n  <small>CPU</small>\n  <h1 id="cpu">--%</h1>\n  <p id="time"></p>\n</div>',
      css: '.hello { height:100%; display:grid; place-content:center; text-align:center; }\nsmall { letter-spacing:.2em; text-transform:uppercase; color:var(--w-muted); }\nh1 { margin:0; font-size:56px; background:linear-gradient(90deg,var(--w-accent),var(--w-accent2)); -webkit-background-clip:text; color:transparent; }\np { margin:0; color:var(--w-muted); }',
      js: '// widget.on("stats", s => ...) gives live CPU, memory, disk & network data\nwidget.on("stats", s => {\n  document.getElementById("cpu").textContent = Math.round(s.cpu.load) + "%";\n});\nsetInterval(() => {\n  document.getElementById("time").textContent = new Date().toLocaleTimeString();\n}, 1000);'
    },
    schema: [
      { key: 'html', label: 'HTML', type: 'code', rows: 7 },
      { key: 'css', label: 'CSS', type: 'code', rows: 7 },
      { key: 'js', label: 'JavaScript', type: 'code', rows: 8, hint: 'Runs in an isolated sandbox. API: widget.on("stats", fn)' }
    ],
    mount(root, { props: p, stats, vars }) {
      const src = new URL('./custom-frame.html', import.meta.url).href;
      root.innerHTML = `<iframe class="wc-custom" sandbox="allow-scripts" src="${src}" title="Custom widget"></iframe>`;
      const frame = root.querySelector('iframe');
      let ready = false;
      const send = (msg) => { try { frame.contentWindow.postMessage(msg, '*'); } catch { /* frame gone */ } };
      frame.addEventListener('load', () => {
        ready = true;
        send({ type: 'init', html: p.html || '', css: p.css || '', js: p.js || '', vars: vars || {} });
        if (stats.last) send({ type: 'stats', stats: stats.last });
      });
      const unsub = stats.subscribe((s) => { if (ready) send({ type: 'stats', stats: s }); });
      return () => unsub();
    }
  }
];

export const CATEGORIES = ['Time', 'System', 'Info', 'Productivity', 'Custom'];
export const getType = (id) => WIDGET_TYPES.find(t => t.id === id) || null;

// Simple line icons used by the app UI for each widget type
export const ICONS = {
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  analog: '<circle cx="12" cy="12" r="8.5"/><path d="M12 6v6l-3.5 3.5"/><circle cx="12" cy="12" r="1"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  hourglass: '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/>',
  timer: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>',
  pulse: '<path d="M3 12h4l2-5 4 10 2-5h6"/>',
  graph: '<path d="M3 20h18"/><path d="M4 16l4.5-5 4 3L20 6"/>',
  network: '<path d="M8 4v14M8 18l-3-3M8 18l3-3M16 20V6M16 6l-3 3M16 6l3 3"/>',
  disk: '<ellipse cx="12" cy="6" rx="7.5" ry="2.8"/><path d="M4.5 6v12c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8V6M4.5 12c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8"/>',
  battery: '<rect x="2.5" y="7" width="17" height="10" rx="2.5"/><path d="M21.5 10.5v3M6 10.5v3M9.5 10.5v3"/>',
  weather: '<path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.3 1.5A3.3 3.3 0 0 0 7 18z"/>',
  text: '<path d="M5 6V4.5h14V6M12 4.5v15M9 19.5h6"/>',
  quote: '<path d="M9.5 7C6.5 8 5 10.5 5 14v3h5v-5H7.5M19 7c-3 1-4.5 3.5-4.5 7v3h5v-5H17"/>',
  note: '<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8.5 9h7M8.5 12.5h4"/>',
  check: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8 12.5l2.8 2.8L16.5 9"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>',
  code: '<path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15"/>'
};
export const iconSvg = (name, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.grid}</svg>`;
