import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { generateHealthReport, saveReport } from "@/lib/healthReport";

export const maxDuration = 60; // seconds (the Claude call can take a while)

// POST { person }: reads the Ιστορικό and what is new since the previous report, asks Claude for a health report and saves it.
// A summary of the report is also added at the end of the Ιστορικό (in the same transaction as the report).
export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const personId = Number(b?.person);
  if (!Number.isInteger(personId) || !(await prisma.person.findUnique({ where: { id: personId } })))
    return NextResponse.json({ error: "Άγνωστο πρόσωπο" }, { status: 400 });

  const r = await generateHealthReport(personId);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 422 });
  try {
    return NextResponse.json({ ok: true, ...(await saveReport(personId, r)) });
  } catch {
    return NextResponse.json({ error: "Αποτυχία αποθήκευσης" }, { status: 500 });
  }
}
