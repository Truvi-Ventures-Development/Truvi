import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams, Link, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "@/hooks/useAuth";
import { dashboardPath } from "@/lib/rolePaths";
import { Input, PasswordInput } from "@/components/ui/primitives";
import { OtpStep } from "@/components/auth/OtpStep";
import { AuthCard, AuthShowcaseLayout } from "@/components/auth/AuthShell";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { VoiceGuideButton } from "@/components/VoiceGuideButton";
import { User, Handshake, Building2, Loader2, ArrowRight, ChevronDown, Search, Mail, Phone, Lock, Gift } from "lucide-react";
import { COUNTRY_CODES } from "@/lib/countryCodes";
import { POLICY_VERSIONS } from "@/lib/compliance";

/** Searchable country dial-code picker (native <select> can't be searched).
 *  Defined at module scope so the search input keeps focus across renders. */
function CountrySelect({ value, onChange, inputCls }: { value: string; onChange: (dial: string) => void; inputCls: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const selected = COUNTRY_CODES.find((c) => c.dial === value) ?? COUNTRY_CODES[0];
  const q = query.trim().toLowerCase();
  const filtered = q
    ? COUNTRY_CODES.filter((c) => c.name.toLowerCase().includes(q) || c.dial.replace("+", "").includes(q.replace("+", "")) || c.iso.toLowerCase().includes(q))
    : COUNTRY_CODES;

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`auth-country-button ${inputCls} flex w-full items-center justify-between gap-1`}
        aria-label="Select country code"
      >
        <span className="truncate">{selected.flag} {selected.dial}</span>
        <ChevronDown size={14} className={`shrink-0 opacity-60 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute left-0 z-[60] mt-1 w-[min(20rem,calc(100vw-5rem))] -translate-x-16 overflow-hidden rounded-xl border border-white/15 bg-[#0d1219] shadow-2xl shadow-black/60">
          <div className="border-b border-white/10 p-2">
            <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1.5">
              <Search size={14} className="shrink-0 text-white/40" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search country or code…"
                className="w-full bg-transparent text-sm text-white placeholder:text-white/35 outline-none"
              />
            </div>
          </div>
          <div className="max-h-56 overflow-y-auto py-1">
            {filtered.length === 0 && <p className="px-3 py-3 text-xs text-white/50">No country matches.</p>}
            {filtered.map((c) => (
              <button
                type="button"
                key={`${c.iso}${c.dial}`}
                onClick={() => { onChange(c.dial); setOpen(false); setQuery(""); }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-white/10 ${c.dial === value ? "bg-white/[0.06]" : ""}`}
              >
                <span className="w-6 shrink-0">{c.flag}</span>
                <span className="flex-1 truncate text-white/90">{c.name}</span>
                <span className="shrink-0 text-white/50">{c.dial}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Transparent input styling used inside an icon Field (no border/bg of its
 *  own — the Field container provides the frame and focus ring). */
const FIELD_INPUT =
  "h-7 w-full rounded-none border-0 bg-transparent p-0 text-sm text-white placeholder:text-white/30 outline-none backdrop-blur-none focus:border-0 focus:ring-0";

/** A compact field row: an icon chip on the left, label + control stacked. */
function Field({
  icon,
  label,
  error,
  hint,
  className,
  children,
}: {
  icon: React.ReactNode;
  label: React.ReactNode;
  error?: string;
  hint?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <div className="flex items-center gap-2.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-1.5 transition-all focus-within:border-[var(--trust)]/50 focus-within:bg-white/[0.06] focus-within:ring-2 focus-within:ring-[var(--trust)]/15">
        <span className="auth-field-icon grid size-7 shrink-0 place-items-center rounded-lg bg-[var(--trust)]/12 text-sky-300">{icon}</span>
        <div className="min-w-0 flex-1">
          <label className="block text-[10.5px] font-medium leading-tight text-muted-foreground">{label}</label>
          {children}
        </div>
      </div>
      {error ? (
        <p className="mt-0.5 text-[11px] text-red-400">{error}</p>
      ) : hint ? (
        <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

const signupSchema = z
  .object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    email: z
      .string()
      .email("Enter a valid email")
      .regex(/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i, "Enter a valid email"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(/[a-z]/, "Add at least one lowercase letter")
      .regex(/[A-Z]/, "Add at least one uppercase letter")
      .regex(/[0-9]/, "Add at least one number")
      .regex(/[^A-Za-z0-9]/, "Add at least one special character"),
    // The country dial code (e.g. "+91") plus the national number. Indian
    // numbers keep the exact 10-digit rule; other countries accept 6–14 digits.
    countryCode: z.string(),
    phone: z.string(),
    role: z.enum(["DEVELOPER", "CP", "BUYER"]),
    acceptTerms: z.boolean().refine((value) => value === true, "Please accept the Terms of Service"),
    acknowledgePrivacyNotice: z.boolean().refine((value) => value === true, "Please acknowledge the Privacy Policy"),
    marketingOptIn: z.boolean(),
    companyName: z.string().optional(),
    referralCode: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === "DEVELOPER" && (!data.companyName || data.companyName.trim().length < 2)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["companyName"], message: "Company name is required for developers" });
    }
    const national = (data.phone || "").replace(/\D/g, "");
    if (data.countryCode === "+91") {
      if (!/^[6-9]\d{9}$/.test(national)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["phone"], message: "Enter a valid 10-digit Indian mobile number" });
      }
    } else if (national.length < 6 || national.length > 14) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["phone"], message: "Enter a valid mobile number for the selected country" });
    }
  });

