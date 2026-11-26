// Display units of the weight chart: readings are averaged per day / week / month / ...
export const UNITS: Record<string, string> = {
  day: "Μέρα",
  week: "Εβδομάδα",
  month: "Μήνας",
  quarter: "Τρίμηνο",
  half: "Εξάμηνο",
  year: "Έτος",
};

// Length of a display unit in days, and its adjective for "average <daily> change".
export const UNIT_DAYS: Record<string, number> = { day: 1, week: 7, month: 365.25 / 12, quarter: 365.25 / 4, half: 365.25 / 2, year: 365.25 };
export const UNIT_ADJ: Record<string, string> = {
  day: "ημερήσια", week: "εβδομαδιαία", month: "μηνιαία", quarter: "τριμηνιαία", half: "εξαμηνιαία", year: "ετήσια",
};

// A change with its sign and 2 decimals at most: "+0.5", "−1.2", "0".
export function signed(n: number): string {
  const d = Number(n.toFixed(2));
  return d > 0 ? `+${d}` : d < 0 ? `−${Math.abs(d)}` : "0";
}

const pad = (n: number) => String(n).padStart(2, "0");

// First day (YYYY-MM-DD) of the bucket a date (YYYY-MM-DD) falls in.
export function bucketStart(day: string, unit: string): string {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7));
  if (unit === "year") return `${y}-01-01`;
  if (unit === "half") return `${y}-${m <= 6 ? "01" : "07"}-01`;
  if (unit === "quarter") return `${y}-${pad(Math.floor((m - 1) / 3) * 3 + 1)}-01`;
  if (unit === "month") return `${y}-${pad(m)}-01`;
  if (unit === "week") {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // back to Monday
    return d.toISOString().slice(0, 10);
  }
  return day;
}

// Label of a bucket in the table, e.g. "07/10/2026" (day), "2026 - 41" (week), "10/2026" (month), "Τρίμηνο 4 2026", "Έτος 2026".
export function bucketLabel(start: string, unit: string): string {
  const y = start.slice(0, 4);
  const m = Number(start.slice(5, 7));
  if (unit === "year") return y;
  if (unit === "half") return `${m <= 6 ? "Α" : "Β"}' εξάμηνο ${y}`;
  if (unit === "quarter") return `${Math.ceil(m / 3)}ο τρίμηνο ${y}`;
  if (unit === "month") return `${start.slice(5, 7)}/${y}`;
  if (unit === "week") {
    // ISO week: year of the week's Thursday - week number, e.g. "2025 - 42"
    const thu = new Date(`${start}T00:00:00Z`);
    thu.setUTCDate(thu.getUTCDate() + 3);
    const jan1 = Date.UTC(thu.getUTCFullYear(), 0, 1);
    const week = Math.floor((thu.getTime() - jan1) / (7 * 86400000)) + 1;
    return `${thu.getUTCFullYear()} - ${week}`;
  }
  return start.split("-").reverse().join("/");
}

// Average weight per bucket, sorted by date ascending. `rows` need not be sorted.
export function aggregate(rows: { date: string; weight: number }[], unit: string) {
  const sums = new Map<string, { sum: number; n: number }>();
  for (const r of rows) {
    const k = bucketStart(r.date, unit);
    const e = sums.get(k) ?? { sum: 0, n: 0 };
    e.sum += r.weight;
    e.n++;
    sums.set(k, e);
  }
  return [...sums]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, e]) => ({ date, value: Math.round((e.sum / e.n) * 100) / 100, out: false }));
}

// Daily change, in % of the body weight per day (absolute), from which a change counts as medium / large.
// Relative to the weight so it fits a 60 kg and a 100 kg person alike.
export const CHANGE_LEVELS = [0.5, 1] as const;

// 0 = normal, 1 = medium, 2 = large.
export const changeLevel = (pctPerDay: number): 0 | 1 | 2 =>
  pctPerDay >= CHANGE_LEVELS[1] ? 2 : pctPerDay >= CHANGE_LEVELS[0] ? 1 : 0;
