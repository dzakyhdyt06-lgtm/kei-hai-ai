import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ReportBody } from "@/components/report-body";
import { PrintButton } from "@/components/print-button";
import { COMPANY, loadReportBundle, reportDateLabel } from "@/lib/report/bundle";
import { UUID_RE } from "@/lib/labels";
import "./print.css";

export default async function PrintReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const bundle = await loadReportBundle(supabase, id);
  if (!bundle) redirect(`/projects/${id}/report`);
  const { project: p, report: r, sections, cover } = bundle;
  const docNo = r.doc_no || "[assigned document no.]";
  const customerLine = [p.customer_name, p.site_name].filter(Boolean).join(" · ") || "[customer · location]";
  const year = new Date().getFullYear();

  return <div className="print-root">
    <div className="print-toolbar no-print">
      <Link href={`/projects/${id}/report`} className="btn secondary">← Kembali ke editor</Link>
      <span>Di dialog cetak pilih <strong>Save as PDF</strong>, ukuran <strong>A4</strong>, dan aktifkan <strong>Background graphics</strong>.</span>
      <PrintButton/>
    </div>

    {/* Header & footer berulang di setiap halaman cetak */}
    <header className="run-head">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/keihai-logo.png" alt="Kei Hai Liffoku Engineering" className="run-logo"/>
      <div className="run-title"><strong>PROJECT COMPLETION REPORT</strong><span>Document No.: {docNo}</span></div>
    </header>
    <footer className="run-foot">
      <div>{COMPANY.office}<br/>{COMPANY.warehouse}</div>
      <div className="right">DO NOT COPY OR DISTRIBUTE<br/>© {year} {COMPANY.name}. All Rights Reserved.</div>
    </footer>

    <section className="page cover">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/keihai-logo.png" alt="Kei Hai Liffoku Engineering" className="cover-logo"/>
      <div className="cover-kicker">PROJECT COMPLETION REPORT</div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {cover?.url && <img src={cover.url} alt="" className="cover-hero"/>}
      <h1 className="cover-title">{p.name}</h1>
      <div className="cover-customer">{customerLine}</div>
      <div className="cover-by">Prepared by {COMPANY.name}</div>
      <div className="cover-meta">{r.reporting_period || "[reporting period]"} · Doc. No. {docNo} · Rev. {r.revision} · {reportDateLabel(r.report_date)}</div>
    </section>

    <section className="page toc">
      <h2 className="sec-title">Table of Contents</h2>
      <ol className="toc-list">{sections.map(s => <li key={s.id}><span>{s.no}</span>{s.title}</li>)}</ol>
    </section>

    {sections.map(s => <section key={s.id} className="page sec">
      <h2 className="sec-title"><span>{s.no}</span>{s.title}</h2>
      {s.body.trim() ? <ReportBody source={s.body}/> : <p className="r-p"><mark className="r-ph">[section content]</mark></p>}
      {s.photos.length > 0 && <div className="r-photos">
        {s.photos.map(ph => <figure key={ph.id}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {ph.url && <img src={ph.url} alt={ph.caption_title || ph.label}/>}
          <figcaption><strong>{ph.label} · {ph.caption_title || "[caption title]"}</strong><span>{ph.caption_desc || "[caption description]"}</span></figcaption>
        </figure>)}
      </div>}
    </section>)}
  </div>;
}
