import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseDrug } from "@/lib/drug";

// PATCH (same body as the create) -> edits a drug; the records that use it keep it.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id) || 0;
  const d = await parseDrug(await req.json().catch(() => null), id);
  if ("error" in d) return NextResponse.json({ error: d.error }, { status: 400 });
  try {
    const updated = await prisma.drug.update({ where: { id }, data: d.fields });
    return NextResponse.json({ id: updated.id, name: updated.name });
  } catch {
    return NextResponse.json({ error: "Άγνωστο φάρμακο" }, { status: 404 });
  }
}

// DELETE -> removes a drug, but only when no record uses it.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id) || 0;
  const uses = await prisma.examDrug.count({ where: { drugId: id } });
  if (uses) return NextResponse.json({ error: `Δεν διαγράφεται: χρησιμοποιείται σε ${uses} ${uses === 1 ? "εγγραφή" : "εγγραφές"}` }, { status: 409 });
  const r = await prisma.drug.deleteMany({ where: { id } });
  if (!r.count) return NextResponse.json({ error: "Άγνωστο φάρμακο" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
