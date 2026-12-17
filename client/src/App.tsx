import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Toaster } from "sonner";
import ChunkLoadBoundary from "@/components/ChunkLoadBoundary";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import WelcomeGate from "@/components/WelcomeGate";
import Onboarding from "@/components/Onboarding";
import WhatsAppChannelPrompt from "@/components/WhatsAppChannelPrompt";
import OnboardingMeetPrompt from "@/components/OnboardingMeetPrompt";
import AskTruvi from "@/components/AskTruvi";
import { CursorGlow } from "@/components/landing/CursorGlow";
import { useTheme, ThemeToggle } from "@/components/theme/ThemeProvider";
import { DashboardSkeleton, RouteSkeleton } from "@/components/ui/PageSkeleton";
// Keep auth screens eager so switching between them never triggers a route
// chunk download or the global Suspense loading screen.
import LoginPage from "@/pages/LoginPage";
import SignupPage from "@/pages/SignupPage";

const AmbientBackground = lazy(() =>
  import("@/components/landing/AmbientBackground").then((m) => ({ default: m.AmbientBackground })),
);

// Keep the shell eager, but split the large landing-page bundle so sign-up and
// authenticated routes do not have to download and parse marketing animations.
import GlobalNav, { GLOBAL_NAV_OFFSET, useGlobalNavVisible } from "@/components/GlobalNav";
import PageBackLink from "@/components/PageBackLink";
import { hasOwnShell, showsNavBack } from "@/lib/navChrome";
import { dashboardPath } from "@/lib/rolePaths";
import { useAuthStore } from "@/store/authStore";
import OfflineBanner from "@/components/OfflineBanner";
import { IS_TOUCH } from "@/lib/device";
import { initializeAuthSession } from "@/lib/api";
import { TermsPage, RefundPolicyPage, PrivacyPolicyPage } from "@/pages/policy/PolicyPages";

// Every other route page is lazy-loaded, so the initial download is tiny and
// the app opens fast; each page's code is fetched only when its route opens.
const LandingPage = lazy(() => import("@/pages/LandingPage"));
const IntelligencePage = lazy(() => import("@/pages/IntelligencePage"));
const ForDevelopersPage = lazy(() => import("@/pages/ForDevelopersPage"));
const AskTruviPage = lazy(() => import("@/pages/AskTruviPage"));
const HomePage = lazy(() => import("@/pages/HomePage"));
const JoinPage = lazy(() => import("@/pages/JoinPage"));
const AboutPage = lazy(() => import("@/pages/AboutPage"));
const ForgotPasswordPage = lazy(() => import("@/pages/ForgotPasswordPage"));
const VerifyEmailPage = lazy(() => import("@/pages/VerifyEmailPage"));
const UnauthorizedPage = lazy(() => import("@/pages/UnauthorizedPage"));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage"));
const LegalPage = lazy(() => import("@/pages/LegalPage"));
const TruviInvestPage = lazy(() => import("@/pages/TruviInvestPage"));
const InvestorClubPage = lazy(() => import("@/pages/InvestorClubPage"));
const PrivacyCenterPage = lazy(() => import("@/pages/PrivacyCenterPage"));
const RestoreAccountPage = lazy(() => import("@/pages/RestoreAccountPage"));
const GrievancePage = lazy(() => import("@/pages/GrievancePage"));

const AdminOsDashboardPage = lazy(() => import("@/pages/admin/AdminOsDashboardPage"));
const AdminOsLayout = lazy(() => import("@/pages/admin/AdminOsDashboardPage").then((m) => ({ default: m.AdminOsLayout })));
const AdminUsersPage = lazy(() => import("@/pages/admin/AdminUsersPage"));
const AdminEmployeeManagementPage = lazy(() => import("@/pages/admin/AdminEmployeeManagementPage"));
const EmployeeDashboardPage = lazy(() => import("@/pages/employee/EmployeeDashboardPage"));
const EmployeeActivatePage = lazy(() => import("@/pages/EmployeeActivatePage"));
const AdminUserProfilePage = lazy(() => import("@/pages/admin/AdminUserProfilePage"));
const AdminListingsPage = lazy(() => import("@/pages/admin/AdminListingsPage"));
const AdminPropertyIntelligencePage = lazy(() => import("@/pages/admin/AdminPropertyIntelligencePage"));
const AdminScoresPage = lazy(() => import("@/pages/admin/AdminScoresPage"));
const AdminLeadsPage = lazy(() => import("@/pages/admin/AdminLeadsPage"));
const AdminBuyerCrmPage = lazy(() => import("@/pages/admin/AdminBuyerCrmPage"));
const AdminOffersPage = lazy(() => import("@/pages/admin/AdminOffersPage"));
const AdminMeetingsPage = lazy(() => import("@/pages/admin/AdminMeetingsPage"));
const MeetPage = lazy(() => import("@/pages/MeetPage"));
const AdminProjectManagePage = lazy(() => import("@/pages/admin/AdminProjectManagePage"));
const AdminRevenuePage = lazy(() => import("@/pages/admin/AdminRevenuePage"));
const AdminSettingsPage = lazy(() => import("@/pages/admin/AdminSettingsPage"));
const AdminCompliancePage = lazy(() => import("@/pages/admin/AdminCompliancePage"));
const FounderDashboardPage = lazy(() => import("@/pages/FounderDashboardPage"));
const AmbassadorSignupPage = lazy(() => import("@/pages/AmbassadorSignupPage"));
const AmbassadorLoginPage = lazy(() => import("@/AmbassadorLoginPage"));
const AmbassadorDashboardPage = lazy(() => import("@/pages/AmbassadorDashboardPage"));
const AmbassadorOperatingSystemPage = lazy(() => import("@/pages/AmbassadorOperatingSystemPage"));
const AmbassadorCertificatePage = lazy(() => import("@/pages/AmbassadorCertificatePage"));

