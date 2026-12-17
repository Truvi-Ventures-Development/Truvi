import { useEffect, useState } from "react";
import { useNavigate, useSearchParams, useLocation, Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { dashboardPath } from "@/lib/rolePaths";
import { Input, Label, PasswordInput } from "@/components/ui/primitives";
import { OtpStep } from "@/components/auth/OtpStep";
import { AuthCard, AuthShowcaseLayout } from "@/components/auth/AuthShell";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { Loader2 } from "lucide-react";

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const roleParam = searchParams.get("role");
  const isAmbassador = roleParam === "AMBASSADOR";
  const { login, googleLogin, user, isAuthenticated } = useAuth();
  const authReturn = location.state as { returnTo?: string; siteVisitDraft?: unknown } | null;
  const presentationReturnTo =
    authReturn?.returnTo && /^\/inventory\/[^/]+\/presentation$/.test(authReturn.returnTo)
      ? authReturn.returnTo
      : null;
  function navigateAfterAuth(authedUser: NonNullable<typeof user>) {
    if (presentationReturnTo) {
      navigate(presentationReturnTo, {
        replace: true,
        state: { resumeSiteVisit: true, siteVisitDraft: authReturn?.siteVisitDraft },
      });
    } else {
      navigate(dashboardPath(authedUser), { replace: true });
    }
  }
  // One-off success message passed from the password-reset flow.
  const [notice, setNotice] = useState<string | null>(
    (location.state as { notice?: string } | null)?.notice ?? null,
  );

  // Already signed in? Straight to this role's own workspace.
  useEffect(() => {
    if (isAuthenticated && user) navigateAfterAuth(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [feedbackTone, setFeedbackTone] = useState<"error" | "notice" | "credentials">("error");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  // Unverified accounts verify inline on this page instead of bouncing away.
  const [otpPhase, setOtpPhase] = useState<{
    email: string;
    phone?: string;
    initialDelivery?: { emailSent?: boolean; smsSent?: boolean };
  } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setFeedbackTone("error");
    try {
      const loggedIn = await login(email, password);
      // Every role lands in its own workspace — buyers see buyer things,
      // sellers see seller things, developers see developer things.
      navigateAfterAuth(loggedIn);
    } catch (err: any) {
      // Unverified account: the server sent fresh OTPs — verify inline here.
      const data = err?.response?.data;
      if (data?.needsVerification) {
        setOtpPhase({
          email,
          phone: data.phone,
          initialDelivery: {
            emailSent: typeof data.emailSent === "boolean" ? data.emailSent : undefined,
            smsSent: typeof data.smsSent === "boolean" ? data.smsSent : undefined,
          },
        });
        return;
      }
      if (
        err?.response?.status === 503 ||
        data?.code === "DATABASE_NOT_READY" ||
        data?.error === "database_starting"
      ) {
        setFeedbackTone("notice");
        setError(
          data?.message ||
            "Truvi is temporarily reconnecting to its database. Your sign-in details have not been checked. Please try again shortly.",
        );
        return;
      }
      if (
        err?.response?.status === 503 ||
        data?.code === "DATABASE_NOT_READY" ||
        data?.error === "database_starting"
      ) {
        setFeedbackTone("notice");
        setError(
          data?.message ||
            "Truvi is temporarily reconnecting to its database. Your sign-in details have not been checked. Please try again shortly.",
        );
        return;
      }
      if (err?.response?.status === 429 || data?.code === "LOGIN_RATE_LIMITED") {
        setFeedbackTone("notice");
        setError(data?.error || "Sign-in is temporarily paused. Please wait a few minutes before trying again.");
        return;
      }
      if (err?.response?.status === 401) {
        setFeedbackTone("credentials");
        setError("Those sign-in details didn't match. Please check your email and password and try again.");
        return;
      }
      setError(data?.error || "Invalid email or password");
    } finally {
      setLoading(false);
    }
  }

  async function onGoogleCredential(credential: string, nonce: string) {
    setGoogleLoading(true);
    setError(null);
    setFeedbackTone("error");
    try {
      const loggedIn = await googleLogin(credential, nonce);
      navigateAfterAuth(loggedIn);
    } catch (err: any) {
      const data = err?.response?.data;
      if (data?.code === "GOOGLE_ACCOUNT_NOT_FOUND" && typeof data.email === "string" && !isAmbassador) {
        const signupPath = roleParam
          ? `/signup?role=${encodeURIComponent(roleParam)}`
          : "/signup";
        navigate(signupPath, {
          state: {
            ...(authReturn ?? {}),
            googleSignup: {
              credential,
              nonce,
              email: data.email,
              ...(typeof data.name === "string" ? { name: data.name } : {}),
            },
          },
        });
        return;
      }
      if (data?.needsVerification) {
        setOtpPhase({
          email: data.email,
          phone: data.phone,
          initialDelivery: {
            emailSent: typeof data.emailSent === "boolean" ? data.emailSent : undefined,
            smsSent: typeof data.smsSent === "boolean" ? data.smsSent : undefined,
          },
        });
        return;
      }
      if (err?.response?.status === 429 || data?.code === "LOGIN_RATE_LIMITED") {
        setFeedbackTone("notice");
        setError(data?.error || "Sign-in is temporarily paused. Please wait a few minutes before trying again.");
        return;
      }
      setError(data?.error || "Google sign-in failed. Please try again or use your email and password.");
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <main className="relative min-h-[calc(100dvh-5rem)] px-4 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-2 sm:px-6 sm:pb-4 lg:flex lg:items-center lg:px-8 lg:py-2">
      <AuthShowcaseLayout>
        <div className="relative w-full max-w-xs">
        <AuthCard frame={false} className="px-1 py-1 sm:px-2">
            {otpPhase ? (
              <OtpStep
                email={otpPhase.email}
                phone={otpPhase.phone}
                initialDelivery={otpPhase.initialDelivery}
                onVerified={navigateAfterAuth}
                onBack={() => setOtpPhase(null)}
              />
            ) : (
            <>
            <h1 className="text-center font-display text-2xl font-semibold leading-tight tracking-tight">
              <span className="auth-title-text bg-gradient-to-b from-white to-white/60 bg-clip-text text-transparent">Welcome back</span>
            </h1>
            <p className="mt-1 text-center text-xs text-muted-foreground">
              {isAmbassador ? "Sign in to your Ambassador workspace." : "Sign in to your Truvi workspace."}
            </p>

            {notice && (
              <p className="mt-3 rounded-lg border border-emerald-400/25 bg-emerald-950/40 px-3 py-2 text-center text-xs text-emerald-300">
                {notice}
              </p>
            )}

            <form onSubmit={onSubmit} className="mt-4 space-y-3">
              <div className="auth-google-section space-y-2.5">
                <GoogleSignInButton disabled={loading || googleLoading} onCredential={onGoogleCredential} />
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  <span>or sign in with email</span>
                  <span className="h-px flex-1 bg-border" />
                </div>
              </div>
              <div>
                <Label>Email</Label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@example.com"
                  className="h-10 border-white/12 bg-white/[0.04] text-white placeholder:text-white/30 transition-all focus:border-[var(--trust)]/50 focus:bg-white/[0.06] focus:ring-2 focus:ring-[var(--trust)]/20"
                />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <Label className="mb-0">Password</Label>
                  <Link
                    to="/forgot-password"
                    className="auth-accent-link text-xs font-medium text-sky-300 underline-offset-4 hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <PasswordInput
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); if (notice) setNotice(null); }}
                  required
                  placeholder="••••••••"
                  className="h-10 border-white/12 bg-white/[0.04] text-white placeholder:text-white/30 transition-all focus:border-[var(--trust)]/50 focus:bg-white/[0.06] focus:ring-2 focus:ring-[var(--trust)]/20"
                />
              </div>
              {error && (
                <p className={`rounded-lg border px-3 py-2 text-sm ${feedbackTone === "notice" ? "border-sky-400/25 bg-sky-950/40 text-sky-200" : feedbackTone === "credentials" ? "border-white/10 bg-white/[0.04] text-white/75" : "border-red-500/25 bg-red-950/40 text-red-300"}`}>{error}</p>
              )}
              <button
                type="submit"
                disabled={loading || googleLoading}
                className="group relative mt-0.5 flex w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-[var(--trust)] via-[#3b82f6] to-[#2563eb] py-2.5 text-sm font-semibold text-white shadow-[0_12px_32px_-8px_rgba(59,130,246,0.7)] transition-all hover:shadow-[0_16px_40px_-6px_rgba(59,130,246,0.9)] active:scale-[0.99] disabled:opacity-60"
              >
                <span aria-hidden className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full" />
                {(loading || googleLoading) && <Loader2 size={15} className="relative z-10 animate-spin" />}
                <span className="relative z-10">{loading ? "Signing in…" : googleLoading ? "Signing in with Google…" : "Sign in"}</span>
              </button>
              <p className="text-center text-xs text-muted-foreground">
                New to Truvi?{" "}
                <Link to="/signup" state={location.state} className="auth-accent-link font-medium text-sky-300 underline-offset-4 hover:underline">
                  Create an account
                </Link>
              </p>
            </form>
            </>
            )}
        </AuthCard>
        </div>
      </AuthShowcaseLayout>
    </main>
  );
}
