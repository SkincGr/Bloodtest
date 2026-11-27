import WeightReport, { readWeightQuery, weightPersons, type WeightQuery } from "@/components/WeightReport";
import WeightFilters from "@/components/WeightFilters";

export const dynamic = "force-dynamic";

export default async function Weight({ searchParams }: { searchParams: Promise<WeightQuery> }) {
  const persons = await weightPersons();
  const q = await readWeightQuery(await searchParams, persons);

  return (
    <>
      <div className="head">
        <WeightFilters persons={persons} height={q.height} period={q.period} from={q.from} to={q.to} unit={q.unit} view={q.view} />
      </div>
      <WeightReport {...q} />
    </>
  );
}
