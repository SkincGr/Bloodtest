"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Group = { id: number; name: string; count: number };

// A list of names the exams can be filed under (groups, cases): rename one, or add a new one.
// The exam forms pick up the change after the refresh.
export default function ExamLookups({
  groups,
  api,
  title,
  addLabel,
  placeholder,
  added,
}: {
  groups: Group[];
  api: string; // e.g. "/api/exam-groups"
  title: string; // e.g. "Ομάδες"
  addLabel: string; // e.g. "Προσθήκη ομάδας"
  placeholder: string; // e.g. "Νέα ομάδα…"
  added: string; // e.g. "Προστέθηκε η ομάδα"
}) {
  const router = useRouter();
  const [names, setNames] = useState<Record<number, string>>({});
  const [fresh, setFresh] = useState("");
  const [busy, setBusy] = useState<number | "new" | null>(null);
  const [msg, setMsg] = useState<{ key: number | "new"; ok: boolean; text: string } | null>(null);

  async function send(key: number | "new", url: string, method: string, name: string) {
    setBusy(key);
    setMsg(null);
    try {
      const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setMsg({ key, ok: false, text: j.error ?? "Αποτυχία αποθήκευσης" });
      setMsg({ key, ok: true, text: key === "new" ? `${added} «${j.name}»` : "Αποθηκεύτηκε" });
      if (key === "new") setFresh("");
      else setNames(({ [key]: _, ...rest }) => rest);
      router.refresh();
    } catch {
      setMsg({ key, ok: false, text: "Σφάλμα δικτύου" });
    } finally {
      setBusy(null);
    }
  }

  const note = (key: number | "new") => msg?.key === key && <span className={msg.ok ? "ok small" : "bad small"}>{msg.text}</span>;

  return (
    <details className="card">
      <summary style={{ cursor: "pointer", fontWeight: 600 }}>{title} ({groups.length})</summary>
      <p className="muted small">Άλλαξε ένα όνομα ή πρόσθεσε νέο. Οι εγγραφές το κρατούν όταν αλλάζει το όνομα.</p>
      {groups.map((g) => {
        const value = names[g.id] ?? g.name;
        const changed = value.replace(/\s+/g, " ").trim() !== g.name.trim(); // a stray trailing space in the stored name is not a change
        return (
          <div className="row" key={g.id} style={{ marginBottom: 6 }}>
            <input value={value} maxLength={100} aria-label={`Όνομα ${g.name}`} style={{ minWidth: 240 }}
              onChange={(e) => setNames({ ...names, [g.id]: e.target.value })} />
            <button type="button" disabled={!changed || busy === g.id} onClick={() => send(g.id, `${api}/${g.id}`, "PATCH", value)}>
              {busy === g.id ? "Αποθήκευση…" : "Αποθήκευση"}
            </button>
            {changed && <button type="button" className="chartbtn" onClick={() => setNames(({ [g.id]: _, ...rest }) => rest)}>Άκυρο</button>}
            <span className="muted small">{g.count} {g.count === 1 ? "εγγραφή" : "εγγραφές"}</span>
            {note(g.id)}
          </div>
        );
      })}
      <div className="row" style={{ marginTop: 10 }}>
        <input value={fresh} maxLength={100} placeholder={placeholder} aria-label={placeholder} style={{ minWidth: 240 }}
          onChange={(e) => setFresh(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && fresh.trim() && busy == null && send("new", api, "POST", fresh)} />
        <button type="button" disabled={!fresh.trim() || busy === "new"} onClick={() => send("new", api, "POST", fresh)}>
          {busy === "new" ? "Προσθήκη…" : addLabel}
        </button>
        {note("new")}
      </div>
    </details>
  );
}
