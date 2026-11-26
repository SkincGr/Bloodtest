// Pure parser for the weight CSV import (runs in the browser): two columns, date and weight in kg.
export type CsvRow = { date: string; weight: number };
export type CsvIssue = { line: number; text: string; why: string };

export const MIN_KG = 20;
export const MAX_KG = 400;

// "YYYY-MM-DD" for a real calendar day, else null.
function isoDay(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return t.toISOString().slice(0, 10);
}

// 2026-11-03, 03/11/2026, 3.11.2026 and 03-11-2026 (day first, as in Greece); a time after the date is ignored.
export function parseDay(s: string): string | null {
  const t = s.trim().replace(/^"|"$/g, "");
  let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/);
  if (m) return isoDay(+m[1], +m[2], +m[3]);
  m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[ T].*)?$/);
  return m ? isoDay(+m[3], +m[2], +m[1]) : null;
}

// "83.5", "83,5" or "83.5 kg"; null when it is not a number.
export function parseKg(s: string): number | null {
  const m = s.trim().replace(/^"|"$/g, "").match(/^(\d+(?:[.,]\d+)?)\s*(?:kg)?$/i);
  return m ? parseFloat(m[1].replace(",", ".")) : null;
}

export function parseWeightCsv(text: string): { rows: CsvRow[]; issues: CsvIssue[] } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const first = lines.find((l) => l.trim()) ?? "";
  // ";" is what Greek Excel writes (the decimal separator is ","), so it wins over ",".
  const sep = first.includes(";") ? ";" : first.includes("\t") ? "\t" : ",";
  const rows: CsvRow[] = [];
  const issues: CsvIssue[] = [];
  let seenData = false;
  lines.forEach((raw, i) => {
    if (!raw.trim()) return;
    const cells = raw.split(sep).map((c) => c.trim());
    while (cells.length > 2 && !cells[cells.length - 1]) cells.pop(); // trailing empty columns
    const date = parseDay(cells[0] ?? "");
    const kg = cells.length === 2 ? parseKg(cells[1]) : null;
    if (date && kg != null && kg >= MIN_KG && kg <= MAX_KG) {
      seenData = true;
      return void rows.push({ date, weight: Math.round(kg * 100) / 100 });
    }
    if (!seenData && date == null && !issues.length && rows.length === 0) {
      seenData = true; // the first line is a header ("date;weight")
      return;
    }
    issues.push({
      line: i + 1,
      text: raw.slice(0, 60),
      why:
        cells.length !== 2 ? "χρειάζονται ακριβώς 2 στήλες (ημερομηνία, κιλά)· για δεκαδικό κόμμα χρησιμοποίησε ; ως διαχωριστικό"
        : !date ? "μη έγκυρη ημερομηνία"
        : kg == null ? "μη έγκυρο βάρος"
        : `βάρος εκτός ορίων (${MIN_KG}–${MAX_KG} kg)`,
    });
  });
  return { rows, issues };
}
