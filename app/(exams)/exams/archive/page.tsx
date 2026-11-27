import Link from "next/link";
import { prisma } from "@/lib/db";
import ExamTabs from "@/components/ExamTabs";
import { sanitizeHtml } from "@/lib/sanitizeHtml";

export const dynamic = "force-dynamic";

const greek = (d: Date) => d.toISOString().slice(0, 10).split("-").reverse().join("/");
const MONTHS = ["Ιανουαρίου", "Φεβρουαρίου", "Μαρτίου", "Απριλίου", "Μαΐου", "Ιουνίου", "Ιουλίου", "Αυγούστου", "Σεπτεμβρίου", "Οκτωβρίου", "Νοεμβρίου", "Δεκεμβρίου"];
const dayMonth = (d: Date) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;

// Same format as the blood-tests archive: dates (grouped by year) on the left, the selected record on the right.
export default async function ExamsArchive({ searchParams }: { searchParams: Promise<{ person?: string; id?: string; group?: string; case?: string }> }) {
  const sp = await searchParams;
  const persons = await prisma.person.findMany({ orderBy: { id: "asc" } });
  const personId = Number(sp.person) || persons[0]?.id;
  const groups = await prisma.groupGen.findMany({ orderBy: { name: "asc" } });
  // Group filter: "" = all (default), "none" = records without a group, else a group id.
  const gSel = sp.group === "none" ? "none" : String(groups.find((g) => g.GroupGen_ID === Number(sp.group))?.GroupGen_ID ?? "");
  const perGroup = new Map(
    (await prisma.generalExam.groupBy({ by: ["GroupGen_ID"], where: { personId }, _count: { _all: true } })).map((c) => [c.GroupGen_ID, c._count._all]),
  );
  // Case (Υπόθεση) filter, same idea: "" = all, "none" = without a case, else a case id.
  const cases = await prisma.examCase.findMany({ orderBy: { name: "asc" } });
  const cSel = sp.case === "none" ? "none" : String(cases.find((c) => c.id === Number(sp.case))?.id ?? "");
  const perCase = new Map(
    (await prisma.generalExam.groupBy({ by: ["caseId"], where: { personId }, _count: { _all: true } })).map((c) => [c.caseId, c._count._all]),
  );
  const total = [...perGroup.values()].reduce((a, b) => a + b, 0);
  const q = (gSel ? `&group=${gSel}` : "") + (cSel ? `&case=${cSel}` : ""); // keeps the filter in the links
  const exams = await prisma.generalExam.findMany({
    where: {
      personId,
      ...(gSel === "none" ? { GroupGen_ID: null } : gSel ? { GroupGen_ID: Number(gSel) } : {}),
      ...(cSel === "none" ? { caseId: null } : cSel ? { caseId: Number(cSel) } : {}),
    },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    select: { id: true, date: true, title: true },
  });
  const selectedId = exams.find((e) => e.id === Number(sp.id))?.id ?? exams[0]?.id;
  const exam = selectedId
    ? await prisma.generalExam.findUnique({
        where: { id: selectedId },
        include: { groupGen: true, examCase: true },
        omit: { prototype: true },
      })
    : null;
  const [drugs, drugLinks] = await Promise.all([
    prisma.drug.findMany({ orderBy: { name: "asc" } }),
    exam ? prisma.examDrug.findMany({ where: { examId: exam.id }, orderBy: [{ startDate: "asc" }, { id: "asc" }] }) : [],
  ]);
  const hasPdf = exam ? (await prisma.generalExam.count({ where: { id: exam.id, prototype: { not: null } } })) > 0 : false;

  return (
    <>
      <h1>Αρχείο</h1>
      <form className="row">
        <select name="person" defaultValue={personId}>
          {persons.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <label className="muted">Ομάδα{" "}
          <select name="group" defaultValue={gSel} aria-label="Ομάδα">
            <option value="">Όλες ({total})</option>
            {groups.map((g) => (
              <option key={g.GroupGen_ID} value={g.GroupGen_ID}>{g.name} ({perGroup.get(g.GroupGen_ID) ?? 0})</option>
            ))}
            {(perGroup.get(null) ?? 0) > 0 && <option value="none">Χωρίς ομάδα ({perGroup.get(null)})</option>}
          </select>
        </label>
        <label className="muted">Υπόθεση{" "}
          <select name="case" defaultValue={cSel} aria-label="Υπόθεση">
            <option value="">Όλες ({total})</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({perCase.get(c.id) ?? 0})</option>
            ))}
            {(perCase.get(null) ?? 0) > 0 && <option value="none">Χωρίς υπόθεση ({perCase.get(null)})</option>}
          </select>
        </label>
        <button type="submit">Εμφάνιση</button>
      </form>
      {exams.length === 0 ? (
        <p className="muted">{gSel || cSel ? "Δεν υπάρχουν εγγραφές με αυτά τα φίλτρα." : "Δεν υπάρχουν εγγραφές."}</p>
      ) : (
        <div className="split">
          <aside className="card dates">
            {exams.map((e, i) => [
              (i === 0 || e.date.getUTCFullYear() !== exams[i - 1].date.getUTCFullYear()) && (
                <div className="yr" key={`y${e.date.getUTCFullYear()}`}>{e.date.getUTCFullYear()}</div>
              ),
              <Link key={e.id} href={`/exams/archive?person=${personId}&id=${e.id}${q}`} className={e.id === selectedId ? "active" : ""}>
                {dayMonth(e.date)} <span className="muted">({e.title})</span>
              </Link>,
            ])}
          </aside>

          <section className="card tablewrap">
            {exam && (
              <>
                <h2>
                  {greek(exam.date)} · {exam.title}{" "}
                  {exam.groupGen && <span className="muted small">{exam.groupGen.name}</span>}{" "}
                  {exam.examCase && <span className="muted small">· Υπόθεση: {exam.examCase.name}</span>}
                </h2>
                <ExamTabs
                  key={exam.id}
                  exam={{
                    id: exam.id,
                    personId: exam.personId,
                    date: exam.date.toISOString().slice(0, 10),
                    title: exam.title,
                    text: exam.text,
                    analysis: exam.analysis,
                    groupId: exam.GroupGen_ID,
                    caseId: exam.caseId,
                    hasPdf,
                    pdfName: exam.prototypeName,
                  }}
                  textHtml={exam.text ? sanitizeHtml(exam.text) : ""}
                  analysisHtml={exam.analysis ? sanitizeHtml(exam.analysis) : ""}
                  persons={persons.map((p) => ({ id: p.id, name: p.name }))}
                  groups={groups.map((g) => ({ id: g.GroupGen_ID, name: g.name }))}
                  cases={cases.map((c) => ({ id: c.id, name: c.name }))}
                  drugs={drugs.map((d) => ({ id: d.id, name: d.name, strength: d.strength, form: d.form }))}
                  links={drugLinks.map((l) => ({
                    id: l.id,
                    drugId: l.drugId,
                    startDate: l.startDate.toISOString().slice(0, 10),
                    endDate: l.endDate ? l.endDate.toISOString().slice(0, 10) : null,
                    frequency: l.frequency,
                    dose: l.dose,
                    route: l.route,
                    sideEffects: l.sideEffects,
                    notes: l.notes,
                    prescriber: l.prescriber,
                  }))}
                />
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