const DeveloperDashboardPage = lazy(() => import("@/pages/developer/DeveloperDashboardPage"));
const DeveloperInventoryPage = lazy(() => import("@/pages/developer/DeveloperInventoryPage"));
const DeveloperSalesPage = lazy(() => import("@/pages/developer/DeveloperSalesPage"));
const DeveloperAnalyticsPage = lazy(() => import("@/pages/developer/DeveloperAnalyticsPage"));
const DeveloperMarketingPage = lazy(() => import("@/pages/developer/DeveloperMarketingPage"));
const NewProjectPage = lazy(() => import("@/pages/developer/NewProjectPage"));
const DeveloperGuidePage = lazy(() => import("@/pages/developer/DeveloperGuidePage"));
const CpGuidePage = lazy(() => import("@/pages/cp/CpGuidePage"));
const ProjectDetailPage = lazy(() => import("@/pages/developer/ProjectDetailPage"));

const CPDashboardPage = lazy(() => import("@/pages/cp/CPDashboardPage"));
const CpCommissionsPage = lazy(() => import("@/pages/cp/CpCommissionsPage"));
const MarketplacePage = lazy(() => import("@/pages/cp/MarketplacePage"));
const LearningAcademyPage = lazy(() => import("@/pages/cp/LearningAcademyPage"));
const TruviConnectPage = lazy(() => import("@/pages/cp/TruviConnectPage"));
const SalesHubPage = lazy(() => import("@/pages/cp/SalesHubPage"));
const AIHubPage = lazy(() => import("@/pages/cp/AIHubPage"));
const BusinessHubPage = lazy(() => import("@/pages/cp/BusinessHubPage"));
const GrowthHubPage = lazy(() => import("@/pages/cp/GrowthHubPage"));
const OnboardDevelopersPage = lazy(() => import("@/pages/cp/OnboardDevelopersPage"));
const BuyerDashboardPage = lazy(() => import("@/pages/buyer/BuyerDashboardPage"));
const RequirementsPage = lazy(() => import("@/pages/RequirementsPage"));
const NotificationPreferencesPage = lazy(() => import("@/pages/NotificationPreferencesPage"));
const BuyerProjectsPage = lazy(() => import("@/pages/buyer/BuyerProjectsPage"));
const ComparePage = lazy(() => import("@/pages/buyer/ComparePage"));
const HabitatPage = lazy(() => import("@/pages/habitat/HabitatPage"));
const HabitatInvitePage = lazy(() => import("@/pages/habitat/HabitatInvitePage"));
const HabitatProviderPage = lazy(() => import("@/pages/habitat/HabitatProviderPage"));
const HabitatAdminPage = lazy(() => import("@/pages/habitat/HabitatAdminPage"));
const HabitatDeveloperPage = lazy(() => import("@/pages/habitat/HabitatDeveloperPage"));
const InventoryPage = lazy(() => import("@/pages/InventoryPage"));
const ProjectPresentationPage = lazy(() => import("@/pages/ProjectPresentationPage"));
const ProjectLandingPage = lazy(() => import("@/pages/ProjectLandingPage"));
const PipelinePage = lazy(() => import("@/pages/crm/PipelinePage"));
const BookingsPage = lazy(() => import("@/pages/crm/BookingsPage"));
const AdminAuditLogsPage = lazy(() => import("@/pages/admin/AdminAuditLogsPage"));
const VaultPage = lazy(() => import("@/pages/VaultPage"));

// Leaflet only loads when someone opens the map; the 3D viewer is its own chunk.
const ProjectsMapPage = lazy(() => import("@/pages/ProjectsMapPage"));
const ThreeDViewPage = lazy(() => import("@/pages/ThreeDViewPage"));

