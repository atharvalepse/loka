// Thin API client. The dashboard reads ONLY from our backend (never Meta/X).
const BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

const TOKEN_KEY = "loka-token";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** On 401 with auth enabled, drop the stale token and send the user to login. */
function handleUnauthorized(): void {
  if (getToken()) {
    setToken(null);
    if (window.location.pathname !== "/login") window.location.assign("/login");
  }
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: authHeaders() });
  if (res.status === 401) handleUnauthorized();
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return res.json() as Promise<T>;
}

export interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  version: string;
  dependencies: { name: string; ok: boolean; detail?: string | null }[];
}

export interface Politician {
  id: number;
  name: string;
  constituency: string | null;
  state: string | null;
  token_status: string;
}

export interface TrendPoint {
  bucket_hour: string;
  sentiment_score: number;
  positive_count: number;
  negative_count: number;
  neutral_count: number;
  is_spike: boolean;
}

export interface CommandCenter {
  politician_id: number;
  sentiment_score: number;
  positive_count: number;
  negative_count: number;
  neutral_count: number;
  total_mentions: number;
  active_spike: boolean;
  trend: TrendPoint[];
  calibrating: boolean;
  generated_at: string;
}

export interface TopPost {
  post_id: string;
  platform: string;
  likes: number;
  comments_count: number;
  shares: number;
  reach: number;
  engagement: number;
}

export interface CityGeo {
  city: string;
  follower_pct: number;
  age_band: string | null;
  gender: string | null;
}

export interface Identity {
  politician_id: number;
  top_posts: TopPost[];
  audience: CityGeo[];
  generated_at: string;
}

export interface Crisis {
  politician_id: number;
  active_spike: boolean;
  recent_spikes: TrendPoint[];
  dm_count: number;
  generated_at: string;
}

export interface MentionSample {
  text: string;
  sentiment_label: string | null;
  platform: string;
  likes: number;
  topics: string[];
  platform_ts: string | null;
}

export interface PublicVoice {
  politician_id: number;
  by_sentiment: Record<string, number>;
  by_platform: Record<string, number>;
  samples: MentionSample[];
  generated_at: string;
}

export interface Trends {
  politician_id: number;
  top_topics: { topic: string; count: number }[];
  series: { bucket_hour: string; total: number; positive: number; negative: number }[];
  generated_at: string;
}

export interface AIBrief {
  politician_id: number;
  summary: string;
  actions: string[];
  generated_at: string | null;
  available: boolean;
}

export interface GeoCity {
  city: string;
  lat: number;
  lon: number;
  mentions: number;
  negative: number;
  avg_sentiment: number;
}
export interface Geo {
  politician_id: number;
  cities: GeoCity[];
  generated_at: string;
}
export interface Misinfo {
  politician_id: number;
  flagged: boolean;
  claim_volume: number;
  window_hours: number;
  sample_texts: string[];
}
export interface Growth {
  politician_id: number;
  series: { day: string; reach: number; engagement: number }[];
}
export interface GroundInputResult {
  stored: boolean;
  mention_id: number;
  sentiment_label: string | null;
  topics: string[];
  inferred_city: string | null;
}

// ── Pulse: emotion intelligence ──────────────────────────────────────────
export interface EmotionSlice {
  emotion: string;
  count: number;
  pct: number;
}
export interface EmotionSample {
  text: string;
  emotion: string;
  confidence: number;
  platform: string;
}
export interface PulseEmotions {
  politician_id: number;
  window_hours: number;
  total_classified: number;
  dominant_emotion: string | null;
  emotions: EmotionSlice[];
  samples: EmotionSample[];
  generated_at: string;
}

// ── War Room: conversational intelligence ────────────────────────────────
export interface WarRoomEvidence {
  label: string;
  detail: string;
}
export interface WarRoomAnswer {
  politician_id: number;
  question: string;
  explanation: string;
  evidence: WarRoomEvidence[];
  recommendations: string[];
  confidence: number;
  confidence_label: string;
  data_window_hours: number;
  data_points: number;
  model_used: string;
  generated_at: string;
}

