'use client';

import { createContext, useContext } from 'react';
import type { Me } from '@/lib/types';

interface AdminContextValue {
  me: Me;
  /** Atualiza dados da barbearia em memória (ex.: após salvar ajustes) */
  updateTenant: (patch: Partial<Me['tenant']>) => void;
}

export const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin fora do painel');
  return ctx;
}

export function useMe() {
  return useAdmin().me;
}
