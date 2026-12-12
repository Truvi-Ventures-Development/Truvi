import { useEffect, useLayoutEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, LayoutDashboard, LogOut } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { dashboardPath, roleDisplayLabel } from "@/lib/rolePaths";
import type { User } from "@/types";
import UserMenu from "@/components/UserMenu";
import { useAuthStore } from "@/store/authStore";
import { InNavbarContext, useNavChrome } from "@/lib/navChrome";
import PageBackLink from "@/components/PageBackLink";
import { ThemeToggle, useTheme } from "@/components/theme/ThemeProvider";

/* Brand: the header logo reads TRUVI VENTURES; TRUVI is used elsewhere. */

const WA_URL =
  "https://wa.me/917054280101?text=Hi%20Truvi%20Ventures%2C%20I%20would%20like%20to%20know%20more!";

/**
 * Header brand. Prefers the horizontal wordmark image; if that file hasn't
 * been uploaded (or fails to load), falls back to the app icon + text so the
 * navbar never shows a broken image.
 */
function BrandLogo() {
  const { theme } = useTheme();
  return (
    <span className="truvi-nav-brand">
      <img
        src={theme === "light" ? "/brand/icon.png" : "/brand/icon-white.png"}
        alt=""
        aria-hidden="true"
      />
      <span>TRUVI VENTURES</span>
    </span>
  );
}

function WhatsAppNavIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <path
        d="M27.25 4.74A15.36 15.36 0 0 0 16.02 0C7.26 0 .13 7.13.13 15.89c0 2.8.73 5.54 2.12 7.95L0 32l8.36-2.19a15.88 15.88 0 0 0 7.64 1.95h.01c8.75 0 15.88-7.13 15.88-15.89A15.79 15.79 0 0 0 27.25 4.74ZM16.02 29.1a13.18 13.18 0 0 1-6.72-1.84l-.48-.29-4.96 1.3 1.32-4.82-.32-.5a13.15 13.15 0 0 1-2.02-7c0-7.28 5.93-13.21 13.22-13.21a13.14 13.14 0 0 1 9.34 3.87 13.1 13.1 0 0 1 3.86 9.35c0 7.28-5.93 13.14-13.24 13.14Zm7.25-9.87c-.4-.2-2.35-1.16-2.72-1.29-.36-.13-.63-.2-.9.2-.26.39-1.02 1.29-1.25 1.56-.23.26-.46.3-.86.1a10.87 10.87 0 0 1-3.2-1.98 11.9 11.9 0 0 1-2.22-2.75c-.23-.39-.02-.6.17-.8.18-.17.4-.46.6-.69.2-.23.26-.4.4-.66.13-.26.06-.5-.04-.7-.1-.19-.9-2.15-1.23-2.94-.32-.77-.64-.67-.89-.68h-.76c-.26 0-.69.1-1.06.5-.36.4-1.38 1.35-1.38 3.28s1.42 3.8 1.61 4.06c.2.26 2.77 4.23 6.71 5.93.94.4 1.67.64 2.24.82.94.3 1.8.26 2.47.16.75-.11 2.35-.96 2.68-1.89.33-.92.33-1.7.23-1.87-.1-.17-.36-.27-.76-.46Z"
        fill="#3B82F6"
      />
    </svg>
  );
}

/** Every primary navbar item points to a real route, not a homepage hash. */
export type NavLink = { label: string; to: string };

// Pricing is intentionally NOT here — it's gated behind sign-in and only shown
// to authenticated roles (see navLinksForRole).
const NAV_LINKS: NavLink[] = [
  { label: "Projects", to: "/projects" },
  { label: "Locations", to: "/map" },
  { label: "Intelligence", to: "/intelligence" },
  { label: "Ask Truvi", to: "/ask-truvi" },
  { label: "Developers", to: "/for-developers" },
  { label: "About Truvi", to: "/about" },
  { label: "Investor Club", to: "/investor-club" },
];

/**
 * Role-scoped navigation (per the Truvi role-flow). Every signed-in role gets
 * a "Dashboard" entry first so the navbar never looks empty, followed by the
 * pages that role is actually allowed to use:
 *  - Buyer      → Dashboard + Projects + Intelligence + Ask Truvi
 *  - CP         → Dashboard + Projects + For Developers + Ask Truvi
 *  - Developer  → Dashboard + Projects + For Developers
 *  - Ambassador → Dashboard (My Tasks) only — field agents aren't shown the
 *    marketing/inventory nav — resolves "ambassador can see every page"
 *  - Admin / Verifier → Dashboard + Projects + Intelligence
 *  - Signed-out visitors → full marketing nav
 */
