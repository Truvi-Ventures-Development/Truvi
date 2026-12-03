import { useEffect, useRef, useState } from "react";

type GoogleCredentialResponse = { credential?: string };
type GoogleButtonOptions = {
  theme: "outline";
  size: "large";
  type: "standard";
  text: "continue_with" | "signup_with";
  shape: "pill";
  logo_alignment: "left";
  width: string;
};

type GoogleIdentityWindow = {
  google?: {
    accounts: {
      id: {
        initialize: (options: {
          client_id: string;
          nonce: string;
          callback: (response: GoogleCredentialResponse) => void;
        }) => void;
        renderButton: (parent: HTMLElement, options: GoogleButtonOptions) => void;
      };
    };
  };
};

const GOOGLE_SCRIPT_ID = "truvi-google-identity-services";
const GOOGLE_SCRIPT_TIMEOUT_MS = 15_000;

type GoogleIdentityApi = NonNullable<NonNullable<GoogleIdentityWindow["google"]>["accounts"]["id"]>;
let googleIdentityLoad: Promise<GoogleIdentityApi> | null = null;

function getGoogleIdentityApi(): GoogleIdentityApi | null {
  return (window as unknown as GoogleIdentityWindow).google?.accounts?.id ?? null;
}

function loadGoogleIdentityServices(): Promise<GoogleIdentityApi> {
  const alreadyLoaded = getGoogleIdentityApi();
  if (alreadyLoaded) return Promise.resolve(alreadyLoaded);
  if (googleIdentityLoad) return googleIdentityLoad;

  let script = document.getElementById(GOOGLE_SCRIPT_ID) as HTMLScriptElement | null;
  if (script?.dataset.loadState === "error" || script?.dataset.loadState === "loaded") {
    script.remove();
    script = null;
  }

  const shouldAppend = !script;
  if (!script) {
    script = document.createElement("script");
    script.id = GOOGLE_SCRIPT_ID;
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
  }

  const activeScript = script;
  activeScript.dataset.loadState = "loading";
  const loadPromise = new Promise<GoogleIdentityApi>((resolve, reject) => {
    let settled = false;
    const timeout = window.setTimeout(() => {
      finish(new Error("Google sign-in could not load. Check your connection and retry."));
    }, GOOGLE_SCRIPT_TIMEOUT_MS);

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      activeScript.removeEventListener("load", onLoad);
      activeScript.removeEventListener("error", onError);
      const api = getGoogleIdentityApi();
      if (error || !api) {
        activeScript.dataset.loadState = "error";
        activeScript.remove();
        reject(error ?? new Error("Google sign-in loaded without its identity API. Retry."));
        return;
      }
      activeScript.dataset.loadState = "loaded";
      resolve(api);
    };

    const onLoad = () => finish();
    const onError = () => finish(new Error("Google sign-in could not load. Check your connection and retry."));
    activeScript.addEventListener("load", onLoad, { once: true });
    activeScript.addEventListener("error", onError, { once: true });

    // The script might have completed between the initial global check and
    // these listeners being attached (for example after a SPA page change).
    if (getGoogleIdentityApi()) finish();
    else if (shouldAppend) document.head.appendChild(activeScript);
  });

  googleIdentityLoad = loadPromise.catch((error: unknown) => {
    googleIdentityLoad = null;
    throw error;
  });
  return googleIdentityLoad;
}

function createNonce() {
  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function GoogleSignInButton({
  disabled = false,
  text = "continue_with",
  onCredential,
}: {
  disabled?: boolean;
  text?: "continue_with" | "signup_with";
  onCredential: (credential: string, nonce: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onCredential);
  const [error, setError] = useState<string | null>(null);
  const [retryable, setRetryable] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? "";

  callbackRef.current = onCredential;

  useEffect(() => {
    if (!clientId) {
      setError("Google sign-in needs VITE_GOOGLE_CLIENT_ID and GOOGLE_CLIENT_ID configured.");
      setRetryable(false);
      return;
    }

    const container = containerRef.current;
    if (!container) return;
    let disposed = false;
    let resizeObserver: ResizeObserver | undefined;
    let resizeFallback: (() => void) | undefined;
    let resizeFrame = 0;
    const nonce = createNonce();
    setError(null);
    setRetryable(false);

    void loadGoogleIdentityServices().then((googleId) => {
      if (disposed) return;

      googleId.initialize({
        client_id: clientId,
        nonce,
        callback: (response) => {
          if (!response.credential) {
            setError("Google did not return a sign-in credential. Please try again.");
            setRetryable(true);
            return;
          }
          callbackRef.current(response.credential, nonce);
        },
      });

      const renderButton = () => {
        if (disposed || !container.isConnected) return;
        const availableWidth = Math.floor(container.getBoundingClientRect().width);
        if (availableWidth < 1) return;
        container.replaceChildren();
        googleId.renderButton(container, {
          theme: "outline",
          size: "large",
          type: "standard",
          text,
          shape: "pill",
          logo_alignment: "left",
          width: String(Math.min(400, Math.max(120, availableWidth))),
        });
        setError(null);
        setRetryable(false);
      };

      renderButton();
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => {
          window.cancelAnimationFrame(resizeFrame);
          resizeFrame = window.requestAnimationFrame(renderButton);
        });
        resizeObserver.observe(container);
      } else {
        resizeFallback = renderButton;
        window.addEventListener("resize", resizeFallback);
      }
    }).catch((loadError: unknown) => {
      if (disposed) return;
      setError(loadError instanceof Error ? loadError.message : "Google sign-in could not load. Retry.");
      setRetryable(true);
    });

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      window.cancelAnimationFrame(resizeFrame);
      if (resizeFallback) window.removeEventListener("resize", resizeFallback);
      container.replaceChildren();
    };
  }, [clientId, text, loadAttempt]);

  return (
    <div>
      <div
        ref={containerRef}
        aria-label="Continue with Google"
        aria-disabled={disabled}
        className={`google-sign-in-control ${disabled ? "pointer-events-none opacity-60" : ""}`}
      />
      {error && (
        <div role="status" className="auth-google-error mt-2 text-center text-xs leading-relaxed text-muted-foreground">
          <p>{error}</p>
          {retryable && (
            <button type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)} className="auth-google-retry mt-1 font-semibold text-sky-300 underline-offset-4 hover:underline">
              Try Google again
            </button>
          )}
        </div>
      )}
    </div>
  );
}
