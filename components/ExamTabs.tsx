"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import EditGeneralExam, { type EditableExam } from "./EditGeneralExam";
import RichTextField from "./RichTextField";

type Tab = "text" | "analysis" | "pdf";
const TABS: { id: Tab; label: string }[] = [
  { id: "text", label: "Κείμενο" },
  { id: "analysis", label: "Ανάλυση" },
  { id: "pdf", label: "Πρότυπο" },
];

// Saves the content of one tab only (PATCH with part=<tab>) and refreshes the page data.
function useSavePart(examId: number, part: Tab, onSaved: () => void) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("part", part);
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/general-exam/${examId}`, { method: "PATCH", body: fd });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error ?? "Αποτυχία αποθήκευσης");
      onSaved();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Αποτυχία αποθήκευσης");
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, save };
}

// Text / Analysis tab: the HTML, with Επεξεργασία → editor → Φύλαξη.
function HtmlPane({ examId, field, label, raw, html }: { examId: number; field: "text" | "analysis"; label: string; raw: string | null; html: string }) {
  const [editing, setEditing] = useState(false);
  const { busy, error, setError, save } = useSavePart(examId, field, () => setEditing(false));
  return (
    <>
      {editing ? (
        <form onSubmit={save}>
          <RichTextField name={field} label={label} initialHtml={raw ?? ""} minHeight={field === "text" ? 220 : 160} />
          <div className="row" style={{ marginTop: 10 }}>
            <button type="submit" disabled={busy}>{busy ? "Φύλαξη…" : "Φύλαξη"}</button>
            <button type="button" className="ghost" onClick={() => { setEditing(false); setError(""); }}>Άκυρο</button>
            {error && <span className="bad">{error}</span>}
          </div>
        </form>
      ) : (
        <>
          <div className="row" style={{ marginBottom: 8 }}>
            <button type="button" className="ghost" onClick={() => setEditing(true)}>Επεξεργασία</button>
          </div>
          {html ? <div dangerouslySetInnerHTML={{ __html: html }} /> : <p className="muted">Δεν υπάρχει {label.toLowerCase()}.</p>}
        </>
      )}
    </>
  );
}

// Πρότυπο tab: the stored PDF, with Επεξεργασία → replace / remove → Φύλαξη.
function PdfPane({ exam }: { exam: EditableExam }) {
  const [editing, setEditing] = useState(false);
  const [rev, setRev] = useState(0); // reloads the viewer after a change
  const [picked, setPicked] = useState(false);
  const [remove, setRemove] = useState(false);
  const { busy, error, setError, save } = useSavePart(exam.id, "pdf", () => { setEditing(false); setPicked(false); setRemove(false); setRev((r) => r + 1); });
  const src = `/api/general-exam/${exam.id}?v=${rev}`;
  return editing ? (
    <form onSubmit={save}>
      <label className="muted" style={{ display: "block", fontSize: 13 }}>{exam.hasPdf ? "Αντικατάσταση PDF" : "Πρωτότυπο (PDF)"}
        <input type="file" name="prototype" accept="application/pdf,.pdf" style={{ display: "block", marginTop: 4 }}
          onChange={(e) => setPicked((e.target.files?.length ?? 0) > 0)} />
      </label>
      {exam.hasPdf && (
        <label className="relchk">
          <input type="checkbox" name="removePdf" checked={remove} onChange={(e) => setRemove(e.target.checked)} /> Αφαίρεση του τρέχοντος PDF{exam.pdfName ? ` (${exam.pdfName})` : ""}
        </label>
      )}
      <div className="row" style={{ marginTop: 10 }}>
        <button type="submit" disabled={busy || !(picked || remove)}>{busy ? "Φύλαξη…" : "Φύλαξη"}</button>
        <button type="button" className="ghost" onClick={() => { setEditing(false); setPicked(false); setRemove(false); setError(""); }}>Άκυρο</button>
        {error && <span className="bad">{error}</span>}
      </div>
    </form>
  ) : (
    <>
      <div className="row" style={{ marginBottom: 8 }}>
        <button type="button" className="ghost" onClick={() => setEditing(true)}>Επεξεργασία</button>
        {exam.hasPdf && (
          <span className="muted small">
            {exam.pdfName} <a href={src} target="_blank" rel="noreferrer">Άνοιγμα σε νέα καρτέλα ↗</a>
          </span>
        )}
      </div>
      {exam.hasPdf ? (
        <iframe src={src} title="Πρότυπο (PDF)" style={{ width: "100%", height: "75vh", border: "1px solid var(--line)", borderRadius: 6 }} />
      ) : (
        <p className="muted">Δεν υπάρχει πρότυπο (PDF).</p>
      )}
    </>
  );
}

// The three tabs of a record in the archive: ΚΕΙΜΕΝΟ · ΑΝΑΛΥΣΗ · ΠΡΟΤΥΠΟ. Each one shows its content and has its own
// Επεξεργασία / Φύλαξη. "Στοιχεία" edits the rest of the record (person, date, title, group, case) in the full form.
// All panels stay mounted (hidden when not selected), so an edit in progress survives switching tabs.
export default function ExamTabs({
  exam,
  textHtml,
  analysisHtml,
  persons,
  groups,
  cases,
}: {
  exam: EditableExam;
  textHtml: string; // already sanitized on the server
  analysisHtml: string;
  persons: { id: number; name: string }[];
  groups: { id: number; name: string }[];
  cases: { id: number; name: string }[];
}) {
  const [tab, setTab] = useState<Tab>("text");
  const [visited, setVisited] = useState<Set<Tab>>(new Set(["text"])); // the PDF viewer loads when first opened
  const [details, setDetails] = useState(false);
  const pick = (t: Tab) => { setTab(t); setVisited(new Set(visited).add(t)); };

  return (
    <>
      <div className="examtabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`pane-${t.id}`}
            className={tab === t.id ? "on" : ""} onClick={() => pick(t.id)}>
            {t.label}
          </button>
        ))}
        <span style={{ flex: 1 }} />
        <button type="button" className="ghost" onClick={() => setDetails(true)} title="Πρόσωπο, ημερομηνία, τίτλος, ομάδα, υπόθεση">Στοιχεία</button>
      </div>

      <div role="tabpanel" id="pane-text" aria-labelledby="tab-text" hidden={tab !== "text"} className="examtabpane">
        <HtmlPane examId={exam.id} field="text" label="Κείμενο" raw={exam.text} html={textHtml} />
      </div>
      <div role="tabpanel" id="pane-analysis" aria-labelledby="tab-analysis" hidden={tab !== "analysis"} className="examtabpane">
        {visited.has("analysis") && <HtmlPane examId={exam.id} field="analysis" label="Ανάλυση" raw={exam.analysis} html={analysisHtml} />}
      </div>
      <div role="tabpanel" id="pane-pdf" aria-labelledby="tab-pdf" hidden={tab !== "pdf"} className="examtabpane">
        {visited.has("pdf") && <PdfPane exam={exam} />}
      </div>

      <EditGeneralExam exam={exam} persons={persons} groups={groups} cases={cases} open={details} onClose={() => setDetails(false)} />
    </>
  );
}
