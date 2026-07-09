import { useState } from "react";
import { SegTabs } from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import { ApiKeysPanel } from "./ApiKeysPanel";
import { AuditPanel } from "./AuditPanel";
import { BillingPanel } from "./BillingPanel";
import { PreferencesPanel } from "./PreferencesPanel";
import { ProfilePanel } from "./ProfilePanel";
import { SecurityPanel } from "./SecurityPanel";
import { TeamPanel } from "./TeamPanel";

const TABS = [
  { key: "profile", label: "Profile" },
  { key: "security", label: "Security" },
  { key: "team", label: "Team" },
  { key: "keys", label: "API keys" },
  { key: "billing", label: "Billing" },
  { key: "prefs", label: "Preferences" },
  { key: "audit", label: "Audit log" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default function AccountPage() {
  const [tab, setTab] = useState<TabKey>("profile");

  return (
    <>
      <PageHeader
        title="Account"
        subtitle="Profile, security, team, API access, billing and workspace preferences."
      />
      <div className="mb-5 overflow-x-auto no-scrollbar">
        <SegTabs tabs={TABS} value={tab} onChange={setTab} />
      </div>

      {tab === "profile" && <ProfilePanel />}
      {tab === "security" && <SecurityPanel />}
      {tab === "team" && <TeamPanel />}
      {tab === "keys" && <ApiKeysPanel />}
      {tab === "billing" && <BillingPanel />}
      {tab === "prefs" && <PreferencesPanel />}
      {tab === "audit" && <AuditPanel />}
    </>
  );
}
