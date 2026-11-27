import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseDrugLink } from "@/lib/drug";

// POST { examId, drugId, startDate, endDate?, frequency?, dose?, route?, sideEffects?, notes?, prescriber? }
// -> a drug taken for a general exam record.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const examId = Number(b?.examId);
  if (!Number.isInteger(examId) || !(await prisma.generalExam.count({ where: { id: examId } })))
    return NextResponse.json({ error: "Άγνωστη εγγραφή" }, { status: 404 });
  const p = await parseDrugLink(b);
  if ("error" in p) return NextResponse.json({ error: p.error }, { status: 400 });
  const created = await prisma.examDrug.create({ data: { examId, ...p.fields }, select: { id: true } });
  return NextResponse.json({ id: created.id });
}