export function navLinksForRole(user?: Pick<User, "role" | "email"> | null): NavLink[] {
  if (!user) return NAV_LINKS; // guests get the marketing nav

  const dash = (label: string): NavLink => ({ label, to: dashboardPath(user) });

  switch (user.role) {
    case "AMBASSADOR":
      return [
        dash("My Tasks"),
        { label: "Projects", to: "/projects" },
        { label: "Locations", to: "/map" },
        { label: "For Developers", to: "/for-developers" },
      ];
    case "EMPLOYEE":
      // Employee links are deliberately limited to their dashboard and About.
      // Google Meet, Home and Logout remain in the account dropdown.
      return [
        dash("Dashboard"),
        { label: "Marketing OS", to: "/employee/marketing" },
        { label: "About", to: "/about" },
      ];
    case "MARKETING_PARTNER":
      return [dash("Partner workspace")];
    case "BUYER":
      return [
        dash("Dashboard"),
        { label: "Projects", to: "/projects" },
        { label: "Locations", to: "/map" },
        { label: "Intelligence", to: "/intelligence" },
        { label: "Pricing", to: "/pricing" },
        { label: "Ask Truvi", to: "/ask-truvi" },
      ];
    case "CP":
      return [
        dash("Dashboard"),
        { label: "Projects", to: "/projects" },
        { label: "Locations", to: "/map" },
        { label: "Pricing", to: "/pricing" },
      ];
    case "DEVELOPER":
      return [
        dash("Dashboard"),
        { label: "Projects", to: "/projects" },
        { label: "Locations", to: "/map" },
        { label: "Pricing", to: "/pricing" },
        { label: "For Developers", to: "/for-developers" },
      ];
    case "ADMIN":
    case "VERIFIER":
      return [
        dash("Dashboard"),
        { label: "Projects", to: "/projects" },
        { label: "Locations", to: "/map" },
        { label: "Intelligence", to: "/intelligence" },
      ];
    default:
      return NAV_LINKS;
  }
}

function NavItem({
  link,
  onNavigate,
  className,
}: {
  link: (typeof NAV_LINKS)[number];
  onNavigate: () => void;
  className: string;
}) {
  const { pathname } = useLocation();
  const isProjectLink = link.to === "/projects";
  const active = pathname === link.to || pathname.startsWith(`${link.to}/`) ||
    (isProjectLink && (pathname === "/inventory" || pathname.startsWith("/inventory/")));
  return (
    <Link
      to={link.to}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`${className} ${active ? "text-[var(--trust)] after:scale-x-100" : "after:scale-x-0"} relative after:absolute after:-bottom-1 after:left-0 after:hidden after:h-px after:w-full after:origin-left after:bg-[var(--trust)]/75 after:transition-transform md:after:block`}
    >
      {link.label}
    </Link>
  );
}

/**
 * The site navbar. Pages may render it themselves (they pad their content
 * for it); every other page gets it from <GlobalNav /> in App (`global`).
 * The "← Back" link sits under the bar (PageBackLink), never inside it: a page
 * rendering its own navbar gets it here; `hideBack` drops it on a page that
 * has its own back link.
 */