export const getHealth = () => getJson<HealthResponse>("/health");
export const getPoliticians = () => getJson<Politician[]>("/api/politicians");
export const getCommandCenter = (id: number) => getJson<CommandCenter>(`/api/command-center/${id}`);
export const getIdentity = (id: number) => getJson<Identity>(`/api/identity/${id}`);
export const getCrisis = (id: number) => getJson<Crisis>(`/api/crisis/${id}`);
export const getPublicVoice = (id: number) => getJson<PublicVoice>(`/api/public-voice/${id}`);
export const getTrends = (id: number) => getJson<Trends>(`/api/trends/${id}`);
export const getAIBrief = (id: number) => getJson<AIBrief>(`/api/ai-brief/${id}`);
export const getGeo = (id: number) => getJson<Geo>(`/api/geo/${id}`);
export const getMisinfo = (id: number) => getJson<Misinfo>(`/api/misinfo/${id}`);
export const getGrowth = (id: number) => getJson<Growth>(`/api/growth/${id}`);
export const exportCsvUrl = (id: number) => `${BASE}/api/export/${id}/mentions.csv`;

export const postGroundInput = (politician_id: number, text: string) =>
  postJson<GroundInputResult>("/api/ground-input", { politician_id, text });

export interface Narrative {
  topic: string;
  polarity: string;
  status: string;
  mentions: number;
  negative_pct: number;
  momentum: number;
  sample_texts: string[];
}
export interface PulseNarratives {
  politician_id: number;
  window_hours: number;
  narratives: Narrative[];
  emerging: string[];
  generated_at: string;
}

export const getPulseEmotions = (id: number, windowHours = 168) =>
  getJson<PulseEmotions>(`/api/pulse/${id}/emotions?window_hours=${windowHours}`);
export const getPulseNarratives = (id: number, windowHours = 168) =>
  getJson<PulseNarratives>(`/api/pulse/${id}/narratives?window_hours=${windowHours}`);

// ── Engagement: Citizen Inbox + AI replies ───────────────────────────────
export interface InboxItem {
  mention_id: number;
  text: string;
  category: string;
  confidence: number;
  sentiment_label: string | null;
  platform: string;
  platform_ts: string | null;
}
export interface Inbox {
  politician_id: number;
  counts: Record<string, number>;
  items: InboxItem[];
  generated_at: string;
}
export interface ReplyResult {
  politician_id: number;
  category: string;
  tone: string;
  reply: string;
  model_used: string;
  generated_at: string;
}

// ── Intelligence: media, election, opposition ────────────────────────────
export interface SourceStat {
  source: string;
  mentions: number;
  share_pct: number;
  avg_sentiment: number;
  negative_pct: number;
}
export interface MediaIntel {
  politician_id: number;
  window_hours: number;
  total: number;
  sources: SourceStat[];
}
export interface Segment {
  segment: string;
  mentions: number;
  negative_pct: number;
}
export interface ElectionIntel {
  politician_id: number;
  support_score: number;
  momentum_score: number;
  win_probability: number;
  confidence_low: number;
  confidence_high: number;
  data_points: number;
  support_breakdown: Record<string, number>;
  voter_segments: Segment[];
}
export interface Contender {
  name: string;
  party: string | null;
  is_self: boolean;
  mentions: number;
  share_of_voice: number;
  avg_sentiment: number;
  momentum: number;
}
export interface Opposition {
  politician_id: number;
  window_hours: number;
  contenders: Contender[];
}

// ── Crisis: threat score + alerts feed ───────────────────────────────────
export interface ThreatScore {
  politician_id: number;
  score: number;
  severity: string;
  components: Record<string, number>;
  window_hours: number;
  negative_mentions: number;
}
export interface AlertItem {
  id: number;
  kind: string;
  severity: string;
  title: string;
  body: string | null;
  threat_score: number | null;
  created_at: string;
}
export interface AlertsFeed {
  politician_id: number;
  alerts: AlertItem[];
}
export const getThreatScore = (id: number, windowHours = 24) =>
  getJson<ThreatScore>(`/api/crisis/${id}/threat-score?window_hours=${windowHours}`);
export const getAlerts = (id: number) => getJson<AlertsFeed>(`/api/crisis/${id}/alerts`);

