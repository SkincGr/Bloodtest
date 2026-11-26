"use client";
import { useState } from "react";

const MONTHS = ["Ιανουάριος", "Φεβρουάριος", "Μάρτιος", "Απρίλιος", "Μάιος", "Ιούνιος", "Ιούλιος", "Αύγουστος", "Σεπτέμβριος", "Οκτώβριος", "Νοέμβριος", "Δεκέμβριος"];
const WEEKDAYS = ["Δευ", "Τρί", "Τετ", "Πέμ", "Παρ", "Σάβ", "Κυρ"];
const pad = (n: number) => String(n).padStart(2, "0");

// Monthly calendar for picking a day (YYYY-MM-DD). Days after `max` can't be picked; days in `marks` already have a weight.
export default function WeightCalendar({
  value,
  max,
  marks,
  onPick,
  onMonth,
}: {
  value: string;
  max: string;
  marks: Record<string, number>;
  onPick: (day: string) => void;
  onMonth: (month: string) => void; // "YYYY-MM", called when the shown month changes
}) {
  const [shown, setShown] = useState(value.slice(0, 7));
  const y = Number(shown.slice(0, 4));
  const m = Number(shown.slice(5, 7));
  const go = (delta: number) => {
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    const next = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
    setShown(next);
    onMonth(next);
  };

  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday first
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];

  return (
    <div className="cal" role="group" aria-label="Ημερολόγιο">
      <div className="calhead">
        <button type="button" className="ghost" onClick={() => go(-1)} aria-label="Προηγούμενος μήνας">‹</button>
        <strong>{MONTHS[m - 1]} {y}</strong>
        <button type="button" className="ghost" onClick={() => go(1)} disabled={shown >= max.slice(0, 7)} aria-label="Επόμενος μήνας">›</button>
      </div>
      <div className="calgrid">
        {WEEKDAYS.map((w) => <span key={w} className="calwd">{w}</span>)}
        {cells.map((d, i) => {
          if (d == null) return <span key={`e${i}`} />;
          const day = `${shown}-${pad(d)}`;
          const kg = marks[day];
          return (
            <button key={day} type="button" disabled={day > max}
              className={"calday" + (day === value ? " sel" : "") + (day === max ? " today" : "") + (kg != null ? " has" : "")}
              title={kg != null ? `Υπάρχει μέτρηση: ${kg} kg` : undefined}
              aria-pressed={day === value} onClick={() => onPick(day)}>
              {d}
            </button>
          );
        })}
      </div>
    </div>
  );
}
