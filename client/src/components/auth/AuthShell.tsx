import { motion } from "framer-motion";
import { Check, ShieldCheck } from "lucide-react";

/**
 * Premium animated backdrop shared by every auth screen. Additive — it layers
 * slowly drifting aurora glows and a focus vignette over whatever is behind it.
 */
export function AuthAurora() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[#05070c]" />
      <motion.div
        className="absolute -top-[18%] left-1/2 h-[55vh] w-[75vw] -translate-x-1/2 rounded-full blur-[120px]"
        style={{ background: "radial-gradient(circle, rgba(59,130,246,0.38), transparent 70%)" }}
        animate={{ y: [0, 26, 0], opacity: [0.55, 0.85, 0.55] }}
        transition={{ duration: 13, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute top-[28%] -left-[8%] h-[42vh] w-[42vw] rounded-full blur-[130px]"
        style={{ background: "radial-gradient(circle, rgba(56,189,248,0.28), transparent 70%)" }}
        animate={{ x: [0, 38, 0], y: [0, -22, 0] }}
        transition={{ duration: 17, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute -bottom-[16%] -right-[6%] h-[46vh] w-[46vw] rounded-full blur-[140px]"
        style={{ background: "radial-gradient(circle, rgba(139,92,246,0.24), transparent 70%)" }}
        animate={{ x: [0, -34, 0], y: [0, 20, 0] }}
        transition={{ duration: 19, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Faint grid, masked toward the centre */}
      <div
        className="absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.7) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.7) 1px, transparent 1px)",
          backgroundSize: "46px 46px",
          maskImage: "radial-gradient(ellipse at center, black 25%, transparent 72%)",
          WebkitMaskImage: "radial-gradient(ellipse at center, black 25%, transparent 72%)",
        }}
      />
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at center, transparent 42%, rgba(0,0,0,0.6) 100%)" }} />
    </div>
  );
}

/** Shared real-estate photo split layout for login and account creation. */
export function AuthShowcaseLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-[1240px] overflow-hidden rounded-[28px] border border-white/10 bg-[#0a0d14]/85 shadow-2xl shadow-black/30 backdrop-blur-2xl lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)]">
      <aside className="relative isolate flex min-h-[190px] overflow-hidden bg-[#080b12] sm:min-h-[220px] lg:min-h-[min(700px,calc(100dvh-7rem))]">
        <img
          src="/images/truvi-luxury-dark-bg.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 size-full object-cover object-center"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-br from-[#07101f]/45 via-[#07101f]/25 to-[#05070c]/90" />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-[#05070c]/95 via-[#05070c]/45 to-transparent" />
        <div className="relative z-10 flex w-full flex-col justify-between gap-5 p-5 sm:p-7 lg:p-8">
          <div className="flex items-center gap-2.5">
            <img src="/brand/icon-white.png" alt="" aria-hidden="true" className="size-9 object-contain" />
            <span className="text-xs font-bold tracking-[0.14em] text-white">TRUVI VENTURES</span>
          </div>
          <div className="max-w-lg">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-sky-300">Property intelligence, made clear</p>
            <h2 className="mt-2 font-display text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl lg:text-[2.35rem]">
              Make your next property move with confidence.
            </h2>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-white/70 sm:text-sm">
              Explore project details, understand the signals, and keep every step of your property journey in one place.
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-white/85">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#07101f]/45 px-2.5 py-1.5 backdrop-blur-sm"><ShieldCheck size={13} className="text-sky-300" /> Verified project details</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#07101f]/45 px-2.5 py-1.5 backdrop-blur-sm"><Check size={13} className="text-sky-300" /> Clear buyer journey</span>
            </div>
          </div>
        </div>
      </aside>
      <div className="auth-card-surface flex min-w-0 items-center justify-center border-t border-white/10 p-4 sm:p-6 lg:border-l lg:border-t-0 lg:p-7">
        {children}
      </div>
    </div>
  );
}

/**
 * The premium glassy auth card — soft outer glow, gradient hairline border,
 * blurred surface and a top light sheen. Shared by signup, login and verify.
 */
export function AuthCard({
  children,
  className,
  topLeft,
  frame = true,
}: {
  children: React.ReactNode;
  className?: string;
  /** Render the content directly inside AuthShowcaseLayout's shared card. */
  frame?: boolean;
  /** Optional element pinned to the card's top-left corner (e.g. a voice-guide
   *  play button). */
  topLeft?: React.ReactNode;
}) {
  if (!frame) {
    return (
      <div className={`relative w-full ${className ?? ""}`}>
        {topLeft && <div className="absolute left-0 top-0 z-20">{topLeft}</div>}
        {children}
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Soft glow behind the card */}
      <div
        aria-hidden
        className="absolute -inset-1 rounded-[32px] bg-gradient-to-b from-[var(--trust)]/25 via-[var(--trust)]/5 to-transparent blur-2xl"
      />
      {/* Gradient hairline border */}
      <div
        className="relative rounded-[28px] p-px"
        style={{ background: "linear-gradient(160deg, rgba(255,255,255,0.30), rgba(59,130,246,0.38) 45%, rgba(255,255,255,0.04) 85%)" }}
      >
        <div className="auth-card-surface relative rounded-[27px] bg-[#0a0d14]/85 backdrop-blur-2xl">
          {/* Top sheen */}
          <div aria-hidden className="absolute inset-x-8 top-0 z-10 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent" />
          {/* Pinned top-left slot */}
          {topLeft && <div className="absolute left-4 top-4 z-20 sm:left-5 sm:top-5">{topLeft}</div>}
          {/* Card body — grows to fit the whole form (the page scrolls if it's
              taller than the screen), so no field is ever cut off inside the card. */}
          <div className={`rounded-[27px] px-6 pt-7 pb-7 sm:px-8 sm:pt-8 sm:pb-8 ${className ?? ""}`}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
