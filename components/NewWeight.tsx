"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import WeightCalendar from "./WeightCalendar";
import { MAX_KG, MIN_KG, parseWeightCsv, type CsvIssue, type CsvRow } from "@/lib/weightCsv";

type Person = { name: string; height: number };
type Result = { ok: boolean; text: string };

const fmt = (d: string) => d.split("-").reverse().join("/");
const show = (w: number) => String(Number(w.toFixed(2))); // 95.4, 90.65 (not rounded to 1 decimal)
const todayAthens = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Athens" });

// "Νέα μέτρηση": the weight is added by hand (calendar + slider) or from a CSV file.
export default function NewWeight({ persons, chartLink = true, manualOnly = false }: { persons: Person[]; chartLink?: boolean; manualOnly?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"manual" | "csv">("manual");
  const [height, setHeight] = useState(persons[0]?.height);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(0); // bumps after a save so the calendar marks are read again

  // manual
  const max = todayAthens();
  const [date, setDate] = useState(max);
  const [month, setMonth] = useState(max.slice(0, 7));
  const [marks, setMarks] = useState<Record<string, number>>({});
  const [text, setText] = useState("80.0");
  const [base, setBase] = useState(80); // the latest stored weight: where the slider rests when the box is empty
  const [span, setSpan] = useState<{ min: number; max: number } | null>(null); // lowest / highest weight of the person
  const [replace, setReplace] = useState<number | null>(null); // weight already stored for the day, waiting for a confirmation
  const askedFor = useRef<number | undefined>(undefined);

  // csv
  const [file, setFile] = useState("");
  const [csv, setCsv] = useState<{ rows: CsvRow[]; issues: CsvIssue[] } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!height) return;
    let stale = false;
    fetch(`/api/weight?height=${height}&month=${month}`)
      .then((r) => r.json())
      .then((j) => {
        if (stale || !j.days) return;
        setMarks(j.days);
        setSpan(j.min != null && j.max != null ? { min: j.min, max: j.max } : null);
        if (askedFor.current !== height) {
          // first read for this person: the weight of the chosen day, or an empty box when the day has none
          askedFor.current = height;
          setBase(j.last?.weight ?? 80);
          setText(j.days[date] != null ? show(j.days[date]) : "");
        }
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [height, month, saved]);

  const kg = parseFloat(text.replace(",", "."));
  const validKg = isFinite(kg) && kg >= MIN_KG && kg <= MAX_KG;
  // slider: from the person's lowest weight - 10 to their highest + 10 (±20 around the latest one when there is no history)
  const lo = Math.max(MIN_KG, span ? Math.floor(span.min) - 10 : Math.round(base) - 20);
  const hi = Math.min(MAX_KG, span ? Math.ceil(span.max) + 10 : Math.round(base) + 20);
  const name = persons.find((p) => p.height === height)?.name;

  async function post(body: object) {
    setBusy(true);
    try {
      const r = await fetch("/api/weight", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return { status: r.status, j: await r.json().catch(() => ({})) };
    } catch {
      return { status: 0, j: { error: "Σφάλμα δικτύου" } };
    } finally {
      setBusy(false);
    }
  }

  async function saveManual(replaceExisting = false) {
    setResult(null);
    const { status, j } = await post({ height, mode: "manual", replace: replaceExisting, rows: [{ date, weight: kg }] });
    if (status === 409) return setReplace(j.exists);
    setReplace(null);
    if (status !== 200) return setResult({ ok: false, text: j.error ?? "Σφάλμα" });
    setResult({ ok: true, text: `${j.updated ? "Ενημερώθηκε" : "Αποθηκεύτηκε"}: ${name}, ${fmt(date)}, ${kg} kg` });
    setSaved((n) => n + 1);
    router.refresh(); // other parts of the page that show the weights (the mobile page's table) read them again
  }

  async function readFile(f: File | undefined) {
    setResult(null);
    setCsv(null);
    setFile(f?.name ?? "");
    if (f) setCsv(parseWeightCsv(await f.text()));
  }

  async function saveCsv() {
    if (!csv?.rows.length) return;
    setResult(null);
    const { status, j } = await post({ height, mode: "csv", rows: csv.rows });
    if (status !== 200) return setResult({ ok: false, text: j.error ?? "Σφάλμα" });
    setResult({
      ok: true,
      text:
        `Προστέθηκαν ${j.added} μέρες` +
        (j.updated ? `, ενημερώθηκαν ${j.updated} (το αρχείο είχε χαμηλότερο βάρος)` : "") +
        (j.skipped ? `, παραλείφθηκαν ${j.skipped} (υπάρχει ήδη ίδιο ή χαμηλότερο βάρος την ίδια μέρα)` : ""),
    });
    setCsv(null);
    setFile("");
    if (input.current) input.current.value = "";
    setSaved((n) => n + 1);
    router.refresh();
  }

  if (!persons.length) return <p className="muted">Κανένα πρόσωπο δεν έχει ύψος· το ύψος συνδέει το πρόσωπο με τα βάρη του.</p>;

  const dates = csv?.rows.map((r) => r.date).sort();
  return (
    <div className="card" style={{ maxWidth: 760 }}>
      <div className="row">
        <label>Πρόσωπο{" "}
          <select value={height} onChange={(e) => { setHeight(Number(e.target.value)); setResult(null); setReplace(null); }}>
            {persons.map((p) => <option key={p.height} value={p.height}>{p.name}</option>)}
          </select>
        </label>
        {!manualOnly && <span role="radiogroup" aria-label="Τρόπος εισαγωγής">
          {([["manual", "Manual"], ["csv", "Εισαγωγή από CSV"]] as const).map(([k, label], n) => (
            <label key={k} style={{ marginLeft: n ? 14 : 0 }}>
              <input type="radio" name="mode" checked={mode === k} onChange={() => { setMode(k); setResult(null); setReplace(null); }} /> {label}
            </label>
          ))}
        </span>}
      </div>

      {mode === "manual" ? (
        <>
          <div className="newweight">
            <div>
              <div className="muted small" style={{ marginBottom: 4 }}>Ημερομηνία</div>
              <WeightCalendar value={date} max={max} marks={marks} onPick={(d) => {
                setDate(d);
                setResult(null);
                setReplace(null);
                setText(marks[d] != null ? show(marks[d]) : ""); // the weight of the day, or empty when it has none
              }} onMonth={setMonth} />
              <p className="small" style={{ margin: "6px 0 0" }}>
                {fmt(date)}
                {marks[date] != null && <span className="muted"> · υπάρχει ήδη {marks[date]} kg</span>}
              </p>
            </div>
            <div>
              <div className="muted small" style={{ marginBottom: 4 }}>Βάρος</div>
              <div className="row" style={{ marginBottom: 6 }}>
                <input type="number" step="0.1" min={MIN_KG} max={MAX_KG} value={text} aria-label="Βάρος σε kg"
                  style={{ width: 100, fontSize: 18 }} onChange={(e) => { setText(e.target.value); setReplace(null); }} />
                <span>kg</span>
              </div>
              <input type="range" className="kgslider" min={lo} max={hi} step={0.1} aria-label="Βάρος (slider)"
                value={validKg ? Math.min(hi, Math.max(lo, kg)) : base}
                onChange={(e) => { setText(Number(e.target.value).toFixed(1)); setReplace(null); }} />
              <div className="row small muted" style={{ justifyContent: "space-between", margin: 0 }}>
                <span>{lo}</span><span>{hi}</span>
              </div>
            </div>
          </div>

          {replace != null ? (
            <div className="confirm">
              <p>
                Για <strong>{name}</strong> στις <strong>{fmt(date)}</strong> υπάρχει ήδη <strong>{replace} kg</strong>.
                Να αντικατασταθεί με <strong>{kg} kg</strong>;
              </p>
              <div className="row">
                <button disabled={busy} onClick={() => saveManual(true)}>Ναι, αντικατάσταση</button>
                <button className="ghost" onClick={() => setReplace(null)}>Όχι</button>
              </div>
            </div>
          ) : (
            <div className="row" style={{ marginTop: 12 }}>
              <button disabled={busy || !validKg} onClick={() => saveManual()}>{busy ? "Αποθήκευση…" : "Αποθήκευση"}</button>
              {!validKg && <span className="muted small">Βάρος {MIN_KG}–{MAX_KG} kg</span>}
            </div>
          )}
        </>
      ) : (
        <>
          <p className="muted small" style={{ marginTop: 0 }}>
            Αρχείο CSV με δύο στήλες: <b>ημερομηνία, κιλά</b> (π.χ. <code>03/11/2026;83,5</code> ή <code>2026-11-03,83.5</code>).
            Η πρώτη γραμμή μπορεί να είναι επικεφαλίδα. Αν το βάρος έχει δεκαδικό κόμμα, χώρισε τις στήλες με «;».
            Όπως και στο Access, για κάθε μέρα κρατιέται το χαμηλότερο βάρος.
          </p>
          <div className="row">
            <input ref={input} type="file" accept=".csv,.txt,text/csv,text/plain" onChange={(e) => readFile(e.target.files?.[0])} />
          </div>
          {csv && (
            <>
              <p style={{ margin: "6px 0" }}>
                <strong>{file}</strong>: {csv.rows.length} έγκυρες γραμμές
                {dates?.length ? ` (${fmt(dates[0])} – ${fmt(dates[dates.length - 1])})` : ""}
                {csv.issues.length > 0 && <span className="bad"> · {csv.issues.length} γραμμές με πρόβλημα</span>}
              </p>
              {csv.issues.length > 0 && (
                <ul className="small bad" style={{ margin: "0 0 8px", paddingLeft: 18, fontWeight: 400 }}>
                  {csv.issues.slice(0, 8).map((i) => <li key={i.line}>γραμμή {i.line} «{i.text}»: {i.why}</li>)}
                  {csv.issues.length > 8 && <li>… και άλλες {csv.issues.length - 8}</li>}
                </ul>
              )}
              {csv.rows.length > 0 && (
                <div className="tablewrap" style={{ maxHeight: 220, overflowY: "auto" }}>
                  <table>
                    <thead><tr><th>Ημερομηνία</th><th className="num">kg</th></tr></thead>
                    <tbody>
                      {csv.rows.slice(0, 8).map((r, k) => <tr key={k}><td>{fmt(r.date)}</td><td className="num">{r.weight}</td></tr>)}
                      {csv.rows.length > 8 && <tr><td colSpan={2} className="muted small">… και άλλες {csv.rows.length - 8}</td></tr>}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="row" style={{ marginTop: 12 }}>
                <button disabled={busy || !csv.rows.length} onClick={saveCsv}>
                  {busy ? "Εισαγωγή…" : `Εισαγωγή για ${name}`}
                </button>
                {csv.issues.length > 0 && csv.rows.length > 0 && <span className="muted small">οι γραμμές με πρόβλημα θα παραλειφθούν</span>}
              </div>
            </>
          )}
        </>
      )}

      {result && (
        <div className="row" style={{ marginTop: 12 }}>
          <span className={result.ok ? "ok" : "bad"}>{result.text}</span>
          {result.ok && chartLink && <Link href={`/weight?height=${height}`}>Άνοιγμα στο Γράφημα →</Link>}
        </div>
      )}
    </div>
  );
}
