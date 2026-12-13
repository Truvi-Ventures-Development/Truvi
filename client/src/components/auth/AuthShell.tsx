import { motion } from "framer-motion";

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
export function AuthShowcaseLayout({ children, showMessage = false }: { children: React.ReactNode; showMessage?: boolean }) {
  return (
    <div className="relative isolate mx-auto grid w-full max-w-[980px] overflow-hidden rounded-[24px] border border-white/10 bg-[#080b12] shadow-2xl shadow-black/30 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)]">
      <img
        src="/images/truvi-luxury-dark-bg.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 size-full object-cover object-center"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 bg-[#05070c]/20" />
      <aside className="relative z-10 isolate flex min-h-[150px] overflow-hidden bg-transparent sm:min-h-[180px] lg:min-h-[min(560px,calc(100dvh-8rem))]">
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-br from-[#07101f]/35 via-[#07101f]/30 to-[#05070c]/75" />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-[#05070c]/75 via-[#05070c]/25 to-transparent" />
        <div className={`relative z-10 flex w-full flex-col p-4 sm:p-5 lg:p-6 ${showMessage ? "justify-between gap-8" : "justify-start"}`}>
          <div className="flex items-center gap-2.5">
            <img src="/brand/icon-white.png" alt="" aria-hidden="true" className="size-9 object-contain" />
            <span className="text-xs font-bold tracking-[0.14em] text-white">TRUVI VENTURES</span>
          </div>
          {showMessage && (
            <div className="max-w-[17rem] pb-2 sm:pb-3">
              <p className="text-[10px] font-semibold tracking-[0.18em] text-sky-300">PROPERTY INTELLIGENCE</p>
              <p className="mt-2 font-display text-xl font-semibold leading-tight text-white sm:text-2xl">Move with confidence.</p>
            </div>
          )}
        </div>
      </aside>
      <div className="relative z-10 isolate flex min-w-0 items-center justify-center overflow-hidden border-t border-white/10 bg-transparent lg:border-l lg:border-t-0">
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-br from-[#07101f]/35 via-[#080b12]/42 to-[#05070c]/58" />
        <div className="auth-card-surface auth-showcase-panel relative z-10 flex min-h-full w-full min-w-0 items-center justify-center bg-[#0a0d14]/10 p-3 sm:p-4 lg:p-4">
          {children}
        </div>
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
