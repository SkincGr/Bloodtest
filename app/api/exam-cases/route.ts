import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkCaseName } from "@/lib/examGroup";

// POST { name } -> a new case (Υπόθεση) for the exams (Εξετάσεις).
export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const c = await checkCaseName(b?.name);
  if ("error" in c) return NextResponse.json({ error: c.error }, { status: 400 });
  try {
    const created = await prisma.examCase.create({ data: { name: c.name } });
    return NextResponse.json({ id: created.id, name: created.name });
  } catch {
    return NextResponse.json({ error: "Δεν αποθηκεύτηκε. Δοκίμασε ξανά." }, { status: 500 });
  }
}
