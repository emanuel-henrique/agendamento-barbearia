export type ThemePref = 'light' | 'dark' | 'system';

export const THEME_KEY = 'barbearia.theme';

/**
 * Roda no <head> antes da página aparecer, para não piscar o tema errado.
 * Mantenha sem dependências: vira texto dentro de uma tag <script>.
 */
export const themeScript = `(function(){try{
var k='${THEME_KEY}',m=window.matchMedia('(prefers-color-scheme: dark)');
function apply(){var p=localStorage.getItem(k)||'system';
var d=p==='dark'||(p==='system'&&m.matches);
document.documentElement.dataset.theme=d?'dark':'light';}
apply();m.addEventListener('change',apply);window.__applyTheme=apply;
}catch(e){}})();`;

export function getThemePref(): ThemePref {
  if (typeof window === 'undefined') return 'system';
  const v = localStorage.getItem(THEME_KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

export function setThemePref(pref: ThemePref) {
  if (pref === 'system') localStorage.removeItem(THEME_KEY);
  else localStorage.setItem(THEME_KEY, pref);
  (window as unknown as { __applyTheme?: () => void }).__applyTheme?.();
  window.dispatchEvent(new Event('themechange'));
}
