import { prisma } from "@/lib/db";
import NewGeneralExam from "@/components/NewGeneralExam";
import ExamLookups from "@/components/ExamLookups";
import DrugsManager from "@/components/DrugsManager";

export const dynamic = "force-dynamic";

export default async function ExamsImport() {
  const [persons, groups, cases, groupCounts, caseCounts, drugs] = await Promise.all([
    prisma.person.findMany({ orderBy: { id: "asc" } }),
    prisma.groupGen.findMany({ orderBy: { name: "asc" } }),
    prisma.examCase.findMany({ orderBy: { name: "asc" } }),
    prisma.generalExam.groupBy({ by: ["GroupGen_ID"], _count: { _all: true } }),
    prisma.generalExam.groupBy({ by: ["caseId"], _count: { _all: true } }),
    prisma.drug.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { uses: true } } } }),
  ]);
  const usedG = new Map(groupCounts.map((c) => [c.GroupGen_ID, c._count._all]));
  const usedC = new Map(caseCounts.map((c) => [c.caseId, c._count._all]));
  return (
    <>
      <h1>Εισαγωγή</h1>
      <NewGeneralExam
        persons={persons.map((p) => ({ id: p.id, name: p.name }))}
        groups={groups.map((g) => ({ id: g.GroupGen_ID, name: g.name }))}
        cases={cases.map((c) => ({ id: c.id, name: c.name }))}
      />
      <ExamLookups groups={groups.map((g) => ({ id: g.GroupGen_ID, name: g.name, count: usedG.get(g.GroupGen_ID) ?? 0 }))}
        api="/api/exam-groups" title="Ομάδες" addLabel="Προσθήκη ομάδας" placeholder="Νέα ομάδα…" added="Προστέθηκε η ομάδα" />
      <ExamLookups groups={cases.map((c) => ({ id: c.id, name: c.name, count: usedC.get(c.id) ?? 0 }))}
        api="/api/exam-cases" title="Υποθέσεις" addLabel="Προσθήκη υπόθεσης" placeholder="Νέα υπόθεση…" added="Προστέθηκε η υπόθεση" />
      <DrugsManager drugs={drugs.map(({ _count, ...d }) => ({ ...d, uses: _count.uses }))} />
    </>
  );
}