// ── Studio: speech / manifesto / townhall / forecast ─────────────────────
export interface Generated {
  politician_id: number;
  kind: string;
  content: string;
  grounded_on: string[];
  model_used: string;
  generated_at: string;
}
export interface ForecastPoint {
  day: string;
  score: number;
  kind: string;
}
export interface Forecast {
  politician_id: number;
  points: ForecastPoint[];
  slope_per_day: number;
  direction: string;
  projected_30d: number;
}

async function sendJson<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...authHeaders(),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) handleUnauthorized();
  if (!res.ok) {
    // Surface the API's human-readable detail when present.
    let detail = "";
    try {
      detail = ((await res.json()) as { detail?: string }).detail ?? "";
    } catch {
      /* non-JSON error body */
    }
    throw new Error(detail || `${path} -> ${res.status}`);
  }
  return res.json() as Promise<T>;
}

const postJson = <T>(path: string, body: unknown) => sendJson<T>("POST", path, body);
const putJson = <T>(path: string, body: unknown) => sendJson<T>("PUT", path, body);
const patchJson = <T>(path: string, body: unknown) => sendJson<T>("PATCH", path, body);
const deleteJson = <T>(path: string, body?: unknown) => sendJson<T>("DELETE", path, body);

export interface PlanItem {
  id: number;
  scheduled_date: string;
  channel: string;
  kind: string;
  topic: string | null;
  title: string;
  body: string | null;
  best_time: string | null;
  status: string;
  campaign_id: number | null;
  approved_by: string | null;
  published_at: string | null;
}
export interface ContentPlan {
  politician_id: number;
  weeks: number;
  items: PlanItem[];
  generated_at: string;
}

export const getContentPlan = (id: number) => getJson<ContentPlan>(`/api/studio/${id}/plan`);
export const generateContentPlan = (id: number, weeks: number) =>
  postJson<ContentPlan>(`/api/studio/${id}/plan`, { weeks });

export const writeSpeech = (id: number, topic: string, occasion: string, tone: string) =>
  postJson<Generated>(`/api/studio/${id}/speech`, { topic, occasion, tone });
export const writeManifesto = (id: number) =>
  postJson<Generated>(`/api/studio/${id}/manifesto`, {});
export const simulateTownhall = (id: number, statement: string) =>
  postJson<Generated>(`/api/studio/${id}/townhall`, { statement });
export const getForecast = (id: number) => getJson<Forecast>(`/api/studio/${id}/forecast`);

export const getMediaIntel = (id: number, windowHours = 168) =>
  getJson<MediaIntel>(`/api/intelligence/${id}/media?window_hours=${windowHours}`);
export const getElectionIntel = (id: number, windowHours = 336) =>
  getJson<ElectionIntel>(`/api/intelligence/${id}/election?window_hours=${windowHours}`);
export const getOpposition = (id: number, windowHours = 168) =>
  getJson<Opposition>(`/api/intelligence/${id}/opposition?window_hours=${windowHours}`);

export const getInbox = (id: number, windowHours = 168) =>
  getJson<Inbox>(`/api/engagement/${id}/inbox?window_hours=${windowHours}`);

export const generateReply = (
  politician_id: number,
  opts: { mention_id?: number; text?: string; tone: string; category?: string },
) => postJson<ReplyResult>(`/api/engagement/${politician_id}/reply`, opts);

export const askWarRoom = (politician_id: number, question: string, window_hours = 168) =>
  postJson<WarRoomAnswer>(`/api/warroom/${politician_id}/ask`, { question, window_hours });

// ═══ P7 PLATFORM ═══════════════════════════════════════════════════════════

// ── Content workflow (single items) ──────────────────────────────────────
export interface PlanItemPatch {
  scheduled_date?: string;
  channel?: string;
  title?: string;
  topic?: string | null;
  body?: string | null;
  best_time?: string | null;
  status?: string;
  campaign_id?: number | null;
}
export const createPlanItem = (id: number, body: PlanItemPatch & { scheduled_date: string; channel: string; title: string }) =>
  postJson<PlanItem>(`/api/studio/${id}/plan/items`, body);
export const updatePlanItem = (id: number, itemId: number, body: PlanItemPatch) =>
  patchJson<PlanItem>(`/api/studio/${id}/plan/items/${itemId}`, body);
export const deletePlanItem = (id: number, itemId: number) =>
  deleteJson<{ deleted: boolean }>(`/api/studio/${id}/plan/items/${itemId}`);

