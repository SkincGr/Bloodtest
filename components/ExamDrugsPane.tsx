"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type DrugOption = { id: number; name: string; strength: string | null; form: string | null };
export type DrugLink = {
  id: number;
  drugId: number;
  startDate: string; // YYYY-MM-DD
  endDate: string | null;
  frequency: string | null;
  dose: string | null;
  route: string | null;
  sideEffects: string | null;
  notes: string | null;
  prescriber: string | null;
};

type Values = { drugId: string; startDate: string; endDate: string; frequency: string; dose: string; route: string; sideEffects: string; notes: string; prescriber: string };
const fmt = (d: string) => d.split("-").reverse().join("/");
const label = (d: DrugOption) => d.name + ([d.strength, d.form].filter(Boolean).length ? ` (${[d.strength, d.form].filter(Boolean).join(", ")})` : "");

// Φάρμακα tab of a record: the drugs taken for it, each with its own start / end / frequency / dose / side effects / notes.
export default function ExamDrugsPane({ examId, examDate, drugs, links }: { examId: number; examDate: string; drugs: DrugOption[]; links: DrugLink[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set()); // rows whose details are open
  const [v, setV] = useState<Values | null>(null);
  const [busy, setBusy] = useState<number | "form" | null>(null);
  const [error, setError] = useState("");

  const open = (key: number | "new") => {
    const l = key === "new" ? null : links.find((x) => x.id === key)!;
    setEditing(key);
    setError("");
    setV({
      drugId: l ? String(l.drugId) : "",
      startDate: l?.startDate ?? examDate,
      endDate: l?.endDate ?? "",
      frequency: l?.frequency ?? "",
      dose: l?.dose ?? "",
      route: l?.route ?? "",
      sideEffects: l?.sideEffects ?? "",
      notes: l?.notes ?? "",
      prescriber: l?.prescriber ?? "",
    });
  };
  const set = (k: keyof Values, val: string) => setV((cur) => (cur ? { ...cur, [k]: val } : cur));

  async function send(key: number | "form", url: string, method: string, body?: object) {
    setBusy(key);
    setError("");
    try {
      const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setError(j.error ?? "Αποτυχία αποθήκευσης");
      setEditing(null);
      router.refresh();
    } catch {
      setError("Σφάλμα δικτύου");
    } finally {
      setBusy(null);
    }
  }

  const save = () => v && send("form", editing === "new" ? "/api/exam-drugs" : `/api/exam-drugs/${editing}`, editing === "new" ? "POST" : "PATCH",
    editing === "new" ? { examId, ...v } : v);

  const form = v && (
    <form className="addform" onSubmit={(e) => { e.preventDefault(); save(); }} style={{ margin: "8px 0" }}>
      <label>Φάρμακο
        <select required value={v.drugId} onChange={(e) => set("drugId", e.target.value)}>
          <option value="">— διάλεξε —</option>
          {drugs.map((d) => <option key={d.id} value={d.id}>{label(d)}</option>)}
        </select>
      </label>
      <label>Συχνότητα
        <input maxLength={200} value={v.frequency} placeholder="π.χ. 1 το πρωί, κάθε 8 ώρες" onChange={(e) => set("frequency", e.target.value)} />
      </label>
      <label>Έναρξη
        <input type="date" required value={v.startDate} onChange={(e) => set("startDate", e.target.value)} />
      </label>
      <label>Λήξη (κενό = συνεχίζεται)
        <input type="date" min={v.startDate} value={v.endDate} onChange={(e) => set("endDate", e.target.value)} />
      </label>
      <label>Δόση
        <input maxLength={200} value={v.dose} placeholder="π.χ. 2 δισκία" onChange={(e) => set("dose", e.target.value)} />
      </label>
      <label>Τρόπος λήψης
        <input maxLength={100} value={v.route} placeholder="από το στόμα, ένεση, τοπικά…" onChange={(e) => set("route", e.target.value)} />
      </label>
      <label>Ιατρός
        <input maxLength={200} value={v.prescriber} onChange={(e) => set("prescriber", e.target.value)} />
      </label>
      <span />
      <label style={{ gridColumn: "1 / -1" }}>Παρενέργειες που εμφανίστηκαν
        <textarea rows={2} maxLength={2000} value={v.sideEffects} onChange={(e) => set("sideEffects", e.target.value)} />
      </label>
      <label style={{ gridColumn: "1 / -1" }}>Παρατηρήσεις
        <textarea rows={2} maxLength={2000} value={v.notes} onChange={(e) => set("notes", e.target.value)} />
      </label>
      <div className="row" style={{ gridColumn: "1 / -1" }}>
        <button type="submit" disabled={busy === "form"}>{busy === "form" ? "Φύλαξη…" : "Φύλαξη"}</button>
        <button type="button" className="ghost" onClick={() => { setEditing(null); setError(""); }}>Άκυρο</button>
        {error && <span className="bad">{error}</span>}
      </div>
    </form>
  );

  return (
    <>
      {links.length === 0 && editing !== "new" && <p className="muted">Δεν υπάρχουν φάρμακα σε αυτή την εγγραφή.</p>}
      {links.length > 0 && (
        <div className="druggrid druggrid-head muted small">
          <span /><span>Εμπορική ονομασία</span><span>Συχνότητα</span><span>Δόση</span><span />
        </div>
      )}
      {links.map((l) => {
        if (editing === l.id) return <div key={l.id}>{form}</div>;
        const d = drugs.find((x) => x.id === l.drugId);
        const more: [string, string | null][] = [
          ["Περίοδος", `${fmt(l.startDate)} – ${l.endDate ? fmt(l.endDate) : "συνεχίζεται"}`],
          ["Περιεκτικότητα / μορφή", d ? [d.strength, d.form].filter(Boolean).join(", ") : null],
          ["Τρόπος λήψης", l.route], ["Ιατρός", l.prescriber], ["Παρενέργειες", l.sideEffects], ["Παρατηρήσεις", l.notes],
        ];
        const isOpen = expanded.has(l.id);
        return (
          <div key={l.id} style={{ borderBottom: "1px solid var(--line)", padding: "6px 0" }}>
            <div className="druggrid">
              <button type="button" className="ghost" aria-expanded={isOpen} title={isOpen ? "Απόκρυψη λεπτομερειών" : "Λεπτομέρειες"}
                style={{ padding: "0 6px" }}
                onClick={() => setExpanded((cur) => { const n = new Set(cur); if (!n.delete(l.id)) n.add(l.id); return n; })}>
                {isOpen ? "▾" : "▸"}
              </button>
              <strong>{d?.name ?? "—"}</strong>
              <span>{l.frequency ?? "—"}</span>
              <span>{l.dose ?? "—"}</span>
              <span className="row" style={{ margin: 0, flexWrap: "nowrap" }}>
                <button type="button" className="ghost" disabled={busy != null} onClick={() => open(l.id)}>Επεξεργασία</button>
                <button type="button" className="ghost" disabled={busy != null}
                  onClick={() => confirm(`Να αφαιρεθεί το φάρμακο «${d?.name ?? ""}» από αυτή την εγγραφή;`) && send(l.id, `/api/exam-drugs/${l.id}`, "DELETE")}>
                  🗑 Αφαίρεση
                </button>
              </span>
            </div>
            {isOpen && (
              <dl className="details" style={{ margin: "8px 0 4px 32px" }}>
                {more.filter(([, val]) => val).map(([k, val]) => (
                  <div key={k}><dt className="muted">{k}</dt><dd style={{ fontWeight: 400, whiteSpace: "pre-wrap" }}>{val}</dd></div>
                ))}
              </dl>
            )}
          </div>
        );
      })}
      {editing == null && error && <p className="bad">{error}</p>}
      {editing === "new" ? (
        form
      ) : drugs.length === 0 ? (
        <p className="muted small">Δεν υπάρχουν φάρμακα στη λίστα. Πρόσθεσε από <Link href="/exams/import">Εισαγωγή → Φάρμακα</Link>.</p>
      ) : (
        <div className="row" style={{ marginTop: 12 }}>
          <button type="button" className="ghost" disabled={editing != null} onClick={() => open("new")}>+ Προσθήκη φαρμάκου</button>
        </div>
      )}
    </>
  );
}
