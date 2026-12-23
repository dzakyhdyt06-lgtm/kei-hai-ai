'use server';

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { UUID_RE } from "@/lib/labels";
import { generateReport } from "@/lib/report/generate";
import { findPlaceholders } from "@/lib/report/markup";
import { blankSections, normalizeSections } from "@/lib/report/sections";
import { claudeConfigured } from "@/lib/ai/claudeClient";
import { autoFillDocument, autoFillPhotos } from "@/app/projects/autofill-actions";
import type { ProjectDocument, ProjectPhoto, ProjectWithType } from "@/lib/types";

async function context(formData: FormData) {
  const projectId = String(formData.get("project_id") || "");
  if (!UUID_RE.test(projectId)) redirect("/projects");
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  return { supabase, user, projectId, back: `/projects/${projectId}/report` };
}

const fail = (back: string, message: string): never => redirect(`${back}?error=${encodeURIComponent(message)}`);

// Jalankan tugas dengan paralelisme terbatas supaya tidak melewati batas waktu server.
async function pool<T>(items: T[], size: number, fn: (x: T) => Promise<unknown>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const x = items[i++]; try { await fn(x); } catch { /* lanjut, laporan tetap dibuat */ } }
  }));
}

// AI baru dipakai di sini: baca dokumen dan foto yang belum terbaca, lalu tulis laporan.
async function readNewFiles(supabase: Awaited<ReturnType<typeof createClient>>, projectId: string) {
  if (!claudeConfigured()) return;
  const [{ data: docs }, { data: phs }] = await Promise.all([
    supabase.from("project_documents").select("id,doc_type,notes,reference_no").eq("project_id", projectId),
    supabase.from("project_photos").select("id,caption_title").eq("project_id", projectId),
  ]);
  const unreadDocs = (docs ?? []).filter(d => d.doc_type === "other" && !d.notes && !d.reference_no).map(d => d.id as string);
  const unreadPhotos = (phs ?? []).filter(p => !p.caption_title).map(p => p.id as string);
  const batches: string[][] = [];
  for (let i = 0; i < unreadPhotos.length; i += 4) batches.push(unreadPhotos.slice(i, i + 4));
  await Promise.all([
    pool(unreadDocs, 3, id => autoFillDocument(projectId, id, true)),
    pool(batches, 3, ids => autoFillPhotos(projectId, ids, true)),
  ]);
}

export async function generateReportAction(formData: FormData) {
  const { supabase, user, projectId, back } = await context(formData);
  await readNewFiles(supabase, projectId);
  const [{ data: project }, { data: photos }, { data: documents }, { data: existing }] = await Promise.all([
    supabase.from("projects").select("*,project_types(name,code)").eq("id", projectId).maybeSingle(),
    supabase.from("project_photos").select("*").eq("project_id", projectId).order("sort_order").order("taken_at"),
    supabase.from("project_documents").select("*").eq("project_id", projectId).order("doc_type"),
    supabase.from("project_reports").select("id").eq("project_id", projectId).maybeSingle(),
  ]);
  if (!project) fail(back, "Project tidak ditemukan.");

  let result;
  try {
    result = await generateReport({
      supabase,
      project: project as unknown as ProjectWithType,
      photos: (photos ?? []) as ProjectPhoto[],
      documents: (documents ?? []) as ProjectDocument[],
    });
  } catch (e) {
    return fail(back, `Gagal membuat laporan AI: ${e instanceof Error ? e.message : "kesalahan tidak diketahui"}`);
  }

  const row = {
    sections: result.sections,
    placeholders: findPlaceholders(result.sections.map(s => s.body)),
    ai_notes: [...result.notes, `Pemakaian AI: ${result.usage.input.toLocaleString("id-ID")} token masuk, ${result.usage.output.toLocaleString("id-ID")} token keluar (${result.usage.model}).`],
    reporting_period: result.reportingPeriod,
    generated_by: result.model,
    generated_at: new Date().toISOString(),
  };
  const { error } = existing
    ? await supabase.from("project_reports").update(row).eq("id", existing.id)
    : await supabase.from("project_reports").insert({ ...row, project_id: projectId, owner_id: user.id });
  if (error) fail(back, error.message);

  // Caption dari AI hanya mengisi foto yang captionnya masih kosong; caption buatan Anda tidak ditimpa.
  const empty = new Set(((photos ?? []) as ProjectPhoto[]).filter(p => !p.caption_title && !p.caption_desc).map(p => p.id));
  await Promise.all(result.captions.filter(c => empty.has(c.photo_id)).map(c =>
    supabase.from("project_photos").update({ caption_title: c.title.slice(0, 60), caption_desc: c.description.slice(0, 200) }).eq("id", c.photo_id)
  ));

  revalidatePath(back);
  revalidatePath(`/projects/${projectId}/photos`);
  redirect(`${back}?generated=1`);
}

export async function createBlankReport(formData: FormData) {
  const { supabase, user, projectId, back } = await context(formData);
  const { error } = await supabase.from("project_reports").insert({ project_id: projectId, owner_id: user.id, sections: blankSections() });
  if (error && error.code !== "23505") fail(back, error.message); // 23505 = laporan sudah ada
  revalidatePath(back);
  redirect(back);
}

export async function saveReport(formData: FormData) {
  const { supabase, projectId, back } = await context(formData);
  const sections = normalizeSections(
    normalizeSections([]).map(s => ({ id: s.id, body: String(formData.get(`section_${s.id}`) ?? "").slice(0, 20000) }))
  );
  const reportDate = String(formData.get("report_date") || "");
  const status = formData.get("status") === "final" ? "final" : "draft";
  const { error } = await supabase.from("project_reports").update({
    doc_no: String(formData.get("doc_no") || "").trim().slice(0, 80) || null,
    revision: String(formData.get("revision") || "0").trim().slice(0, 10) || "0",
    report_date: /^\d{4}-\d{2}-\d{2}$/.test(reportDate) ? reportDate : null,
    reporting_period: String(formData.get("reporting_period") || "").trim().slice(0, 80) || null,
    status,
    sections,
    placeholders: findPlaceholders(sections.map(s => s.body)),
  }).eq("project_id", projectId);
  if (error) fail(back, error.message);
  revalidatePath(back);
  redirect(`${back}?saved=1`);
}
