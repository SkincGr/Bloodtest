import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkGroupName } from "@/lib/examGroup";

// POST { name } -> a new group for the exams (Εξετάσεις).
export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const g = await checkGroupName(b?.name);
  if ("error" in g) return NextResponse.json({ error: g.error }, { status: 400 });
  try {
    const created = await prisma.groupGen.create({ data: { name: g.name } });
    return NextResponse.json({ id: created.GroupGen_ID, name: created.name });
  } catch {
    return NextResponse.json({ error: "Δεν αποθηκεύτηκε. Δοκίμασε ξανά." }, { status: 500 });
  }
}