// ── Account & workspace ──────────────────────────────────────────────────
export interface Profile {
  id: number;
  email: string;
  role: string;
  plan: string;
  full_name: string | null;
  username: string | null;
  bio: string | null;
  company: string | null;
  website: string | null;
  phone: string | null;
  avatar_url: string | null;
  socials: Record<string, string>;
  two_factor_enabled: boolean;
  created_at: string;
}
export interface ProfileUpdate {
  full_name?: string;
  username?: string;
  bio?: string;
  company?: string;
  website?: string;
  phone?: string;
  socials?: Record<string, string>;
}
export interface LoginSession {
  id: number;
  user_agent: string | null;
  ip: string | null;
  current: boolean;
  created_at: string;
  last_seen_at: string;
}
export interface ApiKeyInfo {
  id: number;
  name: string;
  prefix: string;
  revoked: boolean;
  last_used_at: string | null;
  created_at: string;
}
export interface ApiKeyCreated extends ApiKeyInfo {
  key: string;
}
export interface TeamMember {
  id: number;
  email: string;
  full_name: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
}
export interface TeamInvite extends TeamMember {
  temp_password: string;
}
export interface Preferences {
  notifications: Record<string, boolean>;
  privacy: Record<string, boolean>;
}
export interface PlanInfo {
  key: string;
  name: string;
  price_inr: number;
  mention_limit: number;
  seats: number;
  features: string[];
}
export interface Billing {
  plan: string;
  plans: PlanInfo[];
  usage_mentions_30d: number;
  seats_used: number;
  payment_provider: string;
}
export interface AuditEntry {
  id: number;
  actor: string;
  action: string;
  entity: string | null;
  entity_id: string | null;
  detail: string | null;
  ip: string | null;
  created_at: string;
}
export const getProfile = () => getJson<Profile>("/api/account/profile");
export const updateProfile = (body: ProfileUpdate) => putJson<Profile>("/api/account/profile", body);
export const uploadAvatar = (data_b64: string) => postJson<Profile>("/api/account/avatar", { data_b64 });
export const changePassword = (current_password: string, new_password: string) =>
  putJson<{ changed: boolean }>("/api/account/password", { current_password, new_password });
export const setup2fa = () => postJson<{ secret: string; otpauth_uri: string }>("/api/account/2fa/setup", {});
export const verify2fa = (code: string) => postJson<{ enabled: boolean }>("/api/account/2fa/verify", { code });
export const disable2fa = (code: string) => deleteJson<{ enabled: boolean }>("/api/account/2fa", { code });
export const getSessions = () => getJson<LoginSession[]>("/api/account/sessions");
export const revokeSession = (id: number) => deleteJson<{ revoked: boolean }>(`/api/account/sessions/${id}`);
export const getApiKeys = () => getJson<ApiKeyInfo[]>("/api/account/api-keys");
export const createApiKey = (name: string) => postJson<ApiKeyCreated>("/api/account/api-keys", { name });
export const revokeApiKey = (id: number) => deleteJson<{ revoked: boolean }>(`/api/account/api-keys/${id}`);
export const getTeam = () => getJson<TeamMember[]>("/api/account/team");
export const inviteTeamMember = (email: string, role: string) =>
  postJson<TeamInvite>("/api/account/team", { email, role });
export const updateTeamMember = (id: number, body: { role?: string; is_active?: boolean }) =>
  putJson<TeamMember>(`/api/account/team/${id}`, body);
export const getPreferences = () => getJson<Preferences>("/api/account/preferences");
export const updatePreferences = (body: Partial<Preferences>) =>
  putJson<Preferences>("/api/account/preferences", body);
export const getBilling = () => getJson<Billing>("/api/account/billing");
export const changePlan = (plan: string) => putJson<Billing>("/api/account/billing/plan", { plan });
export const getAuditTrail = () => getJson<AuditEntry[]>("/api/account/audit");

// ── Connections ──────────────────────────────────────────────────────────
export interface Provider {
  platform: string;
  label: string;
  kind: string;
  oauth: string;
}
export interface SocialAccount {
  id: number;
  platform: string;
  handle: string;
  display_name: string | null;
  status: string;
  health: number;
  followers: number;
  connected_at: string;
  last_synced_at: string | null;
}
export const getProviders = () => getJson<Provider[]>("/api/connections/providers");
export const getConnections = (id: number) => getJson<SocialAccount[]>(`/api/connections/${id}`);
export const connectAccount = (id: number, platform: string, handle: string) =>
  postJson<SocialAccount>(`/api/connections/${id}`, { platform, handle });