const AdminEnquiriesPage = lazy(() => import("@/pages/admin/AdminEnquiriesPage"));
const AdminInvestorConversationsPage = lazy(() => import("@/pages/admin/AdminInvestorConversationsPage"));
const AdminCallsPage = lazy(() => import("@/pages/admin/AdminCallsPage"));
const AdminVouchersPage = lazy(() => import("@/pages/admin/AdminVouchersPage"));
const AdminAmbassadorTasksPage = lazy(() => import("@/pages/admin/AdminAmbassadorTasksPage"));
const AdminAmbassadorOperatingSystemPage = lazy(() => import("@/pages/admin/AdminAmbassadorOperatingSystemPage"));
const AdminPaymentsPage = lazy(() => import("@/pages/admin/AdminPaymentsPage"));
const AdminVerificationPage = lazy(() => import("@/pages/admin/AdminVerificationPage"));
const AdminKycPage = lazy(() => import("@/pages/admin/AdminKycPage"));
const AdminReferralLeadsPage = lazy(() => import("@/pages/admin/AdminReferralLeadsPage"));
const AdminDocumentsPage = lazy(() => import("@/pages/admin/AdminDocumentsPage"));
const AdminFinancePage = lazy(() => import("@/pages/admin/AdminFinancePage"));
const AdminCommissionsPage = lazy(() => import("@/pages/admin/AdminCommissionsPage"));
const AdminInvestmentsPage = lazy(() => import("@/pages/admin/AdminInvestmentsPage"));
const AdminAmbassadorKnowledgePage = lazy(() => import("@/pages/admin/AdminAmbassadorKnowledgePage"));
const AdminAcademyPage = lazy(() => import("@/pages/admin/AdminAcademyPage"));
const MarketingManagementPage = lazy(() => import("@/pages/admin/MarketingManagementPage"));
const AdminNotificationsPage = lazy(() => import("@/pages/admin/AdminNotificationsPage"));
const AdminRequirementsPage = lazy(() => import("@/pages/admin/AdminRequirementsPage"));
const MarketingDashboardPage = lazy(() => import("@/pages/marketing/MarketingDashboardPage"));
const MarketingOsPage = lazy(() => import("@/pages/marketing/MarketingOsPage"));
const PartnerMarketingDashboardPage = lazy(() => import("@/pages/marketing/PartnerMarketingDashboardPage"));
const MarketingPartnerActivatePage = lazy(() => import("@/pages/marketing/MarketingPartnerActivatePage"));
const PricingPage = lazy(() => import("@/pages/PricingPage"));
const PaymentSuccessPage = lazy(() => import("@/pages/PaymentSuccessPage"));
const PaymentFailedPage = lazy(() => import("@/pages/PaymentFailedPage"));

// The Founder Dashboard ships its own AI Copilot FAB, so suppress the global
// floating assistants there to avoid two overlapping buttons.
/** Route-aware skeleton while a lazy page chunk is loading. */
function RouteFallback() {
  const { pathname } = useLocation();
  const globalNavVisible = useGlobalNavVisible();
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return <DashboardSkeleton variant="admin" />;
  if (pathname === "/founder/dashboard") return <DashboardSkeleton variant="founder" />;
  if (pathname === "/employee/dashboard") return <DashboardSkeleton variant="employee" />;
  return <RouteSkeleton showTopBar={!globalNavVisible} />;
}

/** Routes with a dedicated full-screen shell (welcome tour / 3D viewer) still
 * expose the same theme preference even though they don't render SiteNav. */
function StandaloneThemeToggle() {
  const { pathname } = useLocation();
  const visible = pathname === "/welcome" || /^\/(?:inventory|projects)\/[^/]+\/3d$/.test(pathname);
  return visible ? (
    <div className="fixed right-4 top-4 z-[120]">
      <ThemeToggle showLabel={false} />
    </div>
  ) : null;
}

function FloatingAssistants() {
  const { pathname } = useLocation();
  // Employee OS is a focused workspace: no public-page assistant launcher.
  // The Founder Dashboard ships its own Copilot; the Admin OS dashboard uses
  // the same full-screen shell — suppress the global FABs on both.
  if (pathname.startsWith("/employee/") || pathname.startsWith("/founder") || pathname === "/admin/dashboard") return null;
  return (
    <>
      {/* Shared assistant overlay for eligible web routes. */}

      <AskTruvi />
    </>
  );
}

