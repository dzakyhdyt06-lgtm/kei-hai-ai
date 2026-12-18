// Tipe baris tabel, ditulis manual sesuai supabase/schema-v1.sql.
// Nanti dapat diganti dengan hasil `supabase gen types typescript`.
import type { ProjectStatus } from "@/lib/status";

export type ProjectTypeRef = { name: string; code?: string } | null;

export type Project = {
  id: string;
  owner_id: string;
  project_type_id: string;
  name: string;
  customer_name: string | null;
  site_name: string | null;
  site_address: string | null;
  purchase_order_no: string | null;
  quotation_no: string | null;
  description: string | null;
  start_date: string | null;
  target_end_date: string | null;
  actual_end_date: string | null;
  status: ProjectStatus;
  report_template?: string | null;
  created_at: string;
  updated_at: string;
};

export type ProjectWithType = Project & { project_types: ProjectTypeRef };

export type ProjectListItem = Pick<Project, "id" | "name" | "customer_name" | "status" | "created_at"> & {
  start_date?: string | null;
  project_types: ProjectTypeRef;
};

export type ProjectType = { id: string; code: string; name: string };

export type PhotoCategory = "cover" | "tools" | "before" | "after" | "workshop" | "site" | "other";

export type ProjectPhoto = {
  id: string;
  project_id: string;
  owner_id: string;
  storage_path: string;
  category: PhotoCategory;
  caption_title: string | null;
  caption_desc: string | null;
  taken_at: string | null;
  latitude: number | null;
  longitude: number | null;
  accuracy_m: number | null;
  width: number | null;
  height: number | null;
  sort_order: number;
  include_in_report: boolean;
  created_at: string;
};

export type DocumentType =
  | "po" | "quotation" | "drawing" | "mtc" | "personnel" | "kemnaker"
  | "inspection" | "calculation" | "calibration" | "other";

export type ProjectDocument = {
  id: string;
  project_id: string;
  owner_id: string;
  storage_path: string;
  doc_type: DocumentType;
  title: string;
  reference_no: string | null;
  notes: string | null;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  checklist_item_id?: string | null;
  created_at: string;
};

export type ReportSection = { id: string; title: string; body: string };

export type ProjectReport = {
  id: string;
  project_id: string;
  owner_id: string;
  doc_no: string | null;
  revision: string;
  report_date: string | null;
  reporting_period: string | null;
  sections: ReportSection[];
  placeholders: string[];
  ai_notes: string[];
  generated_by: string | null;
  generated_at: string | null;
  status: "draft" | "final";
  created_at: string;
  updated_at: string;
};

export type ChecklistItem = {
  id: string;
  project_id: string;
  owner_id: string;
  item_key: string;
  label: string;
  hint: string | null;
  doc_type: DocumentType;
  required: boolean;
  status: "pending" | "done" | "na";
  custom: boolean;
  sort_order: number;
};
