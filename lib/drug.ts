import { prisma } from "@/lib/db";
import { checkName } from "@/lib/examGroup";

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[ \t]+/g, " ").trim().slice(0, max) : "") || null;
const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

export type DrugFields = {
  name: string;
  substance: string | null;
  form: string | null;
  strength: string | null;
  category: string | null;
  notes: string | null;
};

// Body of a drug (Φάρμακο): name is required and unique; the rest is optional text.
export async function parseDrug(b: Record<string, unknown> | null, exceptId?: number): Promise<{ fields: DrugFields } | { error: string }> {
  const others = (await prisma.drug.findMany()).filter((d) => d.id !== exceptId).map((d) => d.name);
  const n = checkName(b?.name, others, "φαρμάκου");
  if ("error" in n) return n;
  return {
    fields: {
      name: n.name,
      substance: text(b?.substance, 200),
      form: text(b?.form, 100),
      strength: text(b?.strength, 100),
      category: text(b?.category, 200),
      notes: text(b?.notes, 2000),
    },
  };
}

export type DrugLinkFields = {
  drugId: number;
  startDate: Date;
  endDate: Date | null;
  frequency: string | null;
  dose: string | null;
  route: string | null;
  sideEffects: string | null;
  notes: string | null;
  prescriber: string | null;
};

// Body of a drug taken for a record (ExamDrug): drug and start date are required; no end date = still taking it.
export async function parseDrugLink(b: Record<string, unknown> | null): Promise<{ fields: DrugLinkFields } | { error: string }> {
  const drugId = Number(b?.drugId);
  if (!Number.isInteger(drugId) || !(await prisma.drug.findUnique({ where: { id: drugId } }))) return { error: "Διάλεξε φάρμακο" };
  if (!isDay(b?.startDate)) return { error: "Συμπλήρωσε ημερομηνία έναρξης" };
  const end = b?.endDate === "" || b?.endDate == null ? null : b.endDate;
  if (end !== null && !isDay(end)) return { error: "Μη έγκυρη ημερομηνία λήξης" };
  if (end !== null && end < b.startDate) return { error: "Η λήξη είναι πριν την έναρξη" };
  return {
    fields: {
      drugId,
      startDate: new Date(b.startDate),
      endDate: end === null ? null : new Date(end),
      frequency: text(b?.frequency, 200),
      dose: text(b?.dose, 200),
      route: text(b?.route, 100),
      sideEffects: text(b?.sideEffects, 2000),
      notes: text(b?.notes, 2000),
      prescriber: text(b?.prescriber, 200),
    },
  };
}
