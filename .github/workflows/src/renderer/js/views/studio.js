// Widget Studio – design, configure or code a widget with a live preview, then send it to the desktop
import { app, api, onState, h, $, $$, esc, SVG, toast, preview, previewApi, specFor, debounce } from '../core.js';
import { WIDGET_TYPES, CATEGORIES, getType, iconSvg } from '../../../shared/widget-types.js';
import { THEMES, resolveStyle } from '../../../shared/themes.js';

let draft = null;          // { type, name, props, style, w, h, layer, opacity }
let mode = { kind: 'new' }; // new | instance (id) | template (id)
let tab = 'content';
let wall = 'aurora';
let liveSync = true;

const clone = (o) => JSON.parse(JSON.stringify(o));

function loadFromPayload(p) {
  const s = app.state;
  if (p.instanceId) {
    const inst = s.widgets.find(w => w.id === p.instanceId);
    if (inst) { draft = clone({ type: inst.type, name: inst.name, props: inst.props || {}, style: inst.style || {}, w: inst.w, h: inst.h, layer: inst.layer, opacity: inst.opacity ?? 1 }); mode = { kind: 'instance', id: inst.id }; return; }
  }
  if (p.templateId) {
    const t = s.templates.find(x => x.id === p.templateId);
    if (t) { draft = clone({ type: t.type, name: t.name, props: t.props || {}, style: t.style || {}, w: t.w, h: t.h, layer: s.settings.defaultLayer, opacity: 1 }); mode = { kind: 'template', id: t.id }; return; }
  }
  if (p.type || !draft) {
    const type = getType(p.type) ? p.type : 'clock';
    const t = getType(type);
    draft = { ...specFor(type), props: clone(t.defaults), layer: s.settings.defaultLayer, opacity: 1 };
    mode = { kind: 'new' };
  }
}

