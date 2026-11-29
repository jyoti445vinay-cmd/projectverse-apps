// Widget Library – browse every widget type (with live previews) and your saved templates
import { app, api, onState, h, $, esc, SVG, toast, preview, specFor, confirmDialog } from '../core.js';
import { WIDGET_TYPES, CATEGORIES, iconSvg, getType } from '../../../shared/widget-types.js';

let filter = 'All';
let query = '';

export function render(root) {
  root.innerHTML = `
    <div class="view-head">
      <div><h1><span class="h-grad">Widget Library</span></h1><p>Live, working widgets. Drop one straight onto your desktop, or open it in the studio to make it yours.</p></div>
    </div>
    <div class="lib-toolbar">
      <div class="chips">${['All', ...CATEGORIES].map(c => `<button class="chip ${c === filter ? 'active' : ''}" data-c="${c}">${c}</button>`).join('')}</div>
      <label class="search">${SVG.search}<input class="input" placeholder="Search widgets…" value="${esc(query)}"></label>
    </div>
    <div class="lib-grid" id="lib-grid"></div>
    <div id="tpl-wrap"></div>`;

  const previews = [];
  const clearPreviews = () => { previews.splice(0).forEach(p => p.destroy()); };

  async function addToDesktop(spec) {
    const inst = await api().createWidget(spec);
    toast(`“${inst.name}” is now on your desktop`);
  }

  function card(spec, { title, desc, cat, tpl } = {}) {
    const t = getType(spec.type);
    const el = h(`<article class="lib-card">
      <div class="lib-stage"></div>
      <div class="lib-info">
        <div class="row"><b>${esc(title)}</b><span class="spacer"></span><span class="tag">${iconSvg(t ? t.icon : 'grid')}${esc(cat)}</span></div>
        <p>${esc(desc)}</p>
        <div class="lib-actions">
          <button class="btn primary sm" data-a="add">${SVG.plus} Add to desktop</button>
          <button class="btn sm" data-a="edit">${SVG.wand} Customize</button>
          ${tpl ? `<button class="icon-btn danger" data-a="del" title="Delete template">${SVG.trash}</button>` : ''}
        </div>
      </div></article>`);
    el.querySelector('[data-a=add]').onclick = () => addToDesktop({ ...spec, templateId: tpl ? tpl.id : null });
    el.querySelector('[data-a=edit]').onclick = () => app.navigate('studio', tpl ? { templateId: tpl.id } : { type: spec.type });
    const del = el.querySelector('[data-a=del]');
    if (del) del.onclick = async () => {
      if (await confirmDialog({ title: 'Delete template?', message: `“${tpl.name}” will be removed from your library. Widgets already on the desktop stay.`, confirm: 'Delete', danger: true })) {
        await api().removeTemplate(tpl.id); toast('Template deleted');
      }
    };
    return el;
  }

  function draw() {
    clearPreviews();
    const grid = $('#lib-grid', root);
    grid.innerHTML = '';
    const q = query.toLowerCase();
    const types = WIDGET_TYPES.filter(t => (filter === 'All' || t.category === filter) && (!q || `${t.name} ${t.description} ${t.category}`.toLowerCase().includes(q)));
    const cards = types.map((t, i) => {
      const el = card(specFor(t.id), { title: t.name, desc: t.description, cat: t.category });
      el.style.animationDelay = `${i * 40}ms`;
      grid.appendChild(el);
      return [el, specFor(t.id)];
    });
    if (!types.length) grid.innerHTML = `<div class="empty" style="grid-column:1/-1">${iconSvg('grid')}<h3>No widgets match “${esc(query)}”</h3></div>`;

    const tpls = (app.state.templates || []).filter(t => !q || t.name.toLowerCase().includes(q));
    const wrap = $('#tpl-wrap', root);
    wrap.innerHTML = '';
    if (tpls.length && (filter === 'All' || filter === 'Custom')) {
      wrap.appendChild(h(`<div class="section-label">My templates · ${tpls.length}</div>`));
      const g2 = h('<div class="lib-grid"></div>');
      wrap.appendChild(g2);
      tpls.forEach((tpl, i) => {
        const spec = { type: tpl.type, name: tpl.name, props: tpl.props, style: tpl.style, w: tpl.w, h: tpl.h };
        const t = getType(tpl.type);
        const el = card(spec, { title: tpl.name, desc: `Custom ${t ? t.name : tpl.type} template from Widget Studio.`, cat: 'Template', tpl });
        el.style.animationDelay = `${i * 40}ms`;
        g2.appendChild(el);
        cards.push([el, spec]);
      });
    }
    requestAnimationFrame(() => cards.forEach(([el, spec]) => previews.push(preview(el.querySelector('.lib-stage'), spec, { maxW: el.querySelector('.lib-stage').clientWidth - 40, maxH: 168 }))));
  }

  root.querySelectorAll('.chip').forEach(c => c.onclick = () => {
    filter = c.dataset.c;
    root.querySelectorAll('.chip').forEach(x => x.classList.toggle('active', x === c));
    draw();
  });
  let qt;
  $('.search input', root).addEventListener('input', (e) => { clearTimeout(qt); qt = setTimeout(() => { query = e.target.value.trim(); draw(); }, 180); });

  draw();
  // Redraw when templates or theme change
  let sig = JSON.stringify([app.state.templates, app.state.activeTheme]);
  const unsub = onState((s) => { const n = JSON.stringify([s.templates, s.activeTheme]); if (n !== sig) { sig = n; draw(); } });
  return () => { unsub(); clearPreviews(); };
}
