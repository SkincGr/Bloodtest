"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type Drug = {
  id: number;
  name: string;
  substance: string | null;
  form: string | null;
  strength: string | null;
  category: string | null;
  notes: string | null;
  uses: number; // how many records use it
};

type Values = Record<"name" | "substance" | "form" | "strength" | "category" | "notes", string>;
const FIELDS: { key: keyof Values; label: string; wide?: boolean; area?: boolean }[] = [
  { key: "name", label: "Όνομα (εμπορικό)" },
  { key: "substance", label: "Δραστική ουσία" },
  { key: "form", label: "Μορφή (δισκίο, κάψουλα, ένεση…)" },
  { key: "strength", label: "Περιεκτικότητα (π.χ. 100 mg)" },
  { key: "category", label: "Κατηγορία / ένδειξη" },
  { key: "notes", label: "Σημειώσεις", wide: true, area: true },
];
const EMPTY: Values = { name: "", substance: "", form: "", strength: "", category: "", notes: "" };
const toValues = (d: Drug): Values => ({
  name: d.name, substance: d.substance ?? "", form: d.form ?? "", strength: d.strength ?? "", category: d.category ?? "", notes: d.notes ?? "",
});

// The list of drugs (Φάρμακα): add a new one, edit or delete one (a drug used by a record can't be deleted).
// The Φάρμακα tab of a record picks from this list.
export default function DrugsManager({ drugs }: { drugs: Drug[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [values, setValues] = useState<Values>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const open = (key: number | "new") => {
    setEditing(key);
    setMsg(null);
    setValues(key === "new" ? EMPTY : toValues(drugs.find((d) => d.id === key)!));
  };

  async function call(url: string, method: string, body?: Values) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setMsg({ ok: false, text: j.error ?? "Αποτυχία αποθήκευσης" });
      setMsg({ ok: true, text: method === "DELETE" ? "Διαγράφηκε" : "Αποθηκεύτηκε" });
      setEditing(null);
      router.refresh();
    } catch {
      setMsg({ ok: false, text: "Σφάλμα δικτύου" });
    } finally {
      setBusy(false);
    }
  }

  const form = (
    <div className="addform" style={{ margin: "8px 0 14px", padding: 12, border: "1px solid var(--line)", borderRadius: 8 }}>
      {FIELDS.map((f) => (
        <label key={f.key} style={f.wide ? { gridColumn: "1 / -1" } : undefined}>{f.label}
          {f.area ? (
            <textarea rows={2} maxLength={2000} value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
          ) : (
            <input maxLength={f.key === "name" ? 100 : 200} value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
          )}
        </label>
      ))}
      <div className="row" style={{ gridColumn: "1 / -1" }}>
        <button type="button" disabled={busy || !values.name.trim()}
          onClick={() => call(editing === "new" ? "/api/drugs" : `/api/drugs/${editing}`, editing === "new" ? "POST" : "PATCH", values)}>
          {busy ? "Φύλαξη…" : "Φύλαξη"}
        </button>
        <button type="button" className="ghost" disabled={busy} onClick={() => { setEditing(null); setMsg(null); }}>Άκυρο</button>
        {msg && !msg.ok && <span className="bad small">{msg.text}</span>}
      </div>
    </div>
  );

  return (
    <details className="card">
      <summary style={{ cursor: "pointer", fontWeight: 600 }}>Φάρμακα ({drugs.length})</summary>
      <p className="muted small">Η λίστα των φαρμάκων. Από εδώ προσθέτεις και διορθώνεις φάρμακα· στο tab «Φάρμακα» κάθε εγγραφής διαλέγεις από αυτά.</p>
      {drugs.map((d) =>
        editing === d.id ? (
          <div key={d.id}>{form}</div>
        ) : (
          <div className="row" key={d.id} style={{ marginBottom: 6 }}>
            <strong>{d.name}</strong>
            <span className="muted small">{[d.strength, d.form, d.substance, d.category].filter(Boolean).join(" · ")}</span>
            <span className="muted small">{d.uses} {d.uses === 1 ? "εγγραφή" : "εγγραφές"}</span>
            <button type="button" className="ghost" disabled={busy} onClick={() => open(d.id)}>Επεξεργασία</button>
            <button type="button" className="ghost" disabled={busy || d.uses > 0} title={d.uses ? "Χρησιμοποιείται σε εγγραφές" : undefined}
              onClick={() => confirm(`Διαγραφή του φαρμάκου «${d.name}»;`) && call(`/api/drugs/${d.id}`, "DELETE")}>
              🗑
            </button>
          </div>
        ),
      )}
      {editing === "new" ? (
        form
      ) : (
        <div className="row" style={{ marginTop: 10 }}>
          <button type="button" disabled={busy} onClick={() => open("new")}>Προσθήκη φαρμάκου</button>
          {msg && <span className={msg.ok ? "ok small" : "bad small"}>{msg.text}</span>}
        </div>
      )}
    </details>
  );
}