export const disconnectAccount = (id: number, accountId: number) =>
  deleteJson<SocialAccount>(`/api/connections/${id}/${accountId}`);
export const runHealthCheck = (id: number) =>
  postJson<SocialAccount[]>(`/api/connections/${id}/health-check`, {});

// ── Campaigns ────────────────────────────────────────────────────────────
export interface CampaignTask {
  id: number;
  title: string;
  assignee: string | null;
  status: string;
  is_milestone: boolean;
  due_date: string | null;
}
export interface CampaignAnalytics {
  mentions: number;
  topic_mentions: number;
  avg_sentiment: number;
  tasks_total: number;
  tasks_done: number;
  content_items: number;
  roi_mentions_per_1k: number | null;
  progress_pct: number;
  budget_used_pct: number;
}
export interface Campaign {
  id: number;
  name: string;
  goal: string | null;
  description: string | null;
  status: string;
  budget_total: number;
  budget_spent: number;
  audience: { segments?: string[]; locations?: string[]; age?: string };
  platforms: string[];
  topics: string[];
  color: string | null;
  start_date: string;
  end_date: string;
  created_at: string;
  tasks: CampaignTask[];
  analytics: CampaignAnalytics;
}
export interface CampaignInput {
  name: string;
  goal?: string;
  description?: string;
  status?: string;
  budget_total?: number;
  budget_spent?: number;
  audience?: Campaign["audience"];
  platforms?: string[];
  topics?: string[];
  color?: string;
  start_date: string;
  end_date: string;
}
export const getCampaigns = (id: number) => getJson<Campaign[]>(`/api/campaigns/${id}`);
export const createCampaign = (id: number, body: CampaignInput) =>
  postJson<Campaign>(`/api/campaigns/${id}`, body);
export const updateCampaign = (id: number, cid: number, body: CampaignInput) =>
  putJson<Campaign>(`/api/campaigns/${id}/${cid}`, body);
export const deleteCampaign = (id: number, cid: number) =>
  deleteJson<{ deleted: boolean }>(`/api/campaigns/${id}/${cid}`);
export const addCampaignTask = (id: number, cid: number, body: { title: string; assignee?: string; is_milestone?: boolean; due_date?: string }) =>
  postJson<CampaignTask>(`/api/campaigns/${id}/${cid}/tasks`, body);
export const updateCampaignTask = (id: number, cid: number, tid: number, body: { status?: string; title?: string }) =>
  putJson<CampaignTask>(`/api/campaigns/${id}/${cid}/tasks/${tid}`, body);

// ── Assets ───────────────────────────────────────────────────────────────
export interface Asset {
  id: number;
  kind: string;
  title: string;
  url: string;
  mime: string | null;
  size_bytes: number;
  tags: string[];
  collection: string | null;
  favorite: boolean;
  archived: boolean;
  created_at: string;
}
export const getAssets = (
  id: number,
  opts: { search?: string; collection?: string; favorites?: boolean; archived?: boolean } = {},
) => {
  const q = new URLSearchParams();
  if (opts.search) q.set("search", opts.search);
  if (opts.collection) q.set("collection", opts.collection);
  if (opts.favorites) q.set("favorites", "true");
  if (opts.archived) q.set("archived", "true");
  const qs = q.toString();
  return getJson<Asset[]>(`/api/assets/${id}${qs ? `?${qs}` : ""}`);
};
export const uploadAsset = (id: number, body: { title: string; data_b64: string; kind?: string; tags?: string[]; collection?: string }) =>
  postJson<Asset>(`/api/assets/${id}`, body);
export const generateAsset = (id: number, prompt: string, collection?: string) =>
  postJson<Asset>(`/api/assets/${id}/generate`, { prompt, collection });
export const updateAsset = (id: number, assetId: number, body: { title?: string; tags?: string[]; collection?: string; favorite?: boolean; archived?: boolean }) =>
  putJson<Asset>(`/api/assets/${id}/${assetId}`, body);
