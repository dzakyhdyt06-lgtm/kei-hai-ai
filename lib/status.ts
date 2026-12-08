export const PROJECT_STATUSES = ["draft", "in_progress", "awaiting_review", "completed", "archived"] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

const LABELS: Record<ProjectStatus, string> = {
  draft: "Draft",
  in_progress: "Dalam Proses",
  awaiting_review: "Menunggu Review",
  completed: "Selesai",
  archived: "Diarsipkan",
};

export function isProjectStatus(value: string): value is ProjectStatus {
  return (PROJECT_STATUSES as readonly string[]).includes(value);
}

export function statusLabel(status: string): string {
  return isProjectStatus(status) ? LABELS[status] : status;
}

export function statusPillClass(status: string): string {
  if (status === "completed") return "pill green";
  if (status === "awaiting_review") return "pill amber";
  return "pill blue";
}
