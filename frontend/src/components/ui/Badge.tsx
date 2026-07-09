import { tone, type ToneKey } from "../../lib/labels";

/** Small tonal pill for statuses, tags and severities. */
export function Badge({
  tone: key = "neutral",
  children,
  className = "",
}: {
  tone?: ToneKey;
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={`chip capitalize ${tone(key).badge} ${className}`}>{children}</span>;
}