export function SiteNav({ global = false, hideBack = false, transparent = false }: { global?: boolean; hideBack?: boolean; transparent?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { user, isAuthenticated, logout } = useAuth();
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const sessionRestoreFailed = useAuthStore((s) => s.sessionRestoreFailed);
  const mountNav = useNavChrome((s) => s.mount);
  const unmountNav = useNavChrome((s) => s.unmount);

  // Register before paint so the app-level navbar steps aside (no flash of two bars).
  useLayoutEffect(() => {
    mountNav(!global);
    return () => unmountNav(!global);
  }, [global, mountNav, unmountNav]);


  // Close the mobile menu whenever the route changes
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Lock page scroll while the mobile menu is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [open]);

  const close = () => setOpen(false);

  // The homepage is public, so keep its marketing links visible while the
  // saved session is being restored. Other routes wait for the role before
  // rendering role-specific navigation.
  const visibleLinks = pathname === "/"
    ? NAV_LINKS
    : isInitialized || sessionRestoreFailed
      ? navLinksForRole(user)
      : [];

  return (
    <InNavbarContext.Provider value={true}>
    <header
      className="fixed top-0 left-0 right-0 z-50 px-4 pb-4 sm:px-6 md:px-12 md:pb-5"
      /* On the native app / notched phones the WebView runs edge-to-edge under
         the status bar (time, battery, signal). Add the device's safe-area
         inset on top of the normal padding so the glass bar never hides behind
         the status bar. On the desktop browser env() is 0, so this is a no-op. */
      style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
    >
      <div
        className={`truvi-global-nav-surface mx-auto flex w-full flex-nowrap items-center justify-between gap-4 rounded-full glass px-4 py-2.5 sm:px-5 ${pathname === "/" || pathname === "/investor-club" ? "max-w-[1400px]" : "max-w-[1320px]"}`}
        /* Keep the default surface opaque enough for readability; the homepage
           can opt into a little more transparency to reveal its cityscape. */
        style={{ backgroundColor: transparent ? "rgba(10,13,20,0.76)" : "rgba(10,13,20,0.9)" }}
      >
        <div className="flex shrink-0 items-center gap-2">
          <Link
            to="/"
            onClick={close}
            className="flex shrink-0 items-center gap-2 font-display text-sm font-semibold tracking-tight sm:text-base"
          >
            <BrandLogo />
          </Link>
        </div>

        {/* Desktop links — centered so the bar stays balanced whatever the count */}
        {/* At narrower laptop / high-zoom widths, keep the main destinations
            visible and leave secondary links in the menu instead of hiding all
            navigation behind the hamburger. */}
        <nav aria-label="Primary navigation" className="hidden min-w-0 flex-1 items-center justify-center gap-2 text-[9px] uppercase tracking-[0.04em] text-muted-foreground md:flex xl:hidden">
          {visibleLinks.slice(0, 3).map((link) => (
            <NavItem key={link.label} link={link} onNavigate={close} className="shrink-0 whitespace-nowrap transition-colors hover:text-foreground" />
          ))}
        </nav>
        <nav aria-label="Primary navigation" className="hidden min-w-0 flex-1 items-center justify-center gap-1 text-[9px] uppercase tracking-[0.045em] text-muted-foreground xl:flex 2xl:gap-2 2xl:text-[11px] 2xl:tracking-[0.08em]">
          {visibleLinks.map((link) => (
            <NavItem key={link.label} link={link} onNavigate={close} className="shrink-0 whitespace-nowrap transition-colors hover:text-foreground" />
          ))}
        </nav>

        <div className="ml-2 flex shrink-0 items-center gap-2">
          <motion.a
            href={WA_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chat on WhatsApp"
            whileHover={{ scale: 1.05, boxShadow: "0 0 22px rgba(217,164,74,0.45)" }}
            whileTap={{ scale: 0.96 }}
            /* Hidden on phones to keep the bar uncluttered — WhatsApp is in the
               mobile menu below. Shown from sm up. */
            className="hidden items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition-all xl:flex xl:px-4"
            style={{
              background: "rgba(59,130,246,0.12)",
              border: "1px solid rgba(59,130,246,0.45)",
              color: "#3B82F6",
            }}
          >
            <WhatsAppNavIcon />
            <span className="hidden sm:inline">WhatsApp</span>
          </motion.a>

          <ThemeToggle showLabel={false} />

          {/* Account: name + dashboard + logout when signed in; Sign in / Join otherwise */}
          <UserMenu />

          {/* Mobile menu toggle */}
          <button
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            className="grid size-9 shrink-0 place-items-center rounded-full border border-white/15 text-foreground/90 transition hover:bg-white/10 xl:hidden"
          >
            {open ? <X size={17} /> : <Menu size={17} />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {open && (
          <>
            {/* Backdrop — closes the menu on tap */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={close}
              className="fixed inset-0 -z-10 bg-black/60 backdrop-blur-sm xl:hidden"
            />
            <motion.nav
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="truvi-global-nav-mobile mx-auto mt-2 flex max-w-[1096px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0a0d14]/95 shadow-2xl shadow-black/50 backdrop-blur-xl xl:hidden"
            >
              {/* Drop the dashboard entry here — the auth section below renders
                  a richer "My {role} Dashboard" link, so we avoid duplicating it. */}
              {visibleLinks
                .filter((link) => !(user && link.to === dashboardPath(user)))
                .map((link) => (
                  <NavItem
                    key={link.label}
                    link={link}
                    onNavigate={close}
                    className="border-b border-white/5 px-5 py-3.5 text-sm uppercase tracking-[0.16em] text-foreground/85 transition hover:bg-white/5 hover:text-foreground"
                  />
                ))}

              {/* Auth section (mobile). Stay silent while session recovery runs. */}
              {isInitialized && isAuthenticated && user ? (
                <>
                  <Link
                    to={dashboardPath(user)}
                    onClick={close}
                    className="flex items-center gap-2 border-b border-white/5 px-5 py-3.5 text-sm font-semibold text-[var(--trust)]"
                  >
                    <LayoutDashboard size={15} />
                    My {roleDisplayLabel(user)} Dashboard
                  </Link>
                  <button
                    onClick={async () => {
                      close();
                      await logout();
                    }}
                    className="flex w-full items-center gap-2 border-b border-white/5 px-5 py-3.5 text-left text-sm font-semibold text-red-300"
                  >
                    <LogOut size={15} />
                    Logout ({user.name})
                  </button>
                </>
              ) : isInitialized ? (
                <Link
                  to="/login"
                  onClick={close}
                  className="border-b border-white/5 px-5 py-3.5 text-sm font-semibold text-[var(--trust)]"
                >
                  Sign in / Join
                </Link>
              ) : null}
              <a
                href={WA_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={close}
                className="flex items-center gap-2 px-5 py-3.5 text-sm font-semibold"
                style={{ color: "#3B82F6" }}
              >
                <WhatsAppNavIcon />
                Chat on WhatsApp
              </a>
            </motion.nav>
          </>
        )}
      </AnimatePresence>
    </header>
    {!global && !hideBack && <PageBackLink floating />}
    </InNavbarContext.Provider>
  );
}

export default SiteNav;
