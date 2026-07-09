import { useState } from "react";
import { NoAccount, SegTabs } from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import { usePolitician } from "../../lib/PoliticianContext";
import { LivePanel } from "./LivePanel";
import { MoodPanel } from "./MoodPanel";
import { TopicsPanel } from "./TopicsPanel";
import { VoicesPanel } from "./VoicesPanel";

const TABS = [
  { key: "live", label: "Live" },
  { key: "mood", label: "Mood" },
  { key: "voices", label: "Voices" },
  { key: "topics", label: "Topics" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default function SentimentPage() {
  const { selected } = usePolitician();
  const [tab, setTab] = useState<TabKey>("live");

  return (
    <>
      <PageHeader title="Sentiment" subtitle="How the public feels, in real time." />
      <SegTabs tabs={TABS} value={tab} onChange={setTab} className="mb-5" />

      {!selected ? (
        <NoAccount />
      ) : (
        <>
          {tab === "live" && <LivePanel />}
          {tab === "mood" && <MoodPanel />}
          {tab === "voices" && <VoicesPanel />}
          {tab === "topics" && <TopicsPanel />}
        </>
      )}
    </>
  );
}
