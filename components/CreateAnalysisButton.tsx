"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

// [Create Analysis]: asks the server to read the Ιστορικό and what is new since the previous report (new exams, blood tests,
// weight change) and write a new health report. `since` = date of the previous report, shown in the tooltip and next to the button.
export default function CreateAnalysisButton({ personId, since }: { personId: number; since: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const create = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/health-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ person: personId }),
      });
      const text = await res.text();
      let j: { id?: number; error?: string; historyUpdated?: boolean } = {};
      try {
        j = JSON.parse(text);
      } catch {
        /* not JSON (e.g. a platform timeout page) */
      }
      if (!res.ok || !j.id) {
        throw new Error(
          j.error ?? (res.status === 504 || res.status === 408 ? "Η ανάλυση άργησε πολύ (timeout). Δοκίμασε ξανά." : `Αποτυχία (${res.status})`),
        );
      }
      router.push(`/illnesses?person=${personId}&report=${j.id}${j.historyUpdated ? "&history=1" : ""}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Αποτυχία");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={create} disabled={busy}
        title={since
          ? `Διαβάζει το Ιστορικό και ό,τι είναι νέο από ${since}: νέες εξετάσεις, αιματολογικές εξετάσεις και μεταβολή βάρους, και γράφει νέο Health Report. Προσθέτει και μια περίληψη στο τέλος του Ιστορικού`
          : "Διαβάζει το Ιστορικό, τις πρόσφατες εξετάσεις, τις τελευταίες μετρήσεις αίματος και το βάρος και γράφει το πρώτο Health Report. Προσθέτει και μια περίληψη στο τέλος του Ιστορικού"}>
        {busy ? "Δημιουργία…" : "Create Analysis"}
      </button>
      {!busy && !error && <span className="muted small">{since ? `Νέα από ${since}` : "Πρώτη αναφορά"}</span>}
      {busy && <span className="muted small">Μπορεί να πάρει έως και ένα λεπτό.</span>}
      {error && <span className="bad">{error}</span>}
    </>
  );
}
