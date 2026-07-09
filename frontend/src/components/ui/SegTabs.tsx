export interface SegTab<K extends string> {
  key: K;
  label: string;
}

/** Segmented pill control used for in-page tab groups. */
export function SegTabs<K extends string>({
  tabs,
  value,
  onChange,
  className = "",
}: {
  tabs: readonly SegTab<K>[];
  value: K;
  onChange: (key: K) => void;
  className?: string;
}) {
  return (
    <div role="tablist" className={`seg ${className}`}>
      {tabs.map((t) => (
        <button
          key={t.key}
          role="tab"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
          className={`seg-item ${value === t.key ? "seg-item-active" : ""}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
