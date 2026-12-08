import Link from "next/link";
import { signIn } from "@/app/auth/actions";
import { AuthLayout } from "@/components/auth-layout";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  return (
    <AuthLayout>
      <form action={signIn} className="auth-form">
        <div className="eyebrow">WELCOME BACK</div>
        <h2>Masuk ke workspace</h2>
        <p>Gunakan akun pribadi Kei Hai AI Anda.</p>
        {params.error && <div className="alert">{params.error}</div>}
        <div className="field"><label htmlFor="email">EMAIL</label><input id="email" name="email" type="email" autoComplete="email" required placeholder="nama@email.com"/></div>
        <div className="field"><div className="label-row"><label htmlFor="password">PASSWORD</label><Link href="/forgot-password" className="text-link">Lupa password?</Link></div><input id="password" name="password" type="password" autoComplete="current-password" required placeholder="Masukkan password"/></div>
        <button className="btn" type="submit">Masuk ke aplikasi →</button>
        <div className="muted-link">Akses dibatasi untuk akun pemilik aplikasi.</div>
      </form>
    </AuthLayout>
  );
}
