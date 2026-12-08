import { parseMarkup, splitPlaceholders } from "@/lib/report/markup";

function Inline({ text }: { text: string }) {
  return <>{splitPlaceholders(text).map((part, i) => part.placeholder ? <mark key={i} className="r-ph">{part.text}</mark> : <span key={i}>{part.text}</span>)}</>;
}

// Menampilkan isi bagian laporan (format teks sederhana) sebagai HTML.
export function ReportBody({ source }: { source: string }) {
  return <>{parseMarkup(source).map((b, i) => {
    switch (b.type) {
      case "heading": return <h3 key={i} className="r-sub"><Inline text={b.text}/></h3>;
      case "paragraph": return <p key={i} className="r-p"><Inline text={b.text}/></p>;
      case "bullets": return <ul key={i} className="r-ul">{b.items.map((t, k) => <li key={k}><Inline text={t}/></li>)}</ul>;
      case "callout": return <div key={i} className="r-callout"><Inline text={b.text}/></div>;
      case "table": return <table key={i} className="r-table">
        <thead><tr>{b.header.map((h, k) => <th key={k}><Inline text={h}/></th>)}</tr></thead>
        <tbody>{b.rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}><Inline text={c}/></td>)}</tr>)}</tbody>
      </table>;
    }
  })}</>;
}
