// Single source of truth for navigation — clear names, grouped into sections.
import {
  Activity,
  BarChart3,
  Bell,
  Image,
  Inbox,
  type LucideIcon,
  LayoutDashboard,
  Link2,
  Map,
  Megaphone,
  MessageSquare,
  PenTool,
  Settings,
  Users,
  Workflow,
} from "lucide-react";

export interface NavItem {
  path: string;
  label: string;
  blurb: string;
  icon: LucideIcon;
  section: string;
  accent?: boolean; // visually highlighted (the flagship Assistant)
}

// Primary destinations, grouped. Order within a group is preserved.
export const NAV: NavItem[] = [
  { path: "/", label: "Overview", blurb: "Your day at a glance.", icon: LayoutDashboard, section: "Monitor" },
  { path: "/sentiment", label: "Sentiment", blurb: "How the public feels.", icon: Activity, section: "Monitor" },
  { path: "/map", label: "Map", blurb: "Where your support is.", icon: Map, section: "Monitor" },
  { path: "/analytics", label: "Analytics", blurb: "Reach, engagement, best times.", icon: BarChart3, section: "Monitor" },
  { path: "/assistant", label: "Assistant", blurb: "Ask your AI strategist.", icon: MessageSquare, section: "Act", accent: true },
  { path: "/inbox", label: "Inbox", blurb: "Citizen messages and replies.", icon: Inbox, section: "Act" },
  { path: "/content", label: "Content", blurb: "Plan, approve and publish.", icon: PenTool, section: "Act" },
  { path: "/campaigns", label: "Campaigns", blurb: "Goals, budget, timeline, ROI.", icon: Megaphone, section: "Act" },
  { path: "/assets", label: "Assets", blurb: "Media library and brand kit.", icon: Image, section: "Act" },
  { path: "/automations", label: "Automations", blurb: "AI recipes on a schedule.", icon: Workflow, section: "Act" },
  { path: "/competition", label: "Competition", blurb: "Rivals, media, election odds.", icon: Users, section: "Defend" },
  { path: "/alerts", label: "Alerts", blurb: "Risks and crises.", icon: Bell, section: "Defend" },
];

// Secondary destinations (bottom of the rail).
export const NAV_SECONDARY: NavItem[] = [
  { path: "/connections", label: "Connections", blurb: "Link all social platforms.", icon: Link2, section: "System" },
  { path: "/settings", label: "Account", blurb: "Profile, security, team, billing.", icon: Settings, section: "System" },
];

// Ordered list of sections for grouped rendering.
export const NAV_SECTIONS = ["Monitor", "Act", "Defend"] as const;

export const ALL_NAV = [...NAV, ...NAV_SECONDARY];
