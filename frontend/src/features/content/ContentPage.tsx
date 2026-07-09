import { useState } from "react";
import { NoAccount, SegTabs } from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import { usePolitician } from "../../lib/PoliticianContext";
import { ForecastTool } from "./ForecastTool";
import { Generator, SpeechTool, TownhallTool } from "./GeneratorTools";
import { PlannerTool } from "./PlannerTool";
import { writeManifesto } from "../../lib/api";

const TABS = [
  { key: "calendar", label: "Planner" },
  { key: "speech", label: "Speech" },
  { key: "manifesto", label: "Manifesto" },
  { key: "townhall", label: "Townhall" },
  { key: "forecast", label: "Forecast" },
] as const;

type Tab = (typeof TABS)[number]["key"];

export default function ContentPage() {
  const { selected } = usePolitician();
  const [tab, setTab] = useState<Tab>("calendar");

  if (!selected)
    return (
      <>
        <PageHeader title="Content" subtitle="Plan and create with AI." />
        <NoAccount />
      </>
    );

  const wide = tab === "calendar";

  return (
    <div className={`${wide ? "" : "max-w-3xl"} space-y-5`}>
      <PageHeader
        title="Content"
        subtitle="Plan, approve and publish with AI — planner, speeches, manifesto, townhall and forecast."
      />

      <SegTabs tabs={TABS} value={tab} onChange={setTab} />

      {tab === "calendar" && <PlannerTool id={selected.id} />}
      {tab === "speech" && <SpeechTool id={selected.id} />}
      {tab === "manifesto" && (
        <Generator label="Generate manifesto" run={() => writeManifesto(selected.id)} />
      )}
      {tab === "townhall" && <TownhallTool id={selected.id} />}
      {tab === "forecast" && <ForecastTool id={selected.id} />}
    </div>
  );
}
