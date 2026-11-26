import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { htmlField, parseExamDetails, parseExamForm, readPdf } from "@/lib/generalExam";

// GET /api/general-exam/:id -> the stored PDF (prototype) of a GeneralExam.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const exam = await prisma.generalExam.findUnique({
    where: { id: Number((await params).id) || 0 },
    select: { prototype: true, prototypeName: true },
  });
  if (!exam?.prototype) return new Response("Δεν υπάρχει PDF", { status: 404 });
  const name = exam.prototypeName ?? "prototype.pdf";
  return new Response(new Uint8Array(exam.prototype), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="prototype.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`,
    },
  });
}

// DELETE: removes the whole record (details, text, analysis and the PDF).
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Άγνωστη εγγραφή" }, { status: 404 });
  const r = await prisma.generalExam.deleteMany({ where: { id } });
  if (!r.count) return NextResponse.json({ error: "Άγνωστη εγγραφή" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

// PATCH multipart (same fields as the create form): edits the record. A new `prototype` PDF replaces the old one,
// removePdf=on drops it, otherwise the stored PDF is kept.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id) || 0;
  const f = await req.formData().catch(() => null);
  if (!f) return NextResponse.json({ error: "Μη έγκυρα δεδομένα" }, { status: 400 });
  // part=details | text | analysis | pdf: saves only that tab's content (details = person/date/title/group/case,
// text/analysis = HTML, pdf = new `prototype` file or removePdf=on)
  const part = f.get("part");
  if (part) {
    let data;
    if (part === "details") {
      const d = await parseExamDetails(f);
      if (d.error !== undefined) return NextResponse.json({ error: d.error }, { status: 400 });
      data = d.details;
    } else if (part === "text" || part === "analysis") data = { [part]: htmlField(f.get(part)) };
    else if (part === "pdf") {
      const pdf = await readPdf(f.get("prototype"));
      if (pdf && "error" in pdf) return NextResponse.json({ error: pdf.error }, { status: 400 });
      if (pdf) data = { prototype: pdf.data, prototypeName: pdf.name };
      else if (f.get("removePdf") === "on") data = { prototype: null, prototypeName: null };
      else return NextResponse.json({ error: "Διάλεξε PDF ή αφαίρεση του τρέχοντος" }, { status: 400 });
    } else return NextResponse.json({ error: "Μη έγκυρα δεδομένα" }, { status: 400 });
    try {
      await prisma.generalExam.update({ where: { id }, data });
    } catch {
      return NextResponse.json({ error: "Άγνωστη εγγραφή" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  }
  const p = await parseExamForm(f);
  if (p.error !== undefined) return NextResponse.json({ error: p.error }, { status: 400 });
  const { pdf, removePdf, ...fields } = p.fields;
  try {
    await prisma.generalExam.update({
      where: { id },
      data: {
        ...fields,
        ...(pdf ? { prototype: pdf.data, prototypeName: pdf.name } : removePdf ? { prototype: null, prototypeName: null } : {}),
      },
    });
  } catch {
    return NextResponse.json({ error: "Άγνωστη εγγραφή" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
