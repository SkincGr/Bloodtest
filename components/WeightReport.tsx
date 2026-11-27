import { prisma } from "@/lib/db";
import { dateFilter, readPeriod } from "@/lib/period";
import { aggregate, bucketLabel, signed, UNIT_ADJ, UNIT_DAYS, UNITS } from "@/lib/weightUnit";
import WeightTable from "@/components/WeightTable";
import LineChart from "@/components/LineChart";

export type WeightQuery = { height?: string; period?: string; from?: string; to?: string; unit?: string; view?: string };

// Persons that have a height; it links them to their rows in Weight.
export async function weightPersons() {
  return (await prisma.person.findMany({ where: { height: { not: null } }, orderBy: { id: "asc" } })).map((p) => ({ name: p.name, height: p.height! }));
}

// What the weight page and the mobile page show: the summary line and the table (or the chart) of the chosen person / period / unit.
// Defaults: last year (`defaultPeriod`), averaged per week (`defaultUnit`).
export async function readWeightQuery(sp: WeightQuery, persons: { height: number }[], defaultView: "chart" | "table" = "chart", defaultPeriod = "1y", defaultUnit = "week") {
  const height = persons.find((p) => p.height === Number(sp.height))?.height ?? persons[0]?.height;
  const { period, from, to } = readPeriod({ ...sp, period: sp.period ?? defaultPeriod });
  const unit = sp.unit && sp.unit in UNITS ? sp.unit : defaultUnit;
  const view = sp.view === "table" ? "table" : sp.view === "chart" ? "chart" : defaultView;
  return { height, period, from, to, unit, view };
}

export default async function WeightReport({
  height,
  period,
  from,
  to,
  unit,
  view,
}: {
  height?: number;
  period: string;
  from: string;
  to: string;
  unit: string;
  view: string;
}) {
  const rows = height
    ? await prisma.weight.findMany({ where: { height, date: dateFilter(period, from, to) }, orderBy: { date: "asc" } })
    : [];
  const weights = rows.map((r) => r.weight);
  const stat = (n: number) => Number(n.toFixed(2));
  const points = aggregate(rows.map((r) => ({ date: r.date.toISOString().slice(0, 10), weight: r.weight })), unit);
  // Table: change from the previous measurement (the previous point of the chart), and that change per day.
  const tableData = points.map((p, i) => {
    const d = i ? p.value - points[i - 1].value : 0;
    const days = i ? (Date.parse(p.date) - Date.parse(points[i - 1].date)) / 86400000 : 0;
    return { label: bucketLabel(p.date, unit), value: p.value, change: i ? signed(d) : "", rate: i ? d / days : null, pct: i ? (d / days / points[i - 1].value) * 100 : null };
  });
  // First -> last measurement of the period, and that change spread over the elapsed time in the display unit.
  const first = rows[0], last = rows[rows.length - 1];
  const total = first && last ? last.weight - first.weight : 0;
  const elapsed = first && last ? (last.date.getTime() - first.date.getTime()) / 86400000 / UNIT_DAYS[unit] : 0;
  const day = (d: Date) => d.toISOString().slice(0, 10).split("-").reverse().join("/");

  if (points.length === 0) return <p className="muted">Καμία μέτρηση στην επιλεγμένη περίοδο.</p>;
  return (
    <div className="card">
      <p className="muted small">
        {rows.length} μετρήσεις · {points.length} σημεία (μέσος όρος ανά {UNITS[unit].toLowerCase()}) · Max:{" "}
        <b>{stat(Math.max(...weights))}</b> · Min: <b>{stat(Math.min(...weights))}</b> · Average:{" "}
        <b>{stat(weights.reduce((a, b) => a + b, 0) / weights.length)}</b>
        {elapsed > 0 && (
          <>
            {" "}· Μεταβολή: <b title={`${day(first.date)}: ${first.weight} kg → ${day(last.date)}: ${last.weight} kg`}>{signed(total)}</b>{" "}
            (πρώτη → τελευταία μέτρηση) · Μέση {UNIT_ADJ[unit]} μεταβολή: <b>{signed(total / elapsed)}</b>
          </>
        )}
      </p>
      {view === "chart" ? (
        <LineChart points={points} min={null} max={null} condition={null} unit={unit} />
      ) : (
        <WeightTable rows={tableData} unitLabel={UNITS[unit]} />
      )}
    </div>
  );
}
