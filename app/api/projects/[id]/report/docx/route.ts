import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { UUID_RE } from "@/lib/labels";
import { loadReportBundle } from "@/lib/report/bundle";
import { buildReportDocx } from "@/lib/report/docx";

export const maxDuration = 60;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Belum login" }, { status: 401 });

  const bundle = await loadReportBundle(supabase, id, false);
  if (!bundle) return NextResponse.json({ error: "Laporan belum dibuat" }, { status: 404 });

  const buffer = await buildReportDocx(supabase, bundle);
  const base = `${bundle.report.doc_no || "Draft"}_${bundle.project.name}_Completion_Report`
    .replace(/[^\w.-]+/g, "_").replace(/_+/g, "_").slice(0, 120);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${base}.docx"`,
      "Cache-Control": "no-store",
    },
  });
}
