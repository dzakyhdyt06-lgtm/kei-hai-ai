import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { createProject } from "@/app/projects/actions";
import { AppShell } from "@/components/app-shell";
import { ProjectFormFields } from "@/components/project-form-fields";

export default async function NewProjectPage({searchParams}:{searchParams:Promise<{error?:string}>}) {
  const params=await searchParams;
  const supabase=await createClient();
  const user = await getAuthUser(supabase);
  if(!user) redirect("/login");
  return <AppShell email={user.email||"Owner"} active="new"><div className="content">
    <div className="page-head"><div><div className="eyebrow">PROJECT SETUP</div><h1 className="page-title">Buat Project Baru</h1><p className="page-desc">Masukkan informasi dasar. Data lainnya dapat dilengkapi setelah project dibuat.</p></div><Link href="/projects" className="btn secondary">Kembali</Link></div>
    <form action={createProject} className="form-card">
      {params.error&&<div className="alert">{params.error}</div>}
      <ProjectFormFields/>
      <div className="form-actions"><Link href="/projects" className="btn secondary">Batal</Link><button className="btn" type="submit">Simpan Project →</button></div>
    </form>
  </div></AppShell>;
}
