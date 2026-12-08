import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { UUID_RE } from "@/lib/labels";
import type { ProjectWithType } from "@/lib/types";

// Ambil user yang login + project miliknya. Redirect ke login / 404 bila tidak ada.
export async function loadProject(id: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!UUID_RE.test(id)) notFound();
  const { data, error } = await supabase.from("projects").select("*,project_types(name,code)").eq("id", id).maybeSingle();
  if (error || !data) notFound();
  return { supabase, user, project: data as unknown as ProjectWithType };
}
