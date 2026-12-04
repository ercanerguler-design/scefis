'use client';

import { createContext, useContext } from 'react';
import type { Me } from '@/lib/client';

export interface PanelCtx {
  me: Me;
  refreshMe: () => Promise<void>;
  toast: (text: string, error?: boolean) => void;
  pending: number;
  refreshPending: () => void;
}

export const PanelContext = createContext<PanelCtx | null>(null);

export function usePanel(): PanelCtx {
  const c = useContext(PanelContext);
  if (!c) throw new Error('usePanel panel dışında kullanıldı');
  return c;
}

export const isManager = (me: Me) => me.role !== 'employee';
export const isAdmin = (me: Me) => me.role === 'company_admin';
