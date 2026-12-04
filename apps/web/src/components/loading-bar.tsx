'use client';

import { useEffect, useState } from 'react';
import { onApiActivity } from '@/lib/api';

/**
 * Barra fina no topo enquanto houver requisição à API. Só aparece se demorar
 * mais de 150 ms, para não piscar em respostas rápidas.
 */
export function LoadingBar() {
  const [active, setActive] = useState(false);
  const [color, setColor] = useState('');

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = onApiActivity((n) => {
      clearTimeout(timer);
      if (n > 0)
        timer = setTimeout(() => {
          // A barra fica fora da área com a cor da barbearia: lê a cor de lá
          const scope = document.querySelector('[data-brand-scope]');
          setColor(scope ? getComputedStyle(scope).getPropertyValue('--brand').trim() : '');
          setActive(true);
        }, 150);
      else setActive(false);
    });
    return () => {
      clearTimeout(timer);
      off();
    };
  }, []);

  return (
    <div
      role="progressbar"
      aria-label="Carregando"
      aria-hidden={!active}
      className={`pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] overflow-hidden transition-opacity duration-200 ${active ? 'opacity-100' : 'opacity-0'}`}
    >
      <div className="loading-bar h-full w-1/3 rounded-full" style={{ background: color || 'var(--text)' }} />
    </div>
  );
}
