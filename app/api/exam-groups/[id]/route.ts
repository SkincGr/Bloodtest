import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkGroupName } from "@/lib/examGroup";

// PATCH { name } -> renames a group (its exams keep it).
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id) || 0;
  const b = await req.json().catch(() => null);
  const g = await checkGroupName(b?.name, id);
  if ("error" in g) return NextResponse.json({ error: g.error }, { status: 400 });
  try {
    const updated = await prisma.groupGen.update({ where: { GroupGen_ID: id }, data: { name: g.name } });
    return NextResponse.json({ id: updated.GroupGen_ID, name: updated.name });
  } catch {
    return NextResponse.json({ error: "Άγνωστη ομάδα" }, { status: 404 });
  }
}
