import { Badge, ErrorState, Section, SkeletonCard } from "../../components/ui";
import { EmotionWheel } from "../../components/viz/EmotionWheel";
import { getPulseEmotions, getPulseNarratives, type Narrative } from "../../lib/api";
import { useFilters } from "../../lib/FiltersContext";
import {
  emotionColor,
  NARRATIVE_STATUS_TONE,
  POLARITY_TONE,
  type ToneKey,
} from "../../lib/labels";
import { usePolitician } from "../../lib/PoliticianContext";
import { useData } from "../../lib/useData";

function Dot({ emotion }: { emotion: string }) {
  return (
    <span
      className="inline-block h-2.5 w-2.5 rounded-full"
      style={{ background: emotionColor(emotion) }}
    />
  );
}

/** Emotion wheel + narrative tracker. */
export function MoodPanel() {
  const { selected } = usePolitician();
  const { windowHours } = useFilters();
  const dep = selected?.id == null ? null : `${selected.id}:${windowHours}`;
  const emo = useData(() => getPulseEmotions(selected!.id, windowHours), dep);
  const nar = useData(() => getPulseNarratives(selected!.id, windowHours), dep);

  return (
    <div className="max-w-4xl space-y-5">
      {/* Emotion intelligence — radial wheel on the always-dark card */}
      <Section
        dark
        title="Emotion wheel"
        action={
          emo.data?.dominant_emotion ? (
            <span className="flex items-center gap-1.5 text-sm capitalize text-white/70">
              Dominant: <Dot emotion={emo.data.dominant_emotion} /> {emo.data.dominant_emotion}
            </span>
          ) : undefined
        }
      >
        {emo.loading && <p className="t-body-sm text-white/60">Reading the public mood…</p>}
        {emo.error && (
          <p className="t-body-sm text-coral">Could not load emotions: {emo.error}</p>
        )}
        {emo.data && emo.data.total_classified === 0 && (
          <p className="t-body-sm text-white/60">
            No emotion-classified mentions in this window yet.
          </p>
        )}
        {emo.data && emo.data.total_classified > 0 && (
          <div className="flex flex-col items-center gap-5">
            <div className="h-[360px] w-[360px] max-w-full">
              <EmotionWheel
                data={emo.data.emotions.map((e) => ({ label: e.emotion, value: e.count }))}
                size={380}
              />
            </div>
            <div className="flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-sm">
              {emo.data.emotions.map((e) => (
                <span key={e.emotion} className="flex items-center gap-1.5">
                  <Dot emotion={e.emotion} />
                  <span className="capitalize text-white/85">{e.emotion}</span>
                  <span className="tabular text-white/50">{e.pct}%</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </Section>

      {/* Narrative tracker */}
      <Section
        title="Narratives"
        action={
          nar.data && nar.data.emerging.length > 0 ? (
            <span className="t-body-sm text-pulse">Emerging: {nar.data.emerging.join(", ")}</span>
          ) : undefined
        }
      >
        {nar.loading && !nar.data && <SkeletonCard lines={3} className="border-0 shadow-none" />}
        {nar.error && <ErrorState message={nar.error} onRetry={nar.reload} />}
        {nar.data && nar.data.narratives.length === 0 && (
          <p className="t-body-sm text-mocha">No narratives have formed in this window yet.</p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {nar.data?.narratives.map((n) => (
            <NarrativeCard key={n.topic} n={n} />
          ))}
        </div>
      </Section>
    </div>
  );
}

function NarrativeCard({ n }: { n: Narrative }) {
  const statusTone: ToneKey = NARRATIVE_STATUS_TONE[n.status] ?? "neutral";
  const polarityTone: ToneKey = POLARITY_TONE[n.polarity] ?? "neutral";
  return (
    <div className="panel p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="truncate font-semibold text-ink">#{n.topic}</span>
        <Badge tone={statusTone}>{n.status}</Badge>
      </div>
      <div className="flex flex-wrap items-center gap-2 t-caption">
        <Badge tone={polarityTone}>{n.polarity}</Badge>
        <span>{n.mentions} mentions</span>
        <span>· {n.negative_pct}% neg</span>
        <span>· ×{n.momentum} momentum</span>
      </div>
      {n.sample_texts[0] && (
        <p className="mt-2 line-clamp-2 text-sm italic text-coffee/80">“{n.sample_texts[0]}”</p>
      )}
    </div>
  );
}
