import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";
import { createBrowserRouter } from "react-router-dom";
import { PagePending } from "../components/ui";
import { App } from "./App";
import { PublicShell } from "./PublicShell";
import { NotFound, RouteError } from "./RouteError";

// Route-level code splitting: each feature ships as its own chunk so the
// first paint only loads the shell + the page being visited.
const Overview = lazy(() => import("../features/overview/OverviewPage"));
const Sentiment = lazy(() => import("../features/sentiment/SentimentPage"));
const MapPage = lazy(() => import("../features/map/MapPage"));
const Analytics = lazy(() => import("../features/analytics/AnalyticsPage"));
const Assistant = lazy(() => import("../features/assistant/AssistantPage"));
const InboxPage = lazy(() => import("../features/inbox/InboxPage"));
const ContentPage = lazy(() => import("../features/content/ContentPage"));
const Campaigns = lazy(() => import("../features/campaigns/CampaignsPage"));
const Assets = lazy(() => import("../features/assets/AssetsPage"));
const Automations = lazy(() => import("../features/automations/AutomationsPage"));
const Competition = lazy(() => import("../features/competition/CompetitionPage"));
const Alerts = lazy(() => import("../features/alerts/AlertsPage"));
const Notifications = lazy(() => import("../features/notifications/NotificationsPage"));
const Connections = lazy(() => import("../features/connections/ConnectionsPage"));
const Account = lazy(() => import("../features/account/AccountPage"));
const Connect = lazy(() => import("../features/connect/ConnectPage"));
const GroundReport = lazy(() => import("../features/connect/GroundReportPage"));
const Onboarding = lazy(() => import("../features/onboarding/OnboardingPage"));
const Login = lazy(() => import("../features/auth/LoginPage"));

const page = (Component: LazyExoticComponent<ComponentType>) => (
  <Suspense fallback={<PagePending />}>
    <Component />
  </Suspense>
);

// Clean information architecture: primary destinations + secondary, plus the
// public onboarding/login pages that live outside the workspace shell.
export const router = createBrowserRouter(
  [
    {
      path: "/welcome",
      element: <PublicShell>{page(Onboarding)}</PublicShell>,
      errorElement: <RouteError />,
    },
    {
      path: "/login",
      element: <PublicShell>{page(Login)}</PublicShell>,
      errorElement: <RouteError />,
    },
    {
      path: "/",
      element: <App />,
      errorElement: <RouteError />,
      children: [
        { index: true, element: page(Overview) },
        { path: "sentiment", element: page(Sentiment) },
        { path: "map", element: page(MapPage) },
        { path: "analytics", element: page(Analytics) },
        { path: "inbox", element: page(InboxPage) },
        { path: "assistant", element: page(Assistant) },
        { path: "competition", element: page(Competition) },
        { path: "alerts", element: page(Alerts) },
        { path: "content", element: page(ContentPage) },
        { path: "campaigns", element: page(Campaigns) },
        { path: "assets", element: page(Assets) },
        { path: "automations", element: page(Automations) },
        { path: "notifications", element: page(Notifications) },
        { path: "connections", element: page(Connections) },
        // Secondary
        { path: "settings", element: page(Account) },
        { path: "connect", element: page(Connect) },
        { path: "note", element: page(GroundReport) },
        { path: "*", element: <NotFound /> },
      ],
    },
  ],
  { future: { v7_relativeSplatPath: true } },
);
