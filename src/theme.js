const THEME_KEY = 'mp_theme';

export const normalizeTheme = (t) => (String(t || '').trim().toLowerCase() === 'dark' ? 'dark' : 'light');

/** Applica il tema al documento e lo ricorda per evitare il lampo di colore al prossimo avvio. */
export function applyTheme(theme) {
  const t = normalizeTheme(theme);
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem(THEME_KEY, t); } catch { /* storage non disponibile */ }
  return t;
}

export function applyCachedTheme() {
  try { applyTheme(localStorage.getItem(THEME_KEY)); } catch { applyTheme('light'); }
}
