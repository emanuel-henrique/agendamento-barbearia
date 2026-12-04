export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333';

const TOKEN_KEY = 'barbearia.token';
const PLATFORM_TOKEN_KEY = 'barbearia.platformToken';

export const tokenStore = {
  get: () => (typeof window === 'undefined' ? null : localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/**
 * Acesso de suporte: guarda a sessão da plataforma enquanto o token ativo é o
 * da barbearia, para poder voltar sem novo login.
 */
export const supportSession = {
  enter(barbershopToken: string) {
    const current = tokenStore.get();
    if (current) localStorage.setItem(PLATFORM_TOKEN_KEY, current);
    tokenStore.set(barbershopToken);
  },
  /** Volta para a sessão da plataforma; retorna false se ela não existe mais */
  leave() {
    const saved = localStorage.getItem(PLATFORM_TOKEN_KEY);
    localStorage.removeItem(PLATFORM_TOKEN_KEY);
    if (!saved) {
      tokenStore.clear();
      return false;
    }
    tokenStore.set(saved);
    return true;
  },
  clear: () => localStorage.removeItem(PLATFORM_TOKEN_KEY),
};

export const homeFor = (role: string) => (role === 'PLATFORM' ? '/plataforma' : '/admin');

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Requisições em andamento: alimenta a barra de carregamento global */
let pending = 0;
const listeners = new Set<(n: number) => void>();
export function onApiActivity(fn: (n: number) => void) {
  listeners.add(fn);
  fn(pending);
  return () => {
    listeners.delete(fn);
  };
}
function track(delta: number) {
  pending = Math.max(0, pending + delta);
  listeners.forEach((fn) => fn(pending));
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  track(1);
  try {
    return await request<T>(path, init);
  } finally {
    track(-1);
  }
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const headers = new Headers(init.headers);
  // FormData (upload) define o próprio Content-Type com o boundary
  if (typeof init.body === 'string') headers.set('Content-Type', 'application/json');
  const token = tokenStore.get();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`${API_URL}${path}`, { ...init, headers, cache: 'no-store' });
  if (!res.ok) {
    let message = 'Algo deu errado. Tente novamente.';
    try {
      const body = await res.json();
      if (body?.message) message = body.message;
    } catch {}
    if (res.status === 401 && typeof window !== 'undefined') tokenStore.clear();
    throw new ApiError(res.status, message);
  }
  return res.json() as Promise<T>;
}
