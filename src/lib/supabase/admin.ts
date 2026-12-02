import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Service role: melewati RLS. HANYA dipakai untuk Auth Admin API (buat akun/reset sandi). */
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
