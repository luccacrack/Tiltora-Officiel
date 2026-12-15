import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured = Boolean(rawSupabaseAnonKey && isValidHttpUrl(rawSupabaseUrl));

// Les jetons de session restent uniquement en mémoire vive (Map).
// Seul le code_verifier PKCE transitoire (clé *-code-verifier) utilise sessionStorage
// le temps de la redirection aller-retour vers Google OAuth.
const memoryStore = new Map<string, string>();

function isPkceVerifierKey(key: string): boolean {
  return key.endsWith('-code-verifier');
}

const hybridMemoryStorage: SupportedStorage = {
  getItem: (key) => {
    if (isPkceVerifierKey(key) && typeof window !== 'undefined') {
      try {
        const val = window.sessionStorage.getItem(key);
        if (val !== null) return val;
      } catch {
        // Repli mémoire si sessionStorage est bloqué
      }
    }
    return memoryStore.get(key) ?? null;
  },
  setItem: (key, value) => {
    if (isPkceVerifierKey(key) && typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(key, value);
        return;
      } catch {
        // Repli mémoire si sessionStorage est bloqué
      }
    }
    memoryStore.set(key, value);
  },
  removeItem: (key) => {
    if (isPkceVerifierKey(key) && typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(key);
      } catch {
        // Ignore
      }
    }
    memoryStore.delete(key);
  },
};

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawSupabaseUrl, rawSupabaseAnonKey, {
      auth: {
        storage: hybridMemoryStorage,
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export async function signInWithGoogle(): Promise<void> {
  if (!supabase) {
    throw new Error(
      'Connexion Google (Supabase) non configurée : ajoute VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY.',
    );
  }
  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) {
    throw new Error(error.message || 'Impossible de lancer la connexion Google.');
  }
}

export async function logOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  if (!supabase) {
    throw new Error('Connexion Supabase non configurée.');
  }
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const token = session?.access_token;
  if (!token) {
    throw new Error('Connexion requise.');
  }

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
