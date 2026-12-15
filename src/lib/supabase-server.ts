import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let serverClient: SupabaseClient | null = null;

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export class SupabaseAuthConfigError extends Error {
  constructor(message: string) {
    super(message);
  }
}

function getSupabaseServerClient(): SupabaseClient {
  if (serverClient) return serverClient;

  const url = (process.env['SUPABASE_URL'] || process.env['VITE_SUPABASE_URL'] || '').trim();
  const anonKey = (
    process.env['SUPABASE_ANON_KEY'] ||
    process.env['VITE_SUPABASE_ANON_KEY'] ||
    ''
  ).trim();

  if (!isValidHttpUrl(url) || !anonKey) {
    throw new SupabaseAuthConfigError(
      'Variables SUPABASE_URL / VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY manquantes côté serveur.',
    );
  }

  serverClient = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return serverClient;
}

export interface VerifiedSupabaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export async function verifySupabaseAccessToken(token: string): Promise<VerifiedSupabaseUser> {
  const client = getSupabaseServerClient();
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) {
    throw new Error(error?.message || 'Jeton Supabase invalide.');
  }
  return {
    uid: data.user.id,
    email: data.user.email ?? '',
    emailVerified: Boolean(data.user.email_confirmed_at),
  };
}