export function render(root, payload) {
  loadFromPayload(payload);
  let pv = null;

  root.innerHTML = `
    <div class="view-head">
      <div><h1><span class="h-grad">Widget Studio</span></h1><p>Pick a base, tune every detail and watch it update live. Changes to a desktop widget sync instantly.</p></div>
    </div>
    <div class="studio">
      <div class="panel"><div class="panel-title"><span>Start from</span></div><div class="type-list"></div></div>
      <div class="panel canvas-panel">
        <div class="canvas-bar">
          <input class="input name-input" maxlength="60" aria-label="Widget name">
          <span class="editing-badge"></span>
          <div class="walls" title="Preview wallpaper">${['aurora', 'sunset', 'forest', 'photo', 'light'].map(w => `<button data-w="${w}" class="wall-${w}" aria-label="${w} wallpaper"></button>`).join('')}</div>
        </div>
        <div class="canvas stage-canvas"><div class="canvas-dots"></div><div class="pv-wrap"></div><div class="pv-size"></div></div>
        <div class="canvas-foot">
          <button class="btn sm ghost" data-a="reset">${SVG.reset} Reset</button>
          <label class="mw-ctl sync-ctl" title="Push edits to the desktop widget as you type"><span class="switch"><input type="checkbox" class="sync"><span></span></span>Live sync</label>
          <span class="spacer"></span>
          <button class="btn sm" data-a="template">${SVG.save} Save as template</button>
          <button class="btn sm secondary-new" data-a="new">${SVG.copy} Add as new</button>
          <button class="btn primary" data-a="primary"></button>
        </div>
      </div>
      <div class="panel">
        <div class="tabs"><button data-t="content">Content</button><button data-t="style">Style</button><button data-t="layout">Layout</button></div>
        <div class="inspector"></div>
      </div>
    </div>`;

  const canvas = $('.stage-canvas', root);
  const wrap = $('.pv-wrap', root);

  // ---------- left: type list ----------
  function drawTypes() {
    const list = $('.type-list', root);
    list.innerHTML = '';
    CATEGORIES.forEach(cat => {
      list.appendChild(h(`<div class="grp">${cat}</div>`));
      WIDGET_TYPES.filter(t => t.category === cat).forEach(t => {
        const b = h(`<button class="type-item ${mode.kind === 'new' && draft.type === t.id ? 'active' : ''}">${iconSvg(t.icon)}<span>${t.name}</span></button>`);
        b.onclick = () => { loadFromPayload({ type: t.id }); refreshAll(); };
        list.appendChild(b);
      });
    });
    const tpls = app.state.templates || [];
    if (tpls.length) {
      list.appendChild(h('<div class="grp">My templates</div>'));
      tpls.forEach(tp => {
        const t = getType(tp.type);
        const b = h(`<button class="type-item ${mode.kind === 'template' && mode.id === tp.id ? 'active' : ''}">${iconSvg(t ? t.icon : 'grid')}<span>${esc(tp.name)}</span></button>`);
        b.onclick = () => { loadFromPayload({ templateId: tp.id }); refreshAll(); };
        list.appendChild(b);
      });
    }
  }

  // ---------- center: preview ----------
  const studioApi = { ...previewApi, saveProps: (patch) => { Object.assign(draft.props, patch); queueSync(); } };
  function drawPreview() {
    if (pv) pv.destroy();
    const box = canvas.getBoundingClientRect();
    if (box.width < 120 || box.height < 120) { drawPreviewSoon(); return; }
    const scale = Math.max(0.1, Math.min(1.25, (box.width - 80) / draft.w, (box.height - 90) / draft.h));
    wrap.style.width = `${draft.w * scale}px`;
    wrap.style.height = `${draft.h * scale}px`;
    pv = preview(wrap, draft, { maxW: draft.w * scale, maxH: draft.h * scale, interactive: true, apiOverride: studioApi });
    pv.el.style.transform = `translate(-50%, -50%) scale(${scale})`;
    pv.el.style.left = '50%'; pv.el.style.top = '50%'; pv.el.style.position = 'absolute';
    $('.pv-size', root).textContent = `${draft.w} × ${draft.h}px${scale < 0.999 ? ` · ${Math.round(scale * 100)}%` : ''}`;
  }
  const drawPreviewSoon = debounce(drawPreview, 120);
  const ro = new ResizeObserver(() => drawPreviewSoon());
  ro.observe(canvas);

  // ---------- live sync to desktop ----------
  const queueSync = debounce(() => {
    if (mode.kind !== 'instance' || !liveSync) return;
    api().updateWidget(mode.id, { name: draft.name, props: draft.props, style: draft.style, w: draft.w, h: draft.h, layer: draft.layer, opacity: draft.opacity });
  }, 300);
  const changed = (redraw = true) => { if (redraw) drawPreviewSoon(); queueSync(); };

  // ---------- right: inspector ----------
  function field(label, control, { hint, inline, out } = {}) {
    const f = h(`<div class="field ${inline ? 'inline' : ''}"><div class="flabel"><span>${esc(label)}</span>${out != null ? `<output>${esc(out)}</output>` : ''}</div></div>`);
    f.appendChild(control);
    if (hint) f.appendChild(h(`<div class="hint">${esc(hint)}</div>`));
    return f;
  }
  const sw = (checked, onChange) => {
    const el = h(`<label class="switch"><input type="checkbox" ${checked ? 'checked' : ''}><span></span></label>`);
    el.querySelector('input').onchange = (e) => onChange(e.target.checked);
    return el;
  };
  const range = (val, min, max, step, onInput, fmt = (v) => v) => {
    const el = h(`<input type="range" min="${min}" max="${max}" step="${step}" value="${val}">`);
    const paint = () => el.style.setProperty('--p', `${((el.value - min) / (max - min)) * 100}%`);
    paint();
    el.oninput = () => { paint(); const o = el.closest('.field')?.querySelector('output'); if (o) o.textContent = fmt(Number(el.value)); onInput(Number(el.value)); };
    return el;
  };
  const colorCtl = (val, onChange) => {
    const el = h(`<div class="color-row"><input type="color" value="${val}"><input class="input" value="${val}" maxlength="7"></div>`);
    const [c, t] = el.querySelectorAll('input');
    c.oninput = () => { t.value = c.value; onChange(c.value); };
    t.onchange = () => { if (/^#[0-9a-f]{6}$/i.test(t.value)) { c.value = t.value; onChange(t.value); } else t.value = c.value; };
    return el;
  };
  const seg = (options, val, onChange) => {
    const el = h(`<div class="seg">${options.map(([v, l]) => `<button data-v="${v}" class="${String(v) === String(val) ? 'active' : ''}">${esc(l)}</button>`).join('')}</div>`);
    el.querySelectorAll('button').forEach(b => b.onclick = () => { el.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b)); onChange(b.dataset.v); });
    return el;
  };

  function schemaControl(f) {
    const t = getType(draft.type);
    const val = draft.props[f.key] ?? t.defaults[f.key];
    const set = (v, redraw = true) => { draft.props[f.key] = v; changed(redraw); };
    switch (f.type) {
      case 'toggle': return field(f.label, sw(!!val, set), { inline: true, hint: f.hint });
      case 'number': return field(f.label, range(Number(val), f.min, f.max, f.step || 1, (v) => set(v)), { out: val, hint: f.hint });
      case 'select': { return field(f.label, f.options.length <= 3 ? seg(f.options, val, set) : (() => { const s = h(`<select class="input">${f.options.map(([v, l]) => `<option value="${v}" ${v === val ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`); s.onchange = () => set(s.value); return s; })(), { hint: f.hint }); }
      case 'datetime': { const i = h(`<input type="datetime-local" class="input" value="${esc(val)}">`); i.onchange = () => set(i.value); return field(f.label, i, { hint: f.hint }); }
      case 'textarea':
      case 'code': {
        const ta = h(`<textarea class="input ${f.type === 'code' ? 'code' : ''}" rows="${f.rows || 4}" spellcheck="false"></textarea>`);
        ta.value = val ?? '';
        ta.oninput = debounce(() => set(ta.value), f.type === 'code' ? 500 : 250);
        if (f.type === 'code') ta.onkeydown = (e) => { if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); } };
        return field(f.label, ta, { hint: f.hint });
      }
      case 'items': return field(f.label, itemsEditor(f, Array.isArray(val) ? val : [], set), { hint: f.hint });
      default: { const i = h(`<input class="input" placeholder="${esc(f.placeholder || '')}">`); i.value = val ?? ''; i.oninput = debounce(() => set(i.value), 300); return field(f.label, i, { hint: f.hint }); }
    }
  }

  function itemsEditor(f, items, set) {
    const box = h('<div class="items-editor"></div>');
    const list = items.map(x => ({ ...x }));
    const commit = () => set(list.map(x => ({ ...x })));
    const draw = () => {
      box.innerHTML = '';
      list.forEach((it, i) => {
        const row = h('<div class="item-row"></div>');
        f.fields.forEach(sub => {
          if (sub.type === 'toggle') { row.appendChild(sw(!!it[sub.key], (v) => { it[sub.key] = v; commit(); })); return; }
          const inp = h(`<input class="input" placeholder="${esc(sub.label)}" title="${esc(sub.label)}" ${sub.width ? `style="width:${sub.width}px;flex:none"` : ''}>`);
          inp.value = it[sub.key] ?? '';
          inp.oninput = debounce(() => { it[sub.key] = inp.value; commit(); }, 300);
          row.appendChild(inp);
        });
        const del = h(`<button class="icon-btn danger" title="Remove">${SVG.trash}</button>`);
        del.onclick = () => { list.splice(i, 1); commit(); draw(); };
        row.appendChild(del);
        box.appendChild(row);
      });
      const add = h(`<button class="btn sm">${SVG.plus} Add ${f.fields[0].key === 'icon' ? 'shortcut' : 'item'}</button>`);
      add.onclick = () => { const blank = {}; f.fields.forEach(s => { blank[s.key] = s.type === 'toggle' ? false : ''; }); list.push(blank); commit(); draw(); box.querySelector('.item-row:last-of-type input')?.focus(); };
      box.appendChild(add);
    };
    draw();
    return box;
  }

  function drawInspector() {
    const ins = $('.inspector', root);
    ins.innerHTML = '';
    $$('.tabs button', root).forEach(b => b.classList.toggle('active', b.dataset.t === tab));
    const t = getType(draft.type);

    if (tab === 'content') {
      ins.appendChild(h(`<div class="field"><div class="hint" style="font-size:12px;color:var(--muted)">${iconSvg(t.icon)} <b style="color:var(--text)">${t.name}</b> — ${esc(t.description)}</div></div>`));
      if (!t.schema.length) ins.appendChild(h('<div class="hint" style="color:var(--muted)">This widget has no content options – style it in the next tab.</div>'));
      t.schema.forEach(f => ins.appendChild(schemaControl(f)));
    }

    if (tab === 'style') {
      const st = draft.style;
      const eff = resolveStyle(st, app.state.activeTheme);
      const setS = (k, v) => { st[k] = v; changed(); };
      const themeSel = h(`<select class="input"><option value="inherit">Follow app theme (${esc(eff.theme.name)})</option>${THEMES.map(th => `<option value="${th.id}" ${st.theme === th.id ? 'selected' : ''}>${esc(th.name)}</option>`).join('')}</select>`);
      themeSel.onchange = () => { st.theme = themeSel.value; ['accent', 'accent2', 'bg', 'text', 'muted'].forEach(k => delete st[k]); changed(); drawInspector(); };
      ins.appendChild(field('Theme', themeSel));
      const swatches = h(`<div class="swatches">${THEMES.map(th => `<button style="background:linear-gradient(135deg,${th.accent},${th.accent2})" data-a="${th.accent}" data-b="${th.accent2}" title="${esc(th.name)}"></button>`).join('')}</div>`);
      swatches.querySelectorAll('button').forEach(b => b.onclick = () => { st.accent = b.dataset.a; st.accent2 = b.dataset.b; changed(); drawInspector(); });
      ins.appendChild(field('Quick accents', swatches));
      ins.appendChild(field('Accent', colorCtl(eff.accent, (v) => setS('accent', v))));
      ins.appendChild(field('Secondary accent', colorCtl(eff.accent2, (v) => setS('accent2', v))));
      ins.appendChild(field('Background', colorCtl(eff.bg, (v) => setS('bg', v))));
      ins.appendChild(field('Background opacity', range(eff.bgOpacity, 0, 1, 0.01, (v) => setS('bgOpacity', v), (v) => `${Math.round(v * 100)}%`), { out: `${Math.round(eff.bgOpacity * 100)}%`, hint: '0% gives a fully transparent, text-only widget.' }));
      ins.appendChild(field('Text colour', colorCtl(eff.text, (v) => setS('text', v))));
      ins.appendChild(field('Secondary text', colorCtl(eff.muted, (v) => setS('muted', v))));
      ins.appendChild(field('Corner radius', range(eff.radius, 0, 60, 1, (v) => setS('radius', v), (v) => `${v}px`), { out: `${eff.radius}px` }));
      ins.appendChild(field('Font', seg([['sora', 'Sora'], ['segoe', 'Segoe'], ['mono', 'Mono'], ['serif', 'Serif']], eff.font, (v) => setS('font', v))));
      ins.appendChild(field('Border', sw(eff.showBorder, (v) => setS('showBorder', v)), { inline: true }));
      ins.appendChild(field('Inner glow', sw(eff.glow, (v) => setS('glow', v)), { inline: true }));
      ins.appendChild(field('Gradient tint', sw(eff.gradientBg, (v) => setS('gradientBg', v)), { inline: true }));
      const clear = h(`<button class="btn sm ghost">${SVG.reset} Clear style overrides</button>`);
      clear.onclick = () => { draft.style = {}; changed(); drawInspector(); };
      ins.appendChild(clear);
    }

    if (tab === 'layout') {
      const sizeChange = () => { drawPreviewSoon(); queueSync(); };
      ins.appendChild(field('Width', range(draft.w, 120, 900, 10, (v) => { draft.w = v; sizeChange(); }, (v) => `${v}px`), { out: `${draft.w}px` }));
      ins.appendChild(field('Height', range(draft.h, 80, 700, 10, (v) => { draft.h = v; sizeChange(); }, (v) => `${v}px`), { out: `${draft.h}px` }));
      const presets = h(`<div class="row">${[['Default', t.size.w, t.size.h], ['Compact', Math.round(t.size.w * 0.8 / 10) * 10, Math.round(t.size.h * 0.8 / 10) * 10], ['Large', Math.round(t.size.w * 1.3 / 10) * 10, Math.round(t.size.h * 1.3 / 10) * 10]].map(([l, w, hh]) => `<button class="btn sm" data-w="${w}" data-h="${hh}">${l}</button>`).join('')}</div>`);
      presets.querySelectorAll('button').forEach(b => b.onclick = () => { draft.w = Number(b.dataset.w); draft.h = Number(b.dataset.h); sizeChange(); drawInspector(); });
      ins.appendChild(field('Size presets', presets, { hint: 'Text and graphics scale automatically with the widget size.' }));
      ins.appendChild(field('Desktop layer', seg([['bottom', 'On desktop'], ['normal', 'Normal'], ['top', 'On top']], draft.layer || 'bottom', (v) => { draft.layer = v; queueSync(); }), { hint: '“On desktop” keeps the widget behind your app windows.' }));
      ins.appendChild(field('Window opacity', range(draft.opacity ?? 1, 0.2, 1, 0.05, (v) => { draft.opacity = v; queueSync(); }, (v) => `${Math.round(v * 100)}%`), { out: `${Math.round((draft.opacity ?? 1) * 100)}%` }));
    }
  }

  // ---------- header / footer ----------
  function drawBar() {
    const name = $('.name-input', root);
    name.value = draft.name;
    name.oninput = () => { draft.name = name.value || 'Widget'; queueSync(); };
    const badge = $('.editing-badge', root);
    badge.textContent = mode.kind === 'instance' ? '● Editing desktop widget' : mode.kind === 'template' ? 'Template' : 'New widget';
    $$('.walls button', root).forEach(b => { b.classList.toggle('active', b.dataset.w === wall); b.onclick = () => { wall = b.dataset.w; drawBar(); }; });
    canvas.className = `canvas stage-canvas wall-${wall}`;
    const prim = $('[data-a=primary]', root);
    prim.innerHTML = mode.kind === 'instance' ? `${SVG.save} Apply changes` : mode.kind === 'template' ? `${SVG.save} Update template` : `${SVG.rocket} Add to desktop`;
    $('[data-a=new]', root).style.display = mode.kind === 'new' ? 'none' : '';
    $('.sync-ctl', root).style.display = mode.kind === 'instance' ? '' : 'none';
    $('.sync', root).checked = liveSync;
  }

  const spec = () => ({ type: draft.type, name: draft.name, props: clone(draft.props), style: clone(draft.style), w: draft.w, h: draft.h, layer: draft.layer, opacity: draft.opacity });

  $('.sync', root).onchange = (e) => { liveSync = e.target.checked; if (liveSync) queueSync(); };
  $('[data-a=primary]', root).onclick = async () => {
    if (mode.kind === 'instance') {
      if (!app.state.widgets.some(w => w.id === mode.id)) { toast('That widget was removed – adding it as new'); mode = { kind: 'new' }; }
      else { await api().updateWidget(mode.id, spec()); toast('Desktop widget updated'); return; }
    }
    if (mode.kind === 'template') {
      await api().saveTemplate({ id: mode.id, ...spec() });
      toast('Template updated'); return;
    }
    const inst = await api().createWidget(spec());
    mode = { kind: 'instance', id: inst.id };
    toast(`“${inst.name}” launched on your desktop`);
    drawBar(); drawTypes();
  };
  $('[data-a=new]', root).onclick = async () => { const inst = await api().createWidget({ ...spec(), name: draft.name }); toast(`“${inst.name}” added to your desktop`); };
  $('[data-a=template]', root).onclick = async () => {
    const tpl = await api().saveTemplate({ ...spec(), id: mode.kind === 'template' ? mode.id : undefined });
    if (mode.kind !== 'instance') mode = { kind: 'template', id: tpl.id };
    toast(`Template “${tpl.name}” saved to your library`);
    drawBar(); drawTypes();
  };
  $('[data-a=reset]', root).onclick = () => {
    const t = getType(draft.type);
    draft.props = clone(t.defaults); draft.style = {}; draft.w = t.size.w; draft.h = t.size.h;
    changed(); drawInspector();
    toast('Reset to defaults');
  };
  $$('.tabs button', root).forEach(b => b.onclick = () => { tab = b.dataset.t; drawInspector(); });

  function refreshAll() { drawTypes(); drawBar(); drawInspector(); drawPreview(); }
  requestAnimationFrame(refreshAll);

  // Re-render the preview if the global theme changes; drop out of instance mode if it gets deleted elsewhere
  let theme = app.state.activeTheme;
  let tplCount = app.state.templates.length;
  const unsub = onState((s) => {
    if (s.activeTheme !== theme) { theme = s.activeTheme; drawPreviewSoon(); if (tab === 'style') drawInspector(); }
    if (s.templates.length !== tplCount) { tplCount = s.templates.length; drawTypes(); }
    if (mode.kind === 'instance') {
      const inst = s.widgets.find(w => w.id === mode.id);
      if (!inst) { mode = { kind: 'new' }; drawBar(); return; }
      // Keep text typed directly into a desktop note / checklist from being overwritten by the studio draft
      const live = {};
      ['text', 'items'].forEach(k => { if (k in (inst.props || {}) && JSON.stringify(inst.props[k]) !== JSON.stringify(draft.props[k])) live[k] = clone(inst.props[k]); });
      if (Object.keys(live).length) { Object.assign(draft.props, live); drawPreviewSoon(); if (tab === 'content' && !root.contains(document.activeElement)) drawInspector(); }
    }
  });

  return () => { unsub(); ro.disconnect(); if (pv) pv.destroy(); };
}