type SignupForm = z.infer<typeof signupSchema>;
type Role = SignupForm["role"];

const ROLE_OPTIONS: { id: Role; label: string; icon: React.ReactNode }[] = [
  { id: "BUYER", label: "Buyer", icon: <User size={16} /> },
  { id: "CP", label: "Channel Partner", icon: <Handshake size={16} /> },
  { id: "DEVELOPER", label: "Developer / Seller", icon: <Building2 size={16} /> },
];

export default function SignupPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { signup, googleLogin, googleSignup: createGoogleAccount, user, isAuthenticated } = useAuth();
  const authReturn = location.state as {
    returnTo?: string;
    siteVisitDraft?: unknown;
    googleSignup?: { credential: string; nonce: string; email: string; name?: string };
  } | null;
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
  const [serverError, setServerError] = useState<string | null>(null);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleSignupIdentity, setGoogleSignupIdentity] = useState<{
    credential: string;
    nonce: string;
    email: string;
    name?: string;
  } | null>(() => {
    const incoming = authReturn?.googleSignup;
    return incoming?.credential && incoming.nonce && incoming.email ? incoming : null;
  });
  // Two-step flow kept on this page: "form" collects details, "otp" verifies
  // the emailed + texted codes inline (no bounce to a separate screen).
  const [step, setStep] = useState<"form" | "otp">("form");
  const [pending, setPending] = useState<{ email: string; phone: string } | null>(null);
  const [initialDelivery, setInitialDelivery] = useState<{ emailSent?: boolean; smsSent?: boolean } | undefined>(undefined);

  // Already signed in? Straight to this role's own workspace.
  useEffect(() => {
    if (isAuthenticated && user) navigateAfterAuth(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Role pre-selected by the welcome gate (?role=BUYER|CP|DEVELOPER)
  const paramRole = searchParams.get("role");
  // Ambassadors have their own dedicated signup at /ambassador/signup; the
  // generic form only offers Buyer / CP / Developer.
  const initialRole: Role =
    paramRole === "DEVELOPER" || paramRole === "CP" || paramRole === "BUYER"
      ? paramRole
      : "BUYER";

  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<SignupForm>({
    resolver: zodResolver(signupSchema),
    defaultValues: { role: initialRole, countryCode: "+91", referralCode: searchParams.get("ref") ?? "", acceptTerms: false, acknowledgePrivacyNotice: false, marketingOptIn: false },
  });

  useEffect(() => {
    if (!googleSignupIdentity) return;
    setValue("email", googleSignupIdentity.email, { shouldDirty: true, shouldValidate: true });
    if (googleSignupIdentity.name?.trim()) {
      setValue("name", googleSignupIdentity.name.trim(), { shouldDirty: true, shouldValidate: true });
    }

    // The ID token is needed only for the signup request. Remove it from the
    // browser's history state after copying it into in-memory component state.
    if (authReturn?.googleSignup) {
      const safeState = { ...authReturn };
      delete safeState.googleSignup;
      navigate(`${location.pathname}${location.search}`, { replace: true, state: safeState });
    }
  }, [googleSignupIdentity, setValue, authReturn, navigate, location.pathname, location.search]);

  const role = watch("role");
  const countryCode = watch("countryCode");

  // Play the voice guide that matches the role the user is signing up as.
  const guideAudio =
    role === "DEVELOPER"
      ? "/media/developer-guide.mp3"
      : role === "CP"
        ? "/media/cp-guide.mp3"
        : "/media/buyer-guide.mp3";

  async function onSubmit(data: SignupForm) {
    setServerError(null);
    // Build the number to send: Indian numbers stay a bare 10-digit (unchanged);
    // other countries send full E.164 with the country code so the OTP SMS
    // reaches the right country.
    const national = (data.phone || "").replace(/\D/g, "");
    const phoneToSend = data.countryCode === "+91" ? national : `${data.countryCode}${national}`;
    try {
      const signupPayload = {
        ...data,
        phone: phoneToSend,
        termsVersion: POLICY_VERSIONS.TERMS_OF_SERVICE,
        privacyNoticeVersion: POLICY_VERSIONS.PRIVACY_NOTICE,
      };
      const delivery = googleSignupIdentity
        ? await createGoogleAccount({
            ...signupPayload,
            credential: googleSignupIdentity.credential,
            nonce: googleSignupIdentity.nonce,
          })
        : await signup(signupPayload);
      setInitialDelivery({
        emailSent: typeof delivery?.emailSent === "boolean" ? delivery.emailSent : undefined,
        smsSent: typeof delivery?.smsSent === "boolean" ? delivery.smsSent : undefined,
      });
      // Account created — verify the email + phone OTPs inline on this page.
      setPending({ email: googleSignupIdentity?.email ?? data.email, phone: phoneToSend });
      setGoogleSignupIdentity(null);
      setStep("otp");
    } catch (err: any) {
      setServerError(err?.response?.data?.error || "Something went wrong");
    }
  }

  async function onGoogleCredential(credential: string, nonce: string) {
    setGoogleError(null);
    setGoogleLoading(true);
    try {
      navigateAfterAuth(await googleLogin(credential, nonce));
    } catch (err: any) {
      const data = err?.response?.data;
      if (data?.needsVerification) {
        setInitialDelivery({
          emailSent: typeof data.emailSent === "boolean" ? data.emailSent : undefined,
          smsSent: typeof data.smsSent === "boolean" ? data.smsSent : undefined,
        });
        setPending({ email: data.email, phone: data.phone });
        setStep("otp");
        return;
      }
      if (data?.code === "GOOGLE_ACCOUNT_NOT_FOUND" && typeof data.email === "string") {
        const email = data.email.toLowerCase().trim();
        setGoogleSignupIdentity({
          credential,
          nonce,
          email,
          ...(typeof data.name === "string" ? { name: data.name } : {}),
        });
        setValue("email", email, { shouldDirty: true, shouldValidate: true });
        if (typeof data.name === "string" && data.name.trim()) {
          setValue("name", data.name.trim(), { shouldDirty: true, shouldValidate: true });
        }
        setServerError(null);
        return;
      }
      setGoogleError(data?.error || "Google sign-in failed. Please try again or create an account below.");
    } finally {
      setGoogleLoading(false);
    }
  }


  return (
    <main className="relative min-h-[calc(100dvh-5rem)] px-4 pb-[calc(4rem+env(safe-area-inset-bottom))] pt-2 sm:px-6 sm:pb-5 lg:px-8 lg:pb-3">
      <AuthShowcaseLayout>
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className={`relative w-full ${step === "otp" && pending ? "max-w-md" : "max-w-xl"}`}
        >
        {/* Compact card: two fields per row on larger screens so the whole
            form fits on one screen without scrolling. */}
        <AuthCard frame={false} topLeft={<VoiceGuideButton key={guideAudio} audioSrc={guideAudio} />} className="!px-1 !py-1 sm:!px-2">
            {step === "otp" && pending ? (
              <OtpStep
                email={pending.email}
                phone={pending.phone}
                initialDelivery={initialDelivery}
                onVerified={navigateAfterAuth}
                onBack={() => setStep("form")}
              />
            ) : (
            <>
            {/* Side padding keeps the title and subtitle clear of the voice-guide
                button pinned in the card's top-left corner (it overlapped on phones). */}
            <div className="px-11 sm:px-12">
            <h1 className="text-center font-display text-xl font-semibold leading-tight tracking-tight">
              <span className="auth-title-text bg-gradient-to-b from-white to-white/60 bg-clip-text text-transparent">Create your account</span>
            </h1>
            <p className="mx-auto mt-0.5 max-w-[22rem] text-center text-[11px] text-muted-foreground">
              We&apos;ll send 6-digit codes to your email and phone to verify your account.
            </p>
            </div>

            <div className="auth-google-section mt-3 space-y-2 sm:col-span-2">
              <p className="text-center text-xs text-muted-foreground">New to Truvi? Choose Google or complete the form below.</p>
              <GoogleSignInButton text="signup_with" disabled={isSubmitting || googleLoading} onCredential={onGoogleCredential} />
              {googleError && <p role="status" className="text-center text-xs leading-relaxed text-red-300">{googleError}</p>}
              {googleSignupIdentity && (
                <p role="status" className="rounded-lg border border-emerald-400/20 bg-emerald-950/30 px-3 py-2 text-center text-xs leading-relaxed text-emerald-200">
                  Google verified {googleSignupIdentity.email}. Add your phone and password below; we&apos;ll send verification codes to your email and phone.
                </p>
              )}
              <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                <span>or create an account with email</span>
                <span className="h-px flex-1 bg-border" />
              </div>
            </div>

            {/* Premium role selector — sliding highlight, icon over label */}
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
              {ROLE_OPTIONS.map((opt) => {
                const active = role === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setValue("role", opt.id)}
                    className="relative flex flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-center text-[11px] font-medium leading-tight"
                  >
                    {active && (
                      <motion.span
                        layoutId="roleActive"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-gradient-to-b from-[var(--trust)] to-[#2563eb] shadow-[0_10px_26px_-8px_rgba(59,130,246,0.7)]"
                      />
                    )}
                    <span className={`relative z-10 transition-colors ${active ? "text-white" : "text-muted-foreground"}`}>{opt.icon}</span>
                    <span className={`relative z-10 transition-colors ${active ? "text-white" : "text-muted-foreground"}`}>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <form noValidate onSubmit={handleSubmit(onSubmit)} className="mt-3 grid gap-2 sm:grid-cols-2">
                <Field icon={<User size={16} />} label="Full name" error={errors.name?.message}>
                  <Input {...register("name")} required aria-invalid={Boolean(errors.name)} placeholder="e.g. Priya Sharma" className={FIELD_INPUT} />
                </Field>
                <Field icon={<Mail size={16} />} label="Email" error={errors.email?.message}>
                  <Input type="email" {...register("email")} required readOnly={Boolean(googleSignupIdentity)} aria-invalid={Boolean(errors.email)} placeholder="you@example.com" className={FIELD_INPUT} />
                </Field>
                <Field
                  icon={<Phone size={16} />}
                  label="Phone"
                  error={errors.phone?.message}
                  hint={countryCode !== "+91" ? `We'll text your OTP to ${countryCode}. Standard international SMS may apply.` : undefined}
                >
                  <div className="flex items-center gap-2">
                    <input type="hidden" {...register("countryCode")} />
                    <CountrySelect
                      value={countryCode}
                      onChange={(d) => setValue("countryCode", d, { shouldValidate: true })}
                      inputCls="flex items-center gap-1 rounded-md bg-white/[0.07] px-2 py-0.5 text-sm font-medium text-white"
                    />
                    <Input
                      {...register("phone")}
                      required
                      aria-invalid={Boolean(errors.phone)}
                      inputMode="tel"
                      placeholder={countryCode === "+91" ? "98765 43210" : "Mobile number"}
                      className={`${FIELD_INPUT} min-w-0 flex-1`}
                    />
                  </div>
                </Field>
                <Field
                  icon={<Lock size={16} />}
                  label="Password"
                  error={errors.password?.message}
                  hint={!errors.password ? "8+ chars · upper & lower case · number · symbol" : undefined}
                >
                  <PasswordInput {...register("password")} required aria-invalid={Boolean(errors.password)} placeholder="Create a strong password" className={`${FIELD_INPUT} pr-9`} />
                </Field>
                {role === "DEVELOPER" && (
                  <Field icon={<Building2 size={16} />} label="Company name" error={errors.companyName?.message}>
                    <Input {...register("companyName")} required aria-invalid={Boolean(errors.companyName)} placeholder="Skyline Developers Pvt Ltd" className={FIELD_INPUT} />
                  </Field>
                )}
                <Field
                  className={role === "DEVELOPER" ? undefined : "sm:col-span-2"}
                  icon={<Gift size={16} />}
                  label={<>Referral code <span className="text-muted-foreground/70">(optional)</span></>}
                  hint="From a Channel Partner, Ambassador or Developer"
                >
                  <Input {...register("referralCode")} placeholder="e.g. RAK4X9Q2" className={`${FIELD_INPUT} uppercase placeholder:normal-case`} />
                </Field>
                <div className="sm:col-span-2 space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <label className="auth-consent-copy flex items-start gap-2.5 text-xs leading-relaxed text-white/80">
                    <input type="checkbox" {...register("acceptTerms")} className="mt-0.5 size-4 shrink-0 accent-sky-400" />
                    <span>I agree to the <Link to="/terms" target="_blank" className="auth-accent-link text-sky-300 underline underline-offset-2">Terms of Service</Link>. <span className="text-red-300">*</span></span>
                  </label>
                  {errors.acceptTerms && <p className="pl-6 text-[11px] text-red-300">{errors.acceptTerms.message}</p>}
                  <label className="auth-consent-copy flex items-start gap-2.5 text-xs leading-relaxed text-white/80">
                    <input type="checkbox" {...register("acknowledgePrivacyNotice")} className="mt-0.5 size-4 shrink-0 accent-sky-400" />
                    <span>I have read the <Link to="/privacy-policy" target="_blank" className="auth-accent-link text-sky-300 underline underline-offset-2">Privacy Policy</Link> and acknowledge how my information is handled. <span className="text-red-300">*</span></span>
                  </label>
                  {errors.acknowledgePrivacyNotice && <p className="pl-6 text-[11px] text-red-300">{errors.acknowledgePrivacyNotice.message}</p>}
                  <label className="auth-consent-copy flex items-start gap-2.5 text-xs leading-relaxed text-white/60">
                    <input type="checkbox" {...register("marketingOptIn")} className="mt-0.5 size-4 shrink-0 accent-sky-400" />
                    <span>I'd like to receive optional promotional updates from Truvi. I can withdraw this permission later in Privacy Centre.</span>
                  </label>
                </div>
                {serverError && (
                  <p className="sm:col-span-2 rounded-lg border border-red-500/25 bg-red-950/40 px-3 py-2 text-sm text-red-300">{serverError}</p>
                )}
                <button
                  type="submit"
                  disabled={isSubmitting || googleLoading}
                  className="group relative mt-1 flex w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-[var(--trust)] via-[#3b82f6] to-[#2563eb] py-2.5 text-sm sm:col-span-2 font-semibold text-white shadow-[0_12px_32px_-8px_rgba(59,130,246,0.7)] transition-all hover:shadow-[0_16px_40px_-6px_rgba(59,130,246,0.9)] active:scale-[0.99] disabled:opacity-60"
                >
                  <span aria-hidden className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full" />
                  {isSubmitting && <Loader2 size={15} className="relative z-10 animate-spin" />}
                  <span className="relative z-10">{isSubmitting ? "Creating account…" : "Create account"}</span>
                  {!isSubmitting && <ArrowRight size={15} className="relative z-10 transition-transform group-hover:translate-x-0.5" />}
                </button>
                <p className="text-center text-[13px] text-muted-foreground sm:col-span-2">
                  Already have an account?{" "}
                  <Link to="/login" state={location.state} className="auth-accent-link font-medium text-sky-300 underline-offset-4 hover:underline">
                    Sign in
                  </Link>
                </p>
              </form>
            </>
            )}
        </AuthCard>
        </motion.div>
      </AuthShowcaseLayout>
    </main>
  );
}
