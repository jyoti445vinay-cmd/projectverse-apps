// My Widgets – manage every widget instance living on the desktop
import { app, api, onState, h, $, esc, SVG, toast, preview, confirmDialog, relTime } from '../core.js';
import { getType, iconSvg } from '../../../shared/widget-types.js';

// Signature of what the list shows (positions and opacity excluded so dragging/sliding doesn't re-render)
const sig = (s) => JSON.stringify([s.activeTheme, s.widgets.map(w => [w.id, w.name, w.type, w.visible, w.locked, w.clickThrough, w.layer, w.props, w.style, w.w, w.h])]);

export function render(root) {
  root.innerHTML = `
    <div class="view-head">
      <div><h1><span class="h-grad">My Widgets</span></h1><p>Everything you’ve placed on the desktop. Toggle visibility, lock positions, change layers or jump into the studio.</p></div>
      <div class="row">
        <button class="btn" data-bulk="unlock">${SVG.unlock} Unlock all</button>
        <button class="btn" data-bulk="lock">${SVG.lock} Lock all</button>
        <button class="btn primary" data-go="library">${SVG.plus} New widget</button>
      </div>
    </div>
    <div class="mw-toolbar">
      <div class="chips"><button class="chip active" data-f="all">All</button><button class="chip" data-f="live">Live</button><button class="chip" data-f="hidden">Hidden</button></div>
      <span class="spacer"></span>
      <span class="tag" id="mw-summary"></span>
    </div>
    <div class="mw-list"></div>`;

  let filter = 'all';
  const previews = [];
  $('[data-go=library]', root).onclick = () => app.navigate('library');
  root.querySelectorAll('[data-bulk]').forEach(b => b.onclick = async () => {
    const lock = b.dataset.bulk === 'lock';
    await api().bulkUpdate({ locked: lock });
    toast(lock ? 'All widgets locked in place' : 'All widgets unlocked');
  });
  root.querySelectorAll('[data-f]').forEach(c => c.onclick = () => {
    filter = c.dataset.f;
    root.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('active', x === c));
    draw(app.state);
  });

  function row(w, i) {
    const t = getType(w.type);
    const el = h(`<div class="mw-item ${w.visible ? '' : 'off'}" style="animation-delay:${i * 35}ms">
      <div class="mw-thumb"></div>
      <div class="mw-name">
        <b>${esc(w.name)}</b>
        <div class="row" style="gap:6px">${w.visible ? '<span class="tag live">Live</span>' : '<span class="tag">Hidden</span>'}<span class="tag">${iconSvg(t ? t.icon : 'grid')}${esc(t ? t.name : w.type)}</span></div>
        <small>${w.w}×${w.h} @ ${Math.round(w.x)},${Math.round(w.y)}${w.createdAt ? ' · ' + relTime(w.createdAt) : ''}</small>
      </div>
      <div class="mw-controls">
        <label class="mw-ctl"><span class="switch"><input type="checkbox" data-k="visible" ${w.visible ? 'checked' : ''}><span></span></span>Visible</label>
        <label class="mw-ctl"><span class="switch"><input type="checkbox" data-k="locked" ${w.locked ? 'checked' : ''}><span></span></span>Locked</label>
        <label class="mw-ctl" title="Mouse clicks pass through to the desktop"><span class="switch"><input type="checkbox" data-k="clickThrough" ${w.clickThrough ? 'checked' : ''}><span></span></span>Click-through</label>
        <div class="op"><span>Opacity <b class="opv">${Math.round((w.opacity ?? 1) * 100)}%</b></span><input type="range" min="0.2" max="1" step="0.05" value="${w.opacity ?? 1}"></div>
        <div class="seg">${[['bottom', 'On desktop'], ['normal', 'Normal'], ['top', 'Always on top']].map(([v, l]) => `<button data-layer="${v}" class="${(w.layer || 'bottom') === v ? 'active' : ''}">${l}</button>`).join('')}</div>
      </div>
      <div class="mw-actions">
        <button class="icon-btn" data-a="edit" title="Edit in Studio">${SVG.edit}</button>
        <button class="icon-btn" data-a="dup" title="Duplicate">${SVG.copy}</button>
        <button class="icon-btn danger" data-a="del" title="Remove">${SVG.trash}</button>
      </div></div>`);

    el.querySelectorAll('input[data-k]').forEach(inp => inp.onchange = () => api().updateWidget(w.id, { [inp.dataset.k]: inp.checked }));
    const rng = el.querySelector('input[type=range]');
    const paint = () => rng.style.setProperty('--p', `${((rng.value - 0.2) / 0.8) * 100}%`);
    paint();
    rng.oninput = () => { paint(); el.querySelector('.opv').textContent = `${Math.round(rng.value * 100)}%`; api().updateWidget(w.id, { opacity: Number(rng.value) }); };
    el.querySelectorAll('[data-layer]').forEach(b => b.onclick = () => api().updateWidget(w.id, { layer: b.dataset.layer }));
    el.querySelector('[data-a=edit]').onclick = () => app.navigate('studio', { instanceId: w.id });
    el.querySelector('[data-a=dup]').onclick = async () => { await api().duplicateWidget(w.id); toast(`Duplicated “${w.name}”`); };
    el.querySelector('[data-a=del]').onclick = async () => {
      if (await confirmDialog({ title: 'Remove widget?', message: `“${w.name}” will be closed and removed from your desktop.`, confirm: 'Remove', danger: true })) {
        await api().removeWidget(w.id); toast('Widget removed');
      }
    };
    return el;
  }

  function draw(s) {
    previews.splice(0).forEach(p => p.destroy());
    const list = $('.mw-list', root);
    const items = s.widgets.filter(w => filter === 'all' || (filter === 'live' ? w.visible : !w.visible));
    const live = s.widgets.filter(w => w.visible).length;
    $('#mw-summary', root).textContent = `${live} live · ${s.widgets.length - live} hidden`;
    list.innerHTML = '';
    if (!items.length) {
      list.innerHTML = `<div class="panel empty">${iconSvg('grid')}<h3>${s.widgets.length ? 'Nothing in this filter' : 'No widgets yet'}</h3><p>${s.widgets.length ? 'Try another filter.' : 'Add one from the Widget Library or design it in the Studio.'}</p></div>`;
      return;
    }
    const rows = items.map((w, i) => { const el = row(w, i); list.appendChild(el); return [el, w]; });
    requestAnimationFrame(() => rows.forEach(([el, w]) => previews.push(preview(el.querySelector('.mw-thumb'), w, { maxW: 136, maxH: 84 }))));
  }

  draw(app.state);
  let last = sig(app.state);
  const unsub = onState((s) => { const n = sig(s); if (n !== last) { last = n; draw(s); } });
  return () => { unsub(); previews.forEach(p => p.destroy()); };
}
