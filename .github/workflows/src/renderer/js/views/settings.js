// Settings – startup, widget behaviour, hotkey and data management
import { app, api, onState, h, $, esc, SVG, toast, confirmDialog } from '../core.js';

function prettyAccel(a) { return String(a || '').replace('CommandOrControl', 'Ctrl').replace(/\+/g, ' + '); }

export function render(root) {
  const s = () => app.state.settings;
  const set = async (patch, msg) => { await api().setSettings(patch); if (msg) toast(msg); };

  root.innerHTML = `
    <div class="view-head"><div><h1><span class="h-grad">Settings</span></h1><p>Tune how WidgetVerse starts, behaves and stores your layouts.</p></div></div>
    <div class="settings-grid">
      <div class="panel">
        <div class="panel-title"><span>General</span></div>
        <div class="set-row"><div class="lbl"><b>Launch at Windows startup</b><small>Start WidgetVerse quietly in the tray when you sign in.</small></div><div class="ctl"><label class="switch"><input type="checkbox" data-s="launchAtStartup"><span></span></label></div></div>
        <div class="set-row"><div class="lbl"><b>Start minimized</b><small>Open straight to the tray – widgets still appear.</small></div><div class="ctl"><label class="switch"><input type="checkbox" data-s="startMinimized"><span></span></label></div></div>
        <div class="set-row"><div class="lbl"><b>Close to tray</b><small>Closing this window keeps widgets running. Turn off to quit on close.</small></div><div class="ctl"><label class="switch"><input type="checkbox" data-s="closeToTray"><span></span></label></div></div>
        <div class="set-row"><div class="lbl"><b>Interface animations</b><small>Motion, transitions and ambient glow in the studio.</small></div><div class="ctl"><label class="switch"><input type="checkbox" data-s="animations"><span></span></label></div></div>
      </div>

      <div class="panel">
        <div class="panel-title"><span>Desktop widgets</span></div>
        <div class="set-row"><div class="lbl"><b>Show widgets on launch</b><small>Restore all visible widgets when WidgetVerse starts.</small></div><div class="ctl"><label class="switch"><input type="checkbox" data-s="showWidgetsOnStart"><span></span></label></div></div>
        <div class="set-row"><div class="lbl"><b>Default layer for new widgets</b><small>“On desktop” sits behind your windows like a wallpaper layer.</small></div><div class="ctl"><select class="input" data-s="defaultLayer"><option value="bottom">On desktop</option><option value="normal">Normal</option><option value="top">Always on top</option></select></div></div>
        <div class="set-row"><div class="lbl"><b>Snap to grid</b><small>Align widgets neatly when you drop them.</small></div><div class="ctl"><select class="input" data-s="gridSize" style="width:90px"><option value="5">5 px</option><option value="10">10 px</option><option value="20">20 px</option><option value="40">40 px</option></select><label class="switch"><input type="checkbox" data-s="snapToGrid"><span></span></label></div></div>
        <div class="set-row"><div class="lbl"><b>System stats refresh</b><small>How often CPU, memory and network are sampled.</small></div><div class="ctl"><select class="input" data-s="updateInterval"><option value="1000">Every 1 second</option><option value="1500">Every 1.5 seconds</option><option value="3000">Every 3 seconds</option><option value="5000">Every 5 seconds (battery saver)</option></select></div></div>
        <div class="set-row"><div class="lbl"><b>Show / hide all widgets hotkey</b><small>Click, then press a new key combination. Esc cancels.</small></div><div class="ctl"><button class="kbd" id="hotkey"></button></div></div>
      </div>

      <div class="panel">
        <div class="panel-title"><span>Layouts &amp; data</span></div>
        <div class="set-row"><div class="lbl"><b>Export layout</b><small>Save all widgets, templates and theme to a .json file.</small></div><div class="ctl"><button class="btn sm" data-a="export">${SVG.download} Export</button></div></div>
        <div class="set-row"><div class="lbl"><b>Import layout</b><small>Replace the current desktop with a saved layout.</small></div><div class="ctl"><button class="btn sm" data-a="import">${SVG.upload} Import</button></div></div>
        <div class="set-row"><div class="lbl"><b>Open data folder</b><small>Where WidgetVerse keeps widgetverse-data.json.</small></div><div class="ctl"><button class="btn sm" data-a="folder">${SVG.folder} Open</button></div></div>
        <div class="set-row"><div class="lbl"><b>Reset WidgetVerse</b><small>Remove every widget and template and restore default settings.</small></div><div class="ctl"><button class="btn sm danger" data-a="reset">${SVG.reset} Reset all</button></div></div>
      </div>

      <div class="panel glass-glow">
        <div class="about"><img src="../assets/logo.png" alt="WidgetVerse logo">
          <div><b class="h-grad">WidgetVerse</b><p>Projectverse Desktop Widget Studio · version <span id="ver"></span><br>Built with Electron. Weather by Open-Meteo.</p></div></div>
        <div class="set-row" style="margin-top:10px"><div class="lbl"><b>Tips</b><small>Drag any widget to move it · right-click a widget for options · locked widgets show a padlock on hover · if a widget is click-through, turn it off from the tray icon or here in My Widgets.</small></div></div>
        <div class="row" style="margin-top:10px"><span class="spacer"></span><button class="btn sm ghost" data-a="quit">Quit WidgetVerse</button></div>
      </div>
    </div>`;

  function fill() {
    root.querySelectorAll('[data-s]').forEach(el => {
      const v = s()[el.dataset.s];
      if (el.type === 'checkbox') el.checked = !!v; else el.value = String(v);
    });
    $('#hotkey', root).textContent = prettyAccel(s().toggleShortcut) || 'Not set';
    $('#ver', root).textContent = app.state.appVersion || '1.0.0';
  }
  fill();

  root.querySelectorAll('[data-s]').forEach(el => el.addEventListener('change', () => {
    const k = el.dataset.s;
    const v = el.type === 'checkbox' ? el.checked : (/^\d+$/.test(el.value) ? Number(el.value) : el.value);
    set({ [k]: v }, 'Setting saved');
  }));

  // ---- hotkey recorder
  const hk = $('#hotkey', root);
  let recording = false;
  const keyName = (e) => {
    if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3);
    if (/^Digit\d$/.test(e.code)) return e.code.slice(5);
    if (/^F\d{1,2}$/.test(e.key)) return e.key;
    return { Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Backquote: '`' }[e.code] || null;
  };
  const onKey = (e) => {
    if (!recording) return;
    e.preventDefault();
    if (e.key === 'Escape') { stop(); return; }
    const k = keyName(e);
    if (!k) return;
    const mods = [e.ctrlKey && 'CommandOrControl', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
    if (!mods.length) { toast('Use at least one modifier (Ctrl, Alt or Shift)', 'err'); return; }
    const accel = [...mods, k].join('+');
    stop();
    set({ toggleShortcut: accel }, `Hotkey set to ${prettyAccel(accel)}`);
  };
  const stop = () => { recording = false; hk.classList.remove('recording'); fill(); };
  hk.onclick = () => { recording = true; hk.classList.add('recording'); hk.textContent = 'Press keys…'; };
  window.addEventListener('keydown', onKey, true);

  // ---- data actions
  $('[data-a=export]', root).onclick = async () => { if (await api().exportData()) toast('Layout exported'); };
  $('[data-a=import]', root).onclick = async () => {
    const r = await api().importData();
    if (r.ok) toast(`Imported ${r.count} widgets`); else if (r.error) toast(r.error, 'err');
  };
  $('[data-a=folder]', root).onclick = () => api().openDataFolder();
  $('[data-a=reset]', root).onclick = async () => {
    if (await confirmDialog({ title: 'Reset WidgetVerse?', message: 'All widgets and templates will be removed and settings restored to defaults. This cannot be undone – export your layout first if you want a backup.', confirm: 'Reset everything', danger: true })) {
      await api().resetData(); toast('WidgetVerse has been reset');
    }
  };
  $('[data-a=quit]', root).onclick = () => api().quit();

  const unsub = onState(() => { if (!recording) fill(); });
  return () => { unsub(); window.removeEventListener('keydown', onKey, true); };
}
