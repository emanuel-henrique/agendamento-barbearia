import type { CSSProperties } from 'react';

export const DEFAULT_BRAND = '#E11D48';

const HEX = /^#[0-9a-fA-F]{6}$/;

function toRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: [number, number, number]) {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** Luminância relativa (WCAG), de 0 (preto) a 1 (branco) */
function luminance(hex: string) {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function mix(hex: string, target: [number, number, number], amount: number) {
  const c = toRgb(hex);
  return toHex([0, 1, 2].map((i) => c[i]! + (target[i]! - c[i]!) * amount) as [number, number, number]);
}

/** Texto legível sobre a cor: escuro em cores claras, branco nas demais */
export function onColor(hex: string) {
  return HEX.test(hex) && luminance(hex) > 0.45 ? '#1A1A1A' : '#FFFFFF';
}

/** No modo escuro, clareia marcas muito escuras para não sumirem no fundo */
function forDarkMode(hex: string) {
  let c = hex;
  for (let i = 0; i < 10 && luminance(c) < 0.12; i++) c = mix(c, [255, 255, 255], 0.2);
  return c;
}

/** Estilo inline que aplica a cor da barbearia num [data-brand-scope], nos dois temas */
export function brandStyle(color?: string | null): CSSProperties {
  const brand = color && HEX.test(color) ? color.toUpperCase() : DEFAULT_BRAND;
  const dark = forDarkMode(brand);
  return {
    '--brand-l': brand,
    '--on-brand-l': onColor(brand),
    '--brand-d': dark,
    '--on-brand-d': onColor(dark),
  } as CSSProperties;
}
