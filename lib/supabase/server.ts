import { createServerClient, type CookieOptions } from "@supabase/ssr";

type CookieToSet = { name: string; value: string; options: CookieOptions };
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cookiesToSet: CookieToSet[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Server Components cannot always write cookies; middleware refreshes sessions.
          }
        },
      },
    }
  );
}

export type AuthUser = { id: string; email?: string };

// Identitas user dari token login. Dengan JWT signing key asimetris (proyek Supabase baru)
// token diverifikasi lokal tanpa bolak-balik ke server Auth, jadi jauh lebih cepat dari getUser().
export async function getAuthUser(supabase: Awaited<ReturnType<typeof createClient>>): Promise<AuthUser | null> {
  const { data, error } = await supabase.auth.getClaims();
  const c = data?.claims;
  if (error || !c?.sub) return null;
  return { id: c.sub, email: typeof c.email === "string" ? c.email : undefined };
}
