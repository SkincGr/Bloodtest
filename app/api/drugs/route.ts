import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseDrug } from "@/lib/drug";

// POST { name, substance?, form?, strength?, category?, notes? } -> a new drug (Φάρμακο).
export async function POST(req: Request) {
  const d = await parseDrug(await req.json().catch(() => null));
  if ("error" in d) return NextResponse.json({ error: d.error }, { status: 400 });
  try {
    const created = await prisma.drug.create({ data: d.fields });
    return NextResponse.json({ id: created.id, name: created.name });
  } catch {
    return NextResponse.json({ error: "Δεν αποθηκεύτηκε. Δοκίμασε ξανά." }, { status: 500 });
  }
}
