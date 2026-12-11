"use client";

import { useState } from "react";
import { zipSync, strToU8, type Zippable } from "fflate";
import { Download, Loader2, PackageCheck, Share2 } from "lucide-react";
import { getExportManifest } from "@/app/projects/export-actions";

type State =
  | { kind: "idle" }
  | { kind: "working"; done: number; total: number }
  | { kind: "ready"; file: File; missing: string[] }
  | { kind: "error"; message: string };

const STORED = /\.(jpe?g|png|webp|heic|pdf|zip|docx|xlsx|pptx)$/i; // sudah terkompres, jangan dikompres ulang

function save(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const canShareFile = (file: File) =>
  typeof navigator !== "undefined" && !!navigator.canShare && navigator.canShare({ files: [file] });

export function ExportClaudeButton({ projectId }: { projectId: string }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function build() {
    setState({ kind: "working", done: 0, total: 0 });
    try {
      const m = await getExportManifest(projectId);
      const entries: Zippable = {};
      for (const t of m.texts) entries[t.path] = [strToU8(t.content), { level: 6 }];

      const missing: string[] = [];
      let done = 0;
      setState({ kind: "working", done, total: m.files.length });
      const queue = [...m.files];
      const worker = async () => {
        for (let f = queue.shift(); f; f = queue.shift()) {
          try {
            const res = await fetch(f.url);
            if (!res.ok) throw new Error(String(res.status));
            const buf = new Uint8Array(await res.arrayBuffer());
            entries[f.path] = [buf, { level: STORED.test(f.path) ? 0 : 6 }];
          } catch {
            missing.push(f.path);
          }
          done += 1;
          setState({ kind: "working", done, total: m.files.length });
        }
      };
      await Promise.all([worker(), worker(), worker()]);

      if (missing.length) {
        entries["00_FILE-GAGAL-DIUNDUH.txt"] = [strToU8(
          "File berikut gagal diunduh saat export dan TIDAK ada di paket ini:\n" + missing.join("\n")), { level: 6 }];
      }
      const zipped = zipSync(entries);
      const file = new File([zipped as BlobPart], m.zipName, { type: "application/zip" });
      setState({ kind: "ready", file, missing });
      if (!canShareFile(file)) save(file); // laptop: langsung terunduh
    } catch (e) {
      setState({ kind: "error", message: e instanceof Error ? e.message : "Export gagal" });
    }
  }

  async function share(file: File) {
    try {
      await navigator.share({ files: [file], title: file.name });
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") save(file);
    }
  }

  const working = state.kind === "working";
  return (
    <div className="export-claude">
      <button type="button" className="btn" onClick={build} disabled={working}>
        {working ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
        {working
          ? state.total ? `Mengunduh file ${state.done}/${state.total}…` : "Menyiapkan…"
          : "Export untuk Claude (.zip)"}
      </button>

      {state.kind === "ready" && (
        <div className="alert success export-ready">
          <PackageCheck size={16} />
          <div>
            <strong>{state.file.name}</strong> siap ({(state.file.size / 1024 / 1024).toFixed(1)} MB).
            {state.missing.length > 0 && <> {state.missing.length} file gagal diunduh, daftarnya ada di dalam ZIP.</>}
            <div className="export-actions">
              {canShareFile(state.file) && (
                <button type="button" className="btn secondary" onClick={() => share(state.file)}>
                  <Share2 size={14} /> Bagikan / Simpan ke Files
                </button>
              )}
              <button type="button" className="btn secondary" onClick={() => save(state.file)}>
                <Download size={14} /> Unduh lagi
              </button>
            </div>
          </div>
        </div>
      )}
      {state.kind === "error" && <div className="alert error">Export gagal: {state.message}</div>}
    </div>
  );
}
