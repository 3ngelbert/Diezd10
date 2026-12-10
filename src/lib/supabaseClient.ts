import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null | undefined;

function readBrowserEnv(): { url: string; anonKey: string } {
  const url = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
  const anonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
  return { url, anonKey };
}

export function isSupabaseBrowserConfigured(): boolean {
  const { url, anonKey } = readBrowserEnv();
  return Boolean(url && anonKey && /^https?:\/\//i.test(url));
}

export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient !== undefined) {
    return cachedClient;
  }

  const { url, anonKey } = readBrowserEnv();
  if (!url || !anonKey || !/^https?:\/\//i.test(url)) {
    cachedClient = null;
    return null;
  }

  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  });

  return cachedClient;
}

export async function getActiveSession(): Promise<Session | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data } = await client.auth.getSession();
    return data.session || null;
  } catch {
    return null;
  }
}

export async function getActiveAccessToken(): Promise<string | null> {
  const session = await getActiveSession();
  return session?.access_token || null;
}
