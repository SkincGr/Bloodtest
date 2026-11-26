import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { MAX_KG, MIN_KG } from "@/lib/weightCsv";

type Body = {
  height: number;
  mode: "manual" | "csv";
  replace?: boolean; // manual only: the user confirmed replacing the weight already stored for that day
  rows: { date: string; weight: number }[];
};

const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d));
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Athens" });

// ?height=193&month=2026-11 -> the days of that month that have a weight (for the calendar), the latest weight,
// and the person's lowest / highest weight ever (min, max: null when there is none).
export async function GET(req: Request) {
  const u = new URL(req.url);
  const height = Number(u.searchParams.get("height"));
  const month = u.searchParams.get("month") ?? "";
  if (!Number.isInteger(height) || !/^\d{4}-\d{2}$/.test(month))
    return NextResponse.json({ error: "Μη έγκυρα δεδομένα" }, { status: 400 });
  const from = new Date(`${month}-01`);
  const to = new Date(from);
  to.setUTCMonth(to.getUTCMonth() + 1);
  const [rows, last, span] = await Promise.all([
    prisma.weight.findMany({ where: { height, date: { gte: from, lt: to } }, orderBy: { weight: "desc" } }), // lowest wins below
    prisma.weight.findFirst({ where: { height }, orderBy: [{ date: "desc" }, { weight: "asc" }] }),
    prisma.weight.aggregate({ where: { height }, _min: { weight: true }, _max: { weight: true } }), // for the slider range
  ]);
  const days: Record<string, number> = {};
  for (const r of rows) days[r.date.toISOString().slice(0, 10)] = r.weight;
  return NextResponse.json({
    days,
    last: last ? { date: last.date.toISOString().slice(0, 10), weight: last.weight } : null,
    min: span._min.weight,
    max: span._max.weight,
  });
}

// Adds weights. As in the Access import, only the LOWEST weight of a day is kept per person (height):
//  - manual: a day that already has a weight is replaced only after the user confirmed (409 + `exists` first);
//  - csv: a stored weight is replaced only when the file has a lower one for that day.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Body | null;
  const t = today();
  if (
    !b ||
    !Number.isInteger(b.height) ||
    (b.mode !== "manual" && b.mode !== "csv") ||
    !Array.isArray(b.rows) ||
    b.rows.length === 0 ||
    b.rows.length > 20000 ||
    (b.mode === "manual" && b.rows.length !== 1) ||
    b.rows.some((r) => !isDay(r.date) || r.date > t || r.date < "1990-01-01" || !Number.isFinite(r.weight) || r.weight < MIN_KG || r.weight > MAX_KG)
  )
    return NextResponse.json({ error: "Μη έγκυρα δεδομένα (ημερομηνία στο μέλλον ή βάρος εκτός ορίων;)" }, { status: 400 });

  const person = await prisma.person.findFirst({ where: { height: b.height } });
  if (!person) return NextResponse.json({ error: "Δεν υπάρχει πρόσωπο με αυτό το ύψος" }, { status: 400 });

  // Lowest weight per day within the request.
  const best = new Map<string, number>();
  for (const r of b.rows) {
    const w = Math.round(r.weight * 100) / 100;
    best.set(r.date, Math.min(best.get(r.date) ?? Infinity, w));
  }

  const existing = await prisma.weight.findMany({
    where: { height: b.height, date: { in: [...best.keys()].map((d) => new Date(d)) } },
    orderBy: { id: "asc" },
  });
  const stored = new Map<string, typeof existing>();
  for (const e of existing) {
    const k = e.date.toISOString().slice(0, 10);
    stored.set(k, [...(stored.get(k) ?? []), e]);
  }

  if (b.mode === "manual" && !b.replace) {
    const [day] = best.keys();
    const e = stored.get(day);
    if (e?.length) return NextResponse.json({ exists: Math.min(...e.map((x) => x.weight)) }, { status: 409 });
  }

  let nextId = ((await prisma.weight.aggregate({ _max: { id: true } }))._max.id ?? 0) + 1;
  const create: { id: number; date: Date; weight: number; height: number }[] = [];
  const update: { id: number; weight: number }[] = [];
  const remove: number[] = [];
  let skipped = 0;
  for (const [day, weight] of best) {
    const e = stored.get(day);
    if (!e?.length) {
      create.push({ id: nextId++, date: new Date(day), weight, height: b.height });
      continue;
    }
    const lowest = Math.min(...e.map((x) => x.weight));
    if (b.mode === "csv" && weight >= lowest) {
      skipped++;
      continue;
    }
    update.push({ id: e[0].id, weight }); // one row per day: keep the first, drop any extra readings
    remove.push(...e.slice(1).map((x) => x.id));
  }

  try {
    await prisma.$transaction([
      prisma.weight.createMany({ data: create }),
      ...update.map((u) => prisma.weight.update({ where: { id: u.id }, data: { weight: u.weight } })),
      prisma.weight.deleteMany({ where: { id: { in: remove } } }),
    ]);
    return NextResponse.json({ added: create.length, updated: update.length, skipped });
  } catch {
    return NextResponse.json({ error: "Δεν αποθηκεύτηκε (δεν άλλαξε τίποτα). Δοκίμασε ξανά." }, { status: 500 });
  }
}
