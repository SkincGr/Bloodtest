import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkCaseName } from "@/lib/examGroup";

// PATCH { name } -> renames a case (its exams keep it).
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id) || 0;
  const b = await req.json().catch(() => null);
  const c = await checkCaseName(b?.name, id);
  if ("error" in c) return NextResponse.json({ error: c.error }, { status: 400 });
  try {
    const updated = await prisma.examCase.update({ where: { id }, data: { name: c.name } });
    return NextResponse.json({ id: updated.id, name: updated.name });
  } catch {
    return NextResponse.json({ error: "Άγνωστη υπόθεση" }, { status: 404 });
  }
}
