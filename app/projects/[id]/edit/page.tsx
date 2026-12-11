import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { updateProject } from "@/app/projects/actions";
import { AppShell } from "@/components/app-shell";
import { ProjectFormFields } from "@/components/project-form-fields";
import type { ProjectWithType } from "@/lib/types";

export default async function EditProjectPage({params, searchParams}:{params:Promise<{id:string}>; searchParams:Promise<{error?:string}>}) {
  const {id}=await params;
  const {error:formError}=await searchParams;
  const supabase=await createClient();
  const user = await getAuthUser(supabase);
  if(!user) redirect("/login");
  const {data,error} = await supabase.from("projects").select("*,project_types(name)").eq("id",id).maybeSingle();
  if(error||!data) notFound();
  const p = data as unknown as ProjectWithType;
  return <AppShell email={user.email||"Owner"} active="projects"><div className="content">
    <div className="page-head"><div><Link href={`/projects/${p.id}`} className="crumb back-link"><ArrowLeft size={13}/> Kembali ke detail</Link><div className="eyebrow">EDIT PROJECT</div><h1 className="page-title">{p.name}</h1><p className="page-desc">Perbarui informasi project. Status diubah dari halaman detail.</p></div></div>
    <form action={updateProject} className="form-card">
      {formError&&<div className="alert">{formError}</div>}
      <input type="hidden" name="project_id" value={p.id}/>
      <ProjectFormFields defaults={{ ...p, project_type_name: p.project_types?.name ?? "" }} showActualEnd/>
      <div className="form-actions"><Link href={`/projects/${p.id}`} className="btn secondary">Batal</Link><button className="btn" type="submit">Simpan Perubahan →</button></div>
    </form>
  </div></AppShell>;
}
