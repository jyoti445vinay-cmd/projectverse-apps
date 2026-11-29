// WidgetVerse – theme presets. A theme styles both the studio app and every desktop widget
// (individual widgets can still override any colour in Widget Studio).
export const THEMES = [
  {
    id: 'aurora', name: 'Aurora', tagline: 'Cyan to violet northern lights',
    accent: '#4ef0ff', accent2: '#8b5cff', accent3: '#ff4fd8',
    bg: '#0b0d1c', bgOpacity: 0.78, text: '#eef0ff', muted: '#8f94c4', border: '#ffffff'
  },
  {
    id: 'nebula', name: 'Nebula', tagline: 'Deep space magenta haze',
    accent: '#ff5fd2', accent2: '#7a5cff', accent3: '#ffb86b',
    bg: '#140a1f', bgOpacity: 0.8, text: '#fff0fb', muted: '#b38fbf', border: '#ffffff'
  },
  {
    id: 'solar', name: 'Solar Flare', tagline: 'Molten amber and ember red',
    accent: '#ffb547', accent2: '#ff5a3c', accent3: '#ffe27a',
    bg: '#1a0d07', bgOpacity: 0.8, text: '#fff5ea', muted: '#c49a7f', border: '#ffffff'
  },
  {
    id: 'glacier', name: 'Glacier', tagline: 'Icy blues over midnight',
    accent: '#7fd4ff', accent2: '#4d7cff', accent3: '#c4f1ff',
    bg: '#07121f', bgOpacity: 0.76, text: '#eaf6ff', muted: '#86a3bd', border: '#ffffff'
  },
  {
    id: 'matrix', name: 'Terminal', tagline: 'Phosphor green on black',
    accent: '#3dff8c', accent2: '#00b86b', accent3: '#c6ff5e',
    bg: '#030a06', bgOpacity: 0.85, text: '#dcffe9', muted: '#6fa585', border: '#3dff8c'
  },
  {
    id: 'sakura', name: 'Sakura', tagline: 'Soft blossom pinks at dusk',
    accent: '#ff9ec7', accent2: '#c38bff', accent3: '#ffd6e7',
    bg: '#1c1018', bgOpacity: 0.76, text: '#fff2f8', muted: '#c79fb4', border: '#ffffff'
  },
  {
    id: 'mono', name: 'Mono Glass', tagline: 'Pure graphite minimalism',
    accent: '#ffffff', accent2: '#9aa0b4', accent3: '#d8dbe6',
    bg: '#101114', bgOpacity: 0.7, text: '#f4f5f8', muted: '#8a8d99', border: '#ffffff'
  },
  {
    id: 'oceanic', name: 'Oceanic', tagline: 'Teal currents and coral',
    accent: '#2ee6c5', accent2: '#2b8cff', accent3: '#ff7a8a',
    bg: '#04141a', bgOpacity: 0.8, text: '#e6fffb', muted: '#7fb0ab', border: '#ffffff'
  }
];

export const getTheme = (id) => THEMES.find(t => t.id === id) || THEMES[0];

export const FONTS = {
  sora: "'Sora', 'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif",
  segoe: "'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif",
  mono: "'JetBrains Mono', 'Cascadia Code', Consolas, monospace",
  serif: "Georgia, 'Times New Roman', serif"
};

export function hexToRgb(hex) {
  const h = String(hex || '#000').replace('#', '');
  const v = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(v, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgba = (hex, a) => `rgba(${hexToRgb(hex).join(',')},${a})`;

// Merge theme defaults with a widget's own style overrides
export function resolveStyle(style = {}, themeId) {
  const t = getTheme(style.theme && style.theme !== 'inherit' ? style.theme : themeId);
  return {
    theme: t,
    accent: style.accent || t.accent,
    accent2: style.accent2 || t.accent2,
    accent3: t.accent3,
    bg: style.bg || t.bg,
    bgOpacity: style.bgOpacity ?? t.bgOpacity,
    text: style.text || t.text,
    muted: style.muted || t.muted,
    border: t.border,
    radius: style.radius ?? 22,
    font: style.font || 'sora',
    showBorder: style.showBorder ?? true,
    glow: style.glow ?? true,
    gradientBg: style.gradientBg ?? true,
    scale: style.scale ?? 1
  };
}

// CSS custom properties applied to a widget root element
export function styleVars(s) {
  return {
    '--w-accent': s.accent,
    '--w-accent2': s.accent2,
    '--w-accent3': s.accent3,
    '--w-text': s.text,
    '--w-muted': s.muted,
    '--w-bg': rgba(s.bg, s.bgOpacity),
    '--w-bg2': rgba(s.accent2, s.gradientBg ? Math.min(0.22, s.bgOpacity * 0.25) : 0),
    '--w-border': s.showBorder ? rgba(s.border, 0.12) : 'transparent',
    '--w-glow': s.glow ? rgba(s.accent, 0.28) : 'transparent',
    '--w-radius': `${s.radius}px`,
    '--w-font': FONTS[s.font] || FONTS.sora,
    '--w-scale': s.scale,
    '--w-accent-soft': rgba(s.accent, 0.16),
    '--w-track': rgba(s.text, 0.1)
  };
}

export function applyVars(el, vars) {
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, String(v));
}