export const deleteAsset = (id: number, assetId: number) =>
  deleteJson<{ deleted: boolean }>(`/api/assets/${id}/${assetId}`);
export const assetUrl = (path: string) => (path.startsWith("http") ? path : `${BASE}${path}`);

// ── Automations ──────────────────────────────────────────────────────────
export interface AutomationRun {
  id: number;
  status: string;
  detail: string | null;
  created_at: string;
}
export interface Automation {
  id: number;
  kind: string;
  name: string;
  schedule: string;
  enabled: boolean;
  config: Record<string, unknown>;
  last_run_at: string | null;
  last_runs: AutomationRun[];
}
export interface Recipe {
  kind: string;
  label: string;
}
export const getRecipes = () => getJson<Recipe[]>("/api/automations/recipes");
export const getAutomations = (id: number) => getJson<Automation[]>(`/api/automations/${id}`);
export const createAutomation = (id: number, body: { kind: string; name?: string; schedule?: string; config?: Record<string, unknown> }) =>
  postJson<Automation>(`/api/automations/${id}`, body);
export const updateAutomation = (id: number, aid: number, body: { name?: string; schedule?: string; enabled?: boolean }) =>
  putJson<Automation>(`/api/automations/${id}/${aid}`, body);
export const deleteAutomation = (id: number, aid: number) =>
  deleteJson<{ deleted: boolean }>(`/api/automations/${id}/${aid}`);
export const runAutomation = (id: number, aid: number) =>
  postJson<Automation>(`/api/automations/${id}/${aid}/run`, {});

// ── Notifications ────────────────────────────────────────────────────────
export interface AppNotification {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  created_at: string;
}
export interface NotificationsPage {
  politician_id: number;
  unread: number;
  items: AppNotification[];
}
export const getNotifications = (id: number, unreadOnly = false) =>
  getJson<NotificationsPage>(`/api/notifications/${id}${unreadOnly ? "?unread_only=true" : ""}`);
export const markNotificationsRead = (id: number, ids: number[] = []) =>
  postJson<NotificationsPage>(`/api/notifications/${id}/read`, { ids });

// ── Analytics ────────────────────────────────────────────────────────────
export interface BestTimes {
  grid: number[][];
  weekdays: string[];
  peak: number;
  top_slots: { day: string; hour: number; score: number }[];
}
export interface ExecutiveAnalytics {
  politician_id: number;
  window_hours: number;
  summary: {
    reach: number;
    impressions: number;
    engagement: number;
    engagement_rate_pct: number;
    avg_sentiment: number;
    mentions: number;
    engagement_by_platform: Record<string, number>;
  };
  best_times: BestTimes;
  recommendations: string[];
  generated_at: string;
}
export const getExecutiveAnalytics = (id: number, windowHours = 168) =>
  getJson<ExecutiveAnalytics>(`/api/analytics/${id}/executive?window_hours=${windowHours}`);

// ── Onboarding & auth ────────────────────────────────────────────────────
export interface OnboardingStep {
  key: string;
  label: string;
  done: boolean;
  link: string;
}
export interface OnboardingStatus {
  politician_id: number | null;
  steps: OnboardingStep[];
  done: number;
  total: number;
  pct: number;
}
export interface WorkspaceSetup {
  name: string;
  constituency?: string;
  state?: string;
  handles: Record<string, string>;
}
export const getOnboardingStatus = (politicianId?: number | null) =>
  getJson<OnboardingStatus>(
    `/api/onboarding/status${politicianId != null ? `?politician_id=${politicianId}` : ""}`,
  );
export const setupWorkspace = (body: WorkspaceSetup) =>
  postJson<{ politician_id: number; name: string; connected: number }>(
    "/api/onboarding/setup",
    body,
  );

export interface AuthConfig {
  auth_enabled: boolean;
  bootstrap_open: boolean;
}
export interface LoginResult {
  access_token: string;
  user_id: number;
  role: string;
  politician_id: number | null;
}
export const getAuthConfig = () => getJson<AuthConfig>("/api/auth/config");
export const login = (email: string, password: string, totp_code?: string) =>
  postJson<LoginResult>("/api/auth/login", { email, password, totp_code });
export const registerUser = (email: string, password: string) =>
  postJson<{ id: number; email: string; role: string }>("/api/auth/register", {
    email,
    password,
  });
