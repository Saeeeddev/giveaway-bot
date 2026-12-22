export const THEME_KEYS = Object.freeze({
  bg_color: '--tg-bg',
  text_color: '--tg-text',
  hint_color: '--tg-hint',
  button_color: '--tg-button',
  button_text_color: '--tg-button-text',
  secondary_bg_color: '--tg-secondary',
});

const FALLBACKS = Object.freeze({
  light: {
    bg_color: '#ffffff',
    text_color: '#111111',
    hint_color: '#888888',
    button_color: '#2481cc',
    button_text_color: '#ffffff',
    secondary_bg_color: '#f1f1f1',
  },
  dark: {
    bg_color: '#18222d',
    text_color: '#ffffff',
    hint_color: '#b1c3d5',
    button_color: '#2481cc',
    button_text_color: '#ffffff',
    secondary_bg_color: '#232e3c',
  },
});

export function themeVars(themeParams = {}, colorScheme = 'light') {
  const base = colorScheme === 'dark' ? FALLBACKS.dark : FALLBACKS.light;
  const vars = {};
  for (const [param, css] of Object.entries(THEME_KEYS)) {
    const value = themeParams && themeParams[param];
    vars[css] = typeof value === 'string' && value.length > 0 ? value : base[param];
  }
  return vars;
}

export function applyTheme(root, themeParams, colorScheme) {
  if (!root || !root.style) return themeVars(themeParams, colorScheme);
  const vars = themeVars(themeParams, colorScheme);
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
  return vars;
}
