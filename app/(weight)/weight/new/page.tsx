import { prisma } from "@/lib/db";
import NewWeight from "@/components/NewWeight";

export const dynamic = "force-dynamic";

export default async function NewWeightPage() {
  // Persons that have a height; it links them to their rows in Weight.
  const persons = (await prisma.person.findMany({ where: { height: { not: null } }, orderBy: { id: "asc" } })).map(
    (p) => ({ name: p.name, height: p.height! }),
  );
  return (
    <>
      <h1>Νέα μέτρηση βάρους</h1>
      <NewWeight persons={persons} />
    </>
  );
}
