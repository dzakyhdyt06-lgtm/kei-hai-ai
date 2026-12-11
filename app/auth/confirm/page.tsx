"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AuthLayout } from "@/components/auth-layout";
import { createClient } from "@/lib/supabase/client";

// Tujuan link reset password (alur implicit): token ada di bagian # URL,
// jadi link bisa dibuka di browser/perangkat mana pun.
export default function ConfirmPage() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const access_token = hash.get("access_token");
    const refresh_token = hash.get("refresh_token");
    const errDesc = hash.get("error_description") ?? new URLSearchParams(window.location.search).get("error_description");
    if (!access_token || !refresh_token) {
      setError(errDesc ? decodeURIComponent(errDesc.replace(/\+/g, " ")) : "Link tidak valid atau sudah kedaluwarsa.");
      return;
    }
    createClient().auth.setSession({ access_token, refresh_token }).then(({ error }) => {
      if (error) setError(error.message);
      else window.location.replace(hash.get("type") === "recovery" ? "/reset-password" : "/dashboard");
    });
  }, []);

  return (
    <AuthLayout>
      <div className="auth-form">
        {error ? (
          <>
            <div className="eyebrow">LINK TIDAK BERLAKU</div>
            <h2>Minta link baru</h2>
            <p>{error}</p>
            <Link href="/forgot-password" className="btn">Kirim link reset lagi →</Link>
          </>
        ) : (
          <>
            <div className="eyebrow">MEMVERIFIKASI</div>
            <h2>Sebentar…</h2>
            <p>Sedang memeriksa link reset password Anda.</p>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
