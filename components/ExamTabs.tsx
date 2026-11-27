"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import RichTextField from "./RichTextField";
import ExamDrugsPane, { type DrugLink, type DrugOption } from "./ExamDrugsPane";

export type EditableExam = {
  id: number;
  personId: number;
  date: string; // YYYY-MM-DD
  title: string;
  text: string | null;
  analysis: string | null;
  groupId: number | null;
  caseId: number | null;
  hasPdf: boolean;
  pdfName: string | null;
};
type Named = { id: number; name: string }[];

type Tab = "details" | "text" | "drugs" | "analysis" | "pdf";
const TABS: { id: Tab; label: string }[] = [
  { id: "details", label: "Κάρτα" },
  { id: "text", label: "Γνωμάτευση" },
  { id: "drugs", label: "Φάρμακα" },
  { id: "analysis", label: "Ανάλυση" },
  { id: "pdf", label: "Πρότυπο" },
];

// Saves the content of one tab only (PATCH with part=<tab>) and refreshes the page data.
function useSavePart(examId: number, part: Tab, onSaved: (saved: FormData) => void | "navigated") {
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
      if (onSaved(fd) !== "navigated") router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Αποτυχία αποθήκευσης");
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, save };
}

// Κάρτα tab: person, date, title, group, case. Επεξεργασία → form → Φύλαξη.
function DetailsPane({ exam, persons, groups, cases }: { exam: EditableExam; persons: Named; groups: Named; cases: Named }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [delError, setDelError] = useState("");
  const { busy, error, setError, save } = useSavePart(exam.id, "details", (fd) => {
    setEditing(false);
    const person = Number(fd.get("person"));
    if (person === exam.personId) return;
    router.push(`/exams/archive?person=${person}&id=${exam.id}`); // the record now belongs to someone else
    return "navigated";
  });
  async function remove() {
    setDeleting(true);
    setDelError("");
    try {
      const res = await fetch(`/api/general-exam/${exam.id}`, { method: "DELETE" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error ?? "Αποτυχία διαγραφής");
      router.replace(`/exams/archive?person=${exam.personId}`); // the record is gone: back to the list (fetched fresh)
    } catch (err) {
      setDelError(err instanceof Error ? err.message : "Αποτυχία διαγραφής");
      setDeleting(false);
    }
  }
  const name = (list: Named, id: number | null) => list.find((x) => x.id === id)?.name ?? "—";
  const rows: [string, string][] = [
    ["Πρόσωπο", name(persons, exam.personId)],
    ["Ημερομηνία", exam.date.split("-").reverse().join("/")],
    ["Τίτλος", exam.title],
    ["Ομάδα", name(groups, exam.groupId)],
    ["Υπόθεση", name(cases, exam.caseId)],
  ];
  return editing ? (
    <form className="addform" onSubmit={save} style={{ margin: 0 }}>
      <label>Πρόσωπο
        <select name="person" required defaultValue={exam.personId}>
          {persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label>Ημερομηνία
        <input type="date" name="date" required defaultValue={exam.date} />
      </label>
      <label>Τίτλος
        <input name="title" required maxLength={300} defaultValue={exam.title} />
      </label>
      <label>Ομάδα
        <select name="group" defaultValue={exam.groupId ?? ""}>
          <option value="">— καμία —</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </label>
      <label>Υπόθεση
        <select name="case" defaultValue={exam.caseId ?? ""}>
          <option value="">— καμία —</option>
          {cases.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <div className="row">
        <button type="submit" disabled={busy}>{busy ? "Φύλαξη…" : "Φύλαξη"}</button>
        <button type="button" className="ghost" onClick={() => { setEditing(false); setError(""); }}>Άκυρο</button>
        {error && <span className="bad">{error}</span>}
      </div>
    </form>
  ) : (
    <>
      <dl className="details">
        {rows.map(([k, v]) => (
          <div key={k}><dt className="muted">{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <div className="row" style={{ marginTop: 16 }}>
        <button type="button" className="ghost" disabled={confirming} onClick={() => setEditing(true)}>Επεξεργασία</button>
        <button type="button" className="ghost" disabled={confirming} onClick={() => setConfirming(true)}>🗑 Διαγραφή εγγραφής</button>
      </div>
      {confirming && (
        <div className="confirm">
          <p>
            Να διαγραφεί η εγγραφή <strong>«{exam.title}»</strong> ({exam.date.split("-").reverse().join("/")}); Θα χαθούν το κείμενο, η ανάλυση
            και το PDF της. Δεν αναιρείται.
          </p>
          <div className="row">
            <button type="button" disabled={deleting} onClick={remove}>{deleting ? "Διαγραφή…" : "Ναι, διαγραφή"}</button>
            <button type="button" className="ghost" disabled={deleting} onClick={() => { setConfirming(false); setDelError(""); }}>Όχι</button>
            {delError && <span className="bad">{delError}</span>}
          </div>
        </div>
      )}
    </>
  );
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
          {html ? <div dangerouslySetInnerHTML={{ __html: html }} /> : <p className="muted">Δεν υπάρχει {label.toLowerCase()}.</p>}
          <div className="row" style={{ marginTop: 12 }}>
            <button type="button" className="ghost" onClick={() => setEditing(true)}>Επεξεργασία</button>
          </div>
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
      {exam.hasPdf ? (
        <>
          <p className="muted small" style={{ margin: "0 0 8px" }}>
            {exam.pdfName} <a href={src} target="_blank" rel="noreferrer">Άνοιγμα σε νέα καρτέλα ↗</a>
          </p>
          <iframe src={src} title="Πρότυπο (PDF)" style={{ width: "100%", height: "75vh", border: "1px solid var(--line)", borderRadius: 6 }} />
        </>
      ) : (
        <p className="muted">Δεν υπάρχει πρότυπο (PDF).</p>
      )}
      <div className="row" style={{ marginTop: 12 }}>
        <button type="button" className="ghost" onClick={() => setEditing(true)}>Επεξεργασία</button>
      </div>
    </>
  );
}

// The three tabs of a record in the archive: ΚΕΙΜΕΝΟ · ΑΝΑΛΥΣΗ · ΠΡΟΤΥΠΟ. Each one shows its content and has its own
// Επεξεργασία / Φύλαξη. The first tab, Κάρτα, holds the details of the record (person, date, title, group, case).
// All panels stay mounted (hidden when not selected), so an edit in progress survives switching tabs.
export default function ExamTabs({
  exam,
  textHtml,
  analysisHtml,
  persons,
  groups,
  cases,
  drugs,
  links,
}: {
  exam: EditableExam;
  textHtml: string; // already sanitized on the server
  analysisHtml: string;
  persons: Named;
  groups: Named;
  cases: Named;
  drugs: DrugOption[]; // the list of drugs to pick from
  links: DrugLink[]; // the drugs of this record
}) {
  const [tab, setTab] = useState<Tab>("details"); // a record opens on Κάρτα
  const [visited, setVisited] = useState<Set<Tab>>(new Set(["details"])); // the PDF viewer loads when first opened
  const pick = (t: Tab) => { setTab(t); setVisited(new Set(visited).add(t)); };

  return (
    <>
      <div className="examtabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`pane-${t.id}`}
            className={tab === t.id ? "on" : ""} onClick={() => pick(t.id)}>
            {t.label}{t.id === "drugs" && links.length > 0 ? ` (${links.length})` : ""}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="pane-details" aria-labelledby="tab-details" hidden={tab !== "details"} className="examtabpane">
        {visited.has("details") && <DetailsPane exam={exam} persons={persons} groups={groups} cases={cases} />}
      </div>
      <div role="tabpanel" id="pane-text" aria-labelledby="tab-text" hidden={tab !== "text"} className="examtabpane">
        <HtmlPane examId={exam.id} field="text" label="Γνωμάτευση" raw={exam.text} html={textHtml} />
      </div>
      <div role="tabpanel" id="pane-drugs" aria-labelledby="tab-drugs" hidden={tab !== "drugs"} className="examtabpane">
        {visited.has("drugs") && <ExamDrugsPane examId={exam.id} examDate={exam.date} drugs={drugs} links={links} />}
      </div>
      <div role="tabpanel" id="pane-analysis" aria-labelledby="tab-analysis" hidden={tab !== "analysis"} className="examtabpane">
        {visited.has("analysis") && <HtmlPane examId={exam.id} field="analysis" label="Ανάλυση" raw={exam.analysis} html={analysisHtml} />}
      </div>
      <div role="tabpanel" id="pane-pdf" aria-labelledby="tab-pdf" hidden={tab !== "pdf"} className="examtabpane">
        {visited.has("pdf") && <PdfPane exam={exam} />}
      </div>
    </>
  );
}
