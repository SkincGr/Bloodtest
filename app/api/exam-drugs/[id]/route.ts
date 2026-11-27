import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseDrugLink } from "@/lib/drug";

// PATCH (same body as the create, without examId) -> edits the treatment details.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id) || 0;
  const p = await parseDrugLink((await req.json().catch(() => null)) as Record<string, unknown> | null);
  if ("error" in p) return NextResponse.json({ error: p.error }, { status: 400 });
  try {
    await prisma.examDrug.update({ where: { id }, data: p.fields });
  } catch {
    return NextResponse.json({ error: "Άγνωστη εγγραφή φαρμάκου" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

// DELETE -> removes the drug from the record (the drug itself stays in the list).
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id) || 0;
  const r = await prisma.examDrug.deleteMany({ where: { id } });
  if (!r.count) return NextResponse.json({ error: "Άγνωστη εγγραφή φαρμάκου" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
