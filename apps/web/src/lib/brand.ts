import type { CSSProperties } from 'react';

export const DEFAULT_BRAND = '#E11D48';

/** Estilo inline que aplica a cor da barbearia num [data-brand-scope] */
export function brandStyle(color?: string | null): CSSProperties {
  const brand = color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : DEFAULT_BRAND;
  return { '--brand': brand } as CSSProperties;
}
