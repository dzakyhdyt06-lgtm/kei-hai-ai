import Link from "next/link";
import { requestPasswordReset } from "@/app/auth/actions";
import { AuthLayout } from "@/components/auth-layout";

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string; sent?: string }> }) {
  const params = await searchParams;
  return (
    <AuthLayout>
      {params.sent ? (
        <div className="auth-form">
          <div className="eyebrow">CEK EMAIL ANDA</div>
          <h2>Link reset sudah dikirim</h2>
          <p>Jika email tersebut terdaftar, Anda akan menerima link untuk membuat password baru. Buka link itu di browser yang sama. Cek juga folder spam.</p>
          <Link href="/login" className="btn">Kembali ke login</Link>
          <div className="muted-link"><Link href="/forgot-password" className="text-link">Kirim ulang</Link></div>
        </div>
      ) : (
        <form action={requestPasswordReset} className="auth-form">
          <div className="eyebrow">RESET PASSWORD</div>
          <h2>Lupa password?</h2>
          <p>Masukkan email akun Anda. Kami akan mengirim link untuk membuat password baru.</p>
          {params.error && <div className="alert">{params.error}</div>}
          <div className="field"><label htmlFor="email">EMAIL</label><input id="email" name="email" type="email" autoComplete="email" required placeholder="nama@email.com"/></div>
          <button className="btn" type="submit">Kirim link reset →</button>
          <div className="muted-link"><Link href="/login" className="text-link">← Kembali ke login</Link></div>
        </form>
      )}
    </AuthLayout>
  );
}
