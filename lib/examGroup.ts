import { prisma } from "@/lib/db";

// Name of an exam group / case / drug from user input: trimmed, single spaces. Returns an error text instead when it can't be used.
// `existing` are the other names of the same list (the duplicate check is done in JS: there are only a few, and the
// database's case-insensitive match doesn't cover Greek letters).
export function checkName(raw: unknown, existing: string[], what: string): { name: string } | { error: string } {
  const name = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  if (!name) return { error: `Γράψε όνομα ${what}` };
  if (name.length > 100) return { error: "Το όνομα είναι πολύ μεγάλο (έως 100 χαρακτήρες)" };
  const key = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ς/g, "σ").replace(/\s+/g, " ").trim();
  const same = existing.find((n) => key(n) === key(name));
  const noun = what === "ομάδας" ? "ομάδα" : what === "υπόθεσης" ? "υπόθεση" : "φάρμακο";
  return same ? { error: `Υπάρχει ήδη ${noun} «${same.trim()}»` } : { name };
}

export async function checkGroupName(raw: unknown, exceptId?: number) {
  const all = await prisma.groupGen.findMany();
  return checkName(raw, all.filter((g) => g.GroupGen_ID !== exceptId).map((g) => g.name), "ομάδας");
}

export async function checkCaseName(raw: unknown, exceptId?: number) {
  const all = await prisma.examCase.findMany();
  return checkName(raw, all.filter((c) => c.id !== exceptId).map((c) => c.name), "υπόθεσης");
}