function Ambience() {
  const { pathname } = useLocation();

  // Keep decorative WebGL off touch screens and operational/data-heavy pages.
  // Those pages prioritise input latency, scrolling, tables, maps and forms over
  // an animated background. The landing page uses a static cityscape backdrop;
  // lightweight public/informational pages retain the ambience.
  const operationalRoute =
    /^\/(admin|founder|employee|cp|developer|buyer|ambassador|habitat|crm|marketing|vault|inventory|map|projects)(\/|$)/.test(pathname) ||
    [
      "/help/meet",
      "/login",
      "/signup",
      "/forgot-password",
      "/verify-email",
      "/employee/activate",
      "/pricing",
      "/payment-success",
      "/payment-failed",
    ].includes(pathname);

  // The homepage keeps its own dedicated hero/city scene. Every other
  // route shares the ambient city backdrop. Operational screens render the
  // same city scene as a still frame so a perpetual WebGL loop cannot compete
  // with inventory grids, dashboards, forms or long-page scrolling.
  if (pathname === "/") return null;

  return (
    <>
      <Suspense fallback={null}>
        <AmbientBackground animated={!operationalRoute} />
      </Suspense>
      {!operationalRoute && !IS_TOUCH && <CursorGlow />}
    </>
  );
}


function PageTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  // On touch screens a long slide-up animation can feel slow on each tap, so
  // use a quick opacity-only fade. Desktop keeps the richer motion.
  // The admin OS is one persistent shell: keep it mounted while moving between
  // its modules (only its content area changes), instead of re-animating.
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  const authSwitchRoute = normalizedPath === "/login" || normalizedPath === "/signup";
  const transitionKey = authSwitchRoute ? "/auth-switch" : pathname.startsWith("/admin/") ? "/admin" : pathname;
  const employeeShell = pathname.replace(/\/+$/, "") === "/employee/dashboard";
  const ownShell = hasOwnShell(pathname) || employeeShell;
  const globalNavVisible = useGlobalNavVisible();
  // Full-screen workspaces render their own navigation. Keep their shell flush
  // with the viewport even if a previous route left the shared-nav state stale.
  const navOffset = globalNavVisible && !ownShell;
  const user = useAuthStore((s) => s.user);
  // Keep auth screens focused; the global navbar already provides navigation.
  // Other secondary pages retain their contextual back link.
  const authRoute = authSwitchRoute || ["/forgot-password", "/verify-email"].includes(normalizedPath);
  const pageBack = navOffset && !authRoute && pathname !== "/investor-club" && showsNavBack(pathname, user ? dashboardPath(user) : null);
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={transitionKey}
        initial={{ opacity: 0, y: !authRoute && !IS_TOUCH ? 24 : 0 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: !authRoute && !IS_TOUCH ? -8 : 0 }}
        transition={{ duration: authRoute ? 0.16 : IS_TOUCH ? 0.18 : 0.5, ease: [0.22, 1, 0.36, 1] }}
        className={`relative z-10 min-h-full ${ownShell ? "has-own-shell" : ""} ${employeeShell ? "has-employee-shell" : ""} ${navOffset ? "has-global-nav" : ""} ${pageBack ? "has-page-back" : ""}`}
        // Leave room for the app-level navbar at the top (inside the page's
        // height, so short pages don't scroll) and for the app's bottom tab bar.
        style={{
          ...(navOffset ? { paddingTop: GLOBAL_NAV_OFFSET } : {}),
        }}
      >
        {pageBack && <PageBackLink />}
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/** Crossfade only the auth form while keeping its shared photo shell mounted. */
function AuthRouteTransition() {
  const { pathname } = useLocation();
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";

  return (
    <div className="grid min-w-0">
      <AnimatePresence initial={false} mode="sync">
        <motion.div
          key={normalizedPath}
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -10 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="[grid-area:1/1] min-w-0"
        >
          <Outlet />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/**
 * Employees have a deliberately limited frontend route surface: their own
 * workspace and the company About page. Other roles retain existing routing.
 * ProtectedRoute and server authorization continue to enforce role access.
 */
function EmployeePortalBoundary({ children }: { children: ReactNode }) {
  const user = useAuthStore((state) => state.user);
  const { pathname } = useLocation();
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  const employeeAllowedPaths = ["/", "/home", "/about", "/employee/dashboard", "/employee/marketing", "/help/meet", "/requirements", "/settings/notifications", "/privacy-center", "/restore-account"].includes(normalizedPath);
  if (user?.role === "EMPLOYEE" && !employeeAllowedPaths) {
    return <Navigate to="/employee/dashboard" replace />;
  }
  return <>{children}</>;
}

/** Standalone /welcome route so the tour can be previewed any time (web too). */
function WelcomeRoute() {
  const navigate = useNavigate();
  return <Onboarding onDone={() => navigate("/")} />;
}


export default function App() {
  const { theme } = useTheme();

  // Access tokens are memory-only. Restore a valid session from the HTTP-only
  // refresh cookie before protected routes decide whether to redirect to login.
  useEffect(() => {
    const restoreIfUnknown = () => {
      if (!useAuthStore.getState().isInitialized) void initializeAuthSession();
    };
    const restoreWhenVisible = () => {
      if (document.visibilityState === "visible") restoreIfUnknown();
    };

    void initializeAuthSession();
    // If the API was temporarily unavailable during initial load, retry when
    // connectivity returns or the user comes back to the tab.
    window.addEventListener("online", restoreIfUnknown);
    window.addEventListener("focus", restoreIfUnknown);
    document.addEventListener("visibilitychange", restoreWhenVisible);

    // Keep retrying quietly if the first refresh attempt failed temporarily.
    // The interval becomes a no-op once the server confirms auth or logout.
    const retryTimer = window.setInterval(restoreIfUnknown, 10_000);

    return () => {
      window.removeEventListener("online", restoreIfUnknown);
      window.removeEventListener("focus", restoreIfUnknown);
      document.removeEventListener("visibilitychange", restoreWhenVisible);
      window.clearInterval(retryTimer);
    };
  }, []);

  // Once the app is idle, quietly pre-load the chunks for the screens people
  // open most (Explore + a listing). Their code is then already in memory, so
  // tapping through feels instant instead of showing a loading state. Failures
  // are ignored — this is a best-effort warm-up, not a dependency.
  useEffect(() => {
    const warm = () => {
      import("@/pages/InventoryPage").catch(() => {});
      import("@/pages/ProjectPresentationPage").catch(() => {});
    };
    const w = window as unknown as { requestIdleCallback?: (cb: () => void) => number };
    const id = w.requestIdleCallback ? w.requestIdleCallback(warm) : window.setTimeout(warm, 1800);
    return () => {
      const wc = window as unknown as { cancelIdleCallback?: (id: number) => void };
      if (wc.cancelIdleCallback) wc.cancelIdleCallback(id as number);
      else clearTimeout(id as number);
    };
  }, []);

  return (
    <BrowserRouter>
      <ChunkLoadBoundary>
      <OfflineBanner />
      <Toaster
        position="top-center"
        theme={theme}
        closeButton
        expand
        gap={10}
        // Push notifications clear of the phone status bar / notch so they
        // never render under the clock & battery icons in the app.
        offset="calc(env(safe-area-inset-top, 0px) + 14px)"
        mobileOffset="calc(env(safe-area-inset-top, 0px) + 12px)"
        toastOptions={{
          duration: 4000,
          // A clean glassy card instead of a flat colour bar — the status icon
          // (green tick / red cross) carries the colour, the surface stays dark.
          style: {
            background: theme === "light" ? "rgba(255,255,255,0.97)" : "rgba(13,18,25,0.96)",
            border: theme === "light" ? "1px solid rgba(71,85,105,0.18)" : "1px solid rgba(255,255,255,0.10)",
            borderRadius: "18px",
            boxShadow: theme === "light" ? "0 16px 40px -12px rgba(28,44,68,.18)" : "0 20px 55px -12px rgba(0,0,0,.65)",
            backdropFilter: "blur(14px)",
            WebkitBackdropFilter: "blur(14px)",
            color: theme === "light" ? "#1e293b" : "#f1f5f9",
            padding: "15px 16px",
            fontSize: "14px",
            lineHeight: "1.4",
          },
        }}
      />
      <Ambience />
      <WelcomeGate />
      <WhatsAppChannelPrompt />
      <OnboardingMeetPrompt />
      <FloatingAssistants />
      <GlobalNav />
      <StandaloneThemeToggle />
      <PageTransition>
      <Suspense fallback={<RouteFallback />}>
      <EmployeePortalBoundary>
      <Routes>
        {/* Public marketing pages */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/welcome" element={<WelcomeRoute />} />
        <Route path="/intelligence" element={<IntelligencePage />} />
        <Route path="/for-developers" element={<ForDevelopersPage />} />
        <Route path="/ask-truvi" element={<AskTruviPage />} />
        <Route path="/help/meet" element={<ProtectedRoute roles={["ADMIN", "DEVELOPER", "CP", "BUYER", "AMBASSADOR", "VERIFIER", "EMPLOYEE"]}><MeetPage /></ProtectedRoute>} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/invest" element={<TruviInvestPage />} />
        <Route path="/investor-club" element={<InvestorClubPage />} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/legal" element={<LegalPage />} />
        <Route
          path="/pricing"
          element={
            <ProtectedRoute roles={["ADMIN", "DEVELOPER", "CP", "BUYER", "AMBASSADOR", "VERIFIER"]}>
              <PricingPage />
            </ProtectedRoute>
          }
        />
        <Route path="/payment-success" element={<PaymentSuccessPage />} />
        <Route path="/payment-failed" element={<PaymentFailedPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/refund-policy" element={<RefundPolicyPage />} />
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
        <Route path="/grievance" element={<GrievancePage />} />
        <Route path="/restore-account" element={<RestoreAccountPage />} />
        <Route element={<AuthRouteTransition />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
        </Route>
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/employee/activate" element={<EmployeeActivatePage />} />
        <Route path="/marketing/activate" element={<MarketingPartnerActivatePage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />

        {/* Public projects (legacy /inventory URLs remain supported). */}
        <Route path="/projects" element={<InventoryPage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route path="/map" element={<Suspense fallback={<RouteFallback />}><ProjectsMapPage /></Suspense>} />
        <Route path="/projects/:id/presentation" element={<ProjectPresentationPage />} />
        <Route path="/inventory/:id/presentation" element={<ProjectPresentationPage />} />
        {/* Dedicated public project landing page (shareable, conversion-focused) */}
        <Route path="/projects/:id" element={<ProjectLandingPage />} />
        <Route path="/projects/:id/3d" element={<Suspense fallback={<RouteFallback />}><ThreeDViewPage /></Suspense>} />
        <Route path="/inventory/:id/3d" element={<Suspense fallback={<RouteFallback />}><ThreeDViewPage /></Suspense>} />

        {/* Marketing Dashboard — access-gated per-user (server enforces). */}
        <Route path="/marketing" element={<ProtectedRoute roles={["ADMIN", "DEVELOPER", "CP", "BUYER", "AMBASSADOR", "VERIFIER"]}><MarketingDashboardPage /></ProtectedRoute>} />
        <Route path="/marketing/partner" element={<ProtectedRoute roles={["MARKETING_PARTNER"]}><PartnerMarketingDashboardPage /></ProtectedRoute>} />

        {/* Admin */}
        {/* Admin — one persistent OS shell (sidebar + top bar); each module opens
            inside it without leaving the page, like a single-page app. */}
        <Route path="/admin" element={<ProtectedRoute roles={["ADMIN", "VERIFIER"]}><AdminOsLayout /></ProtectedRoute>}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<ProtectedRoute roles={["ADMIN"]}><AdminOsDashboardPage /></ProtectedRoute>} />
          <Route path="users" element={<ProtectedRoute roles={["ADMIN"]}><AdminUsersPage /></ProtectedRoute>} />
          <Route path="employees" element={<ProtectedRoute roles={["ADMIN"]}><AdminEmployeeManagementPage /></ProtectedRoute>} />
          <Route path="users/:id" element={<ProtectedRoute roles={["ADMIN"]}><AdminUserProfilePage /></ProtectedRoute>} />
          <Route path="listings" element={<ProtectedRoute roles={["ADMIN"]}><AdminListingsPage /></ProtectedRoute>} />
          <Route path="property-intelligence" element={<ProtectedRoute roles={["ADMIN"]}><AdminPropertyIntelligencePage /></ProtectedRoute>} />
          <Route path="scores" element={<ProtectedRoute roles={["ADMIN"]}><AdminScoresPage /></ProtectedRoute>} />
          <Route path="leads" element={<ProtectedRoute roles={["ADMIN"]}><AdminLeadsPage /></ProtectedRoute>} />
          <Route path="buyer-crm" element={<ProtectedRoute roles={["ADMIN"]}><AdminBuyerCrmPage /></ProtectedRoute>} />
          <Route path="offers" element={<ProtectedRoute roles={["ADMIN"]}><AdminOffersPage /></ProtectedRoute>} />
          <Route path="meetings" element={<ProtectedRoute roles={["ADMIN"]}><AdminMeetingsPage /></ProtectedRoute>} />
          <Route path="listings/:id" element={<ProtectedRoute roles={["ADMIN"]}><AdminProjectManagePage /></ProtectedRoute>} />
          <Route path="enquiries" element={<ProtectedRoute roles={["ADMIN"]}><AdminEnquiriesPage /></ProtectedRoute>} />
          <Route path="investor-conversations" element={<ProtectedRoute roles={["ADMIN"]}><AdminInvestorConversationsPage /></ProtectedRoute>} />
          <Route path="calls" element={<ProtectedRoute roles={["ADMIN"]}><AdminCallsPage /></ProtectedRoute>} />
          <Route path="vouchers" element={<ProtectedRoute roles={["ADMIN"]}><AdminVouchersPage /></ProtectedRoute>} />
          <Route path="revenue" element={<ProtectedRoute roles={["ADMIN"]}><AdminRevenuePage /></ProtectedRoute>} />
          <Route path="settings" element={<ProtectedRoute roles={["ADMIN"]}><AdminSettingsPage /></ProtectedRoute>} />
          <Route path="compliance" element={<ProtectedRoute roles={["ADMIN"]}><AdminCompliancePage /></ProtectedRoute>} />
          <Route path="ambassador-tasks" element={<ProtectedRoute roles={["ADMIN"]}><AdminAmbassadorTasksPage /></ProtectedRoute>} />
          <Route path="ambassador-operating-system" element={<ProtectedRoute roles={["ADMIN"]}><AdminAmbassadorOperatingSystemPage /></ProtectedRoute>} />
          <Route path="payments" element={<ProtectedRoute roles={["ADMIN"]}><AdminPaymentsPage /></ProtectedRoute>} />
          <Route path="marketing" element={<ProtectedRoute roles={["ADMIN"]}><MarketingManagementPage /></ProtectedRoute>} />
          <Route path="marketing-os" element={<ProtectedRoute roles={["ADMIN"]}><MarketingOsPage /></ProtectedRoute>} />
          <Route path="notifications" element={<ProtectedRoute roles={["ADMIN"]}><AdminNotificationsPage /></ProtectedRoute>} />
          <Route path="requirements" element={<ProtectedRoute roles={["ADMIN"]}><AdminRequirementsPage /></ProtectedRoute>} />
          <Route path="verification" element={<ProtectedRoute roles={["ADMIN", "VERIFIER"]}><AdminVerificationPage /></ProtectedRoute>} />
          <Route path="kyc" element={<ProtectedRoute roles={["ADMIN"]}><AdminKycPage /></ProtectedRoute>} />
          <Route path="referral-leads" element={<ProtectedRoute roles={["ADMIN"]}><AdminReferralLeadsPage /></ProtectedRoute>} />
          <Route path="documents" element={<ProtectedRoute roles={["ADMIN"]}><AdminDocumentsPage /></ProtectedRoute>} />
          <Route path="finance" element={<ProtectedRoute roles={["ADMIN"]}><AdminFinancePage /></ProtectedRoute>} />
          <Route path="commissions" element={<ProtectedRoute roles={["ADMIN"]}><AdminCommissionsPage /></ProtectedRoute>} />
          <Route path="investments" element={<ProtectedRoute roles={["ADMIN"]}><AdminInvestmentsPage /></ProtectedRoute>} />
          <Route path="ambassador-knowledge" element={<ProtectedRoute roles={["ADMIN"]}><AdminAmbassadorKnowledgePage /></ProtectedRoute>} />
          <Route path="academy" element={<ProtectedRoute roles={["ADMIN"]}><AdminAcademyPage /></ProtectedRoute>} />
          <Route path="audit-logs" element={<ProtectedRoute roles={["ADMIN"]}><AdminAuditLogsPage /></ProtectedRoute>} />
          <Route path="habitat" element={<ProtectedRoute roles={["ADMIN"]}><HabitatAdminPage /></ProtectedRoute>} />
        </Route>
        <Route path="/founder/dashboard" element={<ProtectedRoute roles={["ADMIN"]}><FounderDashboardPage /></ProtectedRoute>} />
        <Route path="/employee/dashboard" element={<ProtectedRoute roles={["EMPLOYEE"]}><EmployeeDashboardPage /></ProtectedRoute>} />
        <Route path="/employee/marketing" element={<ProtectedRoute roles={["EMPLOYEE"]}><MarketingOsPage /></ProtectedRoute>} />
        <Route path="/ambassador" element={<AmbassadorSignupPage />} />
        <Route path="/ambassador/signup" element={<AmbassadorSignupPage />} />
        <Route path="/ambassador/login" element={<AmbassadorLoginPage />} />
        <Route path="/ambassador/dashboard" element={<ProtectedRoute roles={["AMBASSADOR"]}><AmbassadorDashboardPage /></ProtectedRoute>} />
        <Route path="/ambassador/operating-system" element={<ProtectedRoute roles={["AMBASSADOR"]}><AmbassadorOperatingSystemPage /></ProtectedRoute>} />
        <Route path="/ambassador/staff-operating-system" element={<ProtectedRoute roles={["ADMIN", "DEVELOPER", "CP", "VERIFIER"]}><AdminAmbassadorOperatingSystemPage /></ProtectedRoute>} />
        <Route path="/ambassador/certificate" element={<ProtectedRoute roles={["AMBASSADOR"]}><AmbassadorCertificatePage /></ProtectedRoute>} />

        {/* Developer (ADMIN may enter to review the full developer workflow) */}
        <Route path="/developer/dashboard" element={<ProtectedRoute roles={["DEVELOPER", "ADMIN"]}><DeveloperDashboardPage /></ProtectedRoute>} />
        <Route path="/developer/guide" element={<ProtectedRoute roles={["DEVELOPER", "ADMIN"]}><DeveloperGuidePage /></ProtectedRoute>} />
        <Route path="/developer/inventory" element={<ProtectedRoute roles={["DEVELOPER", "ADMIN"]}><DeveloperInventoryPage /></ProtectedRoute>} />
        <Route path="/developer/crm" element={<ProtectedRoute roles={["DEVELOPER", "ADMIN"]}><DeveloperSalesPage /></ProtectedRoute>} />
        <Route path="/developer/analytics" element={<ProtectedRoute roles={["DEVELOPER", "ADMIN"]}><DeveloperAnalyticsPage /></ProtectedRoute>} />
        <Route path="/developer/campaigns" element={<ProtectedRoute roles={["DEVELOPER", "ADMIN"]}><DeveloperMarketingPage /></ProtectedRoute>} />
        <Route path="/developer/projects/new" element={<ProtectedRoute roles={["DEVELOPER", "ADMIN"]}><NewProjectPage /></ProtectedRoute>} />
        <Route path="/developer/projects/:id" element={<ProtectedRoute roles={["DEVELOPER", "ADMIN"]}><ProjectDetailPage /></ProtectedRoute>} />

        {/* CP */}
        <Route path="/cp/dashboard" element={<ProtectedRoute roles={["CP"]}><CPDashboardPage /></ProtectedRoute>} />
        <Route path="/cp/commissions" element={<ProtectedRoute roles={["CP", "AMBASSADOR"]}><CpCommissionsPage /></ProtectedRoute>} />
        <Route path="/cp/guide" element={<ProtectedRoute roles={["CP", "ADMIN"]}><CpGuidePage /></ProtectedRoute>} />
        <Route path="/cp/marketplace" element={<ProtectedRoute roles={["CP"]}><MarketplacePage /></ProtectedRoute>} />
        <Route path="/cp/academy" element={<ProtectedRoute roles={["CP"]}><LearningAcademyPage /></ProtectedRoute>} />
        <Route path="/cp/sales" element={<ProtectedRoute roles={["CP"]}><SalesHubPage /></ProtectedRoute>} />
        <Route path="/cp/ai" element={<ProtectedRoute roles={["CP"]}><AIHubPage /></ProtectedRoute>} />
        <Route path="/cp/business" element={<ProtectedRoute roles={["CP"]}><BusinessHubPage /></ProtectedRoute>} />
        <Route path="/cp/growth" element={<ProtectedRoute roles={["CP"]}><GrowthHubPage /></ProtectedRoute>} />
        <Route path="/cp/onboard-developers" element={<ProtectedRoute roles={["CP", "DEVELOPER", "AMBASSADOR"]}><OnboardDevelopersPage /></ProtectedRoute>} />
        <Route path="/cp/connect" element={<ProtectedRoute roles={["CP", "DEVELOPER", "ADMIN"]}><TruviConnectPage /></ProtectedRoute>} />
        <Route path="/crm/pipeline" element={<ProtectedRoute roles={["CP", "DEVELOPER", "ADMIN"]}><PipelinePage /></ProtectedRoute>} />
        <Route path="/bookings" element={<ProtectedRoute roles={["CP", "DEVELOPER", "ADMIN"]}><BookingsPage /></ProtectedRoute>} />
        <Route path="/vault" element={<ProtectedRoute roles={["CP", "DEVELOPER", "ADMIN"]}><VaultPage /></ProtectedRoute>} />

        <Route
          path="/requirements"
          element={<ProtectedRoute roles={["ADMIN", "DEVELOPER", "CP", "BUYER", "AMBASSADOR", "EMPLOYEE"]}><RequirementsPage /></ProtectedRoute>}
        />
        <Route
          path="/privacy-center"
          element={<ProtectedRoute roles={["ADMIN", "DEVELOPER", "CP", "BUYER", "AMBASSADOR", "EMPLOYEE", "VERIFIER"]}><PrivacyCenterPage /></ProtectedRoute>}
        />
        <Route
          path="/settings/notifications"
          element={<ProtectedRoute roles={["ADMIN", "DEVELOPER", "CP", "BUYER", "AMBASSADOR", "EMPLOYEE", "VERIFIER"]}><NotificationPreferencesPage /></ProtectedRoute>}
        />

        {/* Buyer */}
        <Route path="/buyer/dashboard" element={<ProtectedRoute roles={["BUYER"]}><BuyerDashboardPage /></ProtectedRoute>} />
        <Route path="/buyer/projects" element={<ProtectedRoute roles={["BUYER"]}><BuyerProjectsPage /></ProtectedRoute>} />
        <Route path="/buyer/compare" element={<ProtectedRoute roles={["BUYER"]}><ComparePage /></ProtectedRoute>} />
        <Route path="/habitat" element={<ProtectedRoute roles={["BUYER"]}><HabitatPage /></ProtectedRoute>} />
        <Route path="/habitat/developer" element={<ProtectedRoute roles={["DEVELOPER"]}><HabitatDeveloperPage /></ProtectedRoute>} />
        <Route path="/habitat/invite/:code" element={<ProtectedRoute roles={["BUYER"]}><HabitatInvitePage /></ProtectedRoute>} />
        <Route
          path="/habitat/provider"
          element={
            <ProtectedRoute roles={["ADMIN", "DEVELOPER", "CP", "BUYER", "AMBASSADOR", "VERIFIER"]}>
              <HabitatProviderPage />
            </ProtectedRoute>
          }
        />

        {/* 404 — catch-all, must stay last */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </EmployeePortalBoundary>
      </Suspense>
      </PageTransition>
      </ChunkLoadBoundary>
    </BrowserRouter>
  );
}
