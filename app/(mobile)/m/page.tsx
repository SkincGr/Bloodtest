import FullSiteButton from "@/components/FullSiteButton";
import MobileTabs from "@/components/MobileTabs";
import NewWeight from "@/components/NewWeight";
import WeightFilters from "@/components/WeightFilters";
import WeightReport, { readWeightQuery, weightPersons, type WeightQuery } from "@/components/WeightReport";

export const dynamic = "force-dynamic";

// The only page of the app on a phone (see middleware.ts): the weight table with its filters, and the form for a new measurement.
// A phone is sent here from every page; other devices are sent away from it.
export default async function Mobile({ searchParams }: { searchParams: Promise<WeightQuery> }) {
  const persons = await weightPersons();
  const q = await readWeightQuery(await searchParams, persons, "table");

  return (
    <>
    <MobileTabs
      weight={
        <>
          <WeightFilters persons={persons} height={q.height} period={q.period} from={q.from} to={q.to} unit={q.unit} view="table" compact basePath="/m" />
          <WeightReport {...q} view="table" />
        </>
      }
      add={<NewWeight persons={persons} chartLink={false} />}
    />
    <FullSiteButton />
    </>
  );
}
