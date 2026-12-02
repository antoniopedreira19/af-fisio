import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getPublicEnv, getServerEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Cliente Supabase com service_role. Bypassa RLS.
 *
 * Usar APENAS em server actions / route handlers com autorização já
 * validada. Nunca expor ao cliente, nunca passar por props, nunca logar
 * o próprio cliente.
 */
export function createSupabaseAdminClient() {
  const pub = getPublicEnv();
  const srv = getServerEnv();

  return createClient<Database>(
    pub.NEXT_PUBLIC_SUPABASE_URL,
    srv.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}
