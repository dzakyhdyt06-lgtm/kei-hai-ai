import Link from "next/link";
import { redirect } from "next/navigation";
import { updatePassword } from "@/app/auth/actions";
import { AuthLayout } from "@/components/auth-layout";
import { createClient } from "@/lib/supabase/server";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string; done?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/forgot-password?error=${encodeURIComponent("Sesi reset sudah habis. Minta link baru.")}`);

  return (
    <AuthLayout>
      {params.done ? (
        <div className="auth-form">
          <div className="eyebrow">BERHASIL</div>
          <h2>Password sudah diperbarui</h2>
          <p>Mulai sekarang gunakan password baru saat masuk ke Kei Hai AI.</p>
          <Link href="/dashboard" className="btn">Lanjut ke dashboard →</Link>
        </div>
      ) : (
        <form action={updatePassword} className="auth-form">
          <div className="eyebrow">PASSWORD BARU</div>
          <h2>Buat password baru</h2>
          <p>Untuk akun {user.email}. Minimal 8 karakter.</p>
          {params.error && <div className="alert">{params.error}</div>}
          <div className="field"><label htmlFor="password">PASSWORD BARU</label><input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} placeholder="Minimal 8 karakter"/></div>
          <div className="field"><label htmlFor="confirm_password">ULANGI PASSWORD</label><input id="confirm_password" name="confirm_password" type="password" autoComplete="new-password" required minLength={8} placeholder="Ketik ulang password baru"/></div>
          <button className="btn" type="submit">Simpan password →</button>
        </form>
      )}
    </AuthLayout>
  );
}
