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
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? "";

  callbackRef.current = onCredential;

  useEffect(() => {
    if (!clientId) {
      setError("Google sign-in needs VITE_GOOGLE_CLIENT_ID and GOOGLE_CLIENT_ID configured.");
      return;
    }

    let disposed = false;
    const nonce = createNonce();
    const render = () => {
      if (disposed || !containerRef.current) return;
      const google = (window as unknown as GoogleIdentityWindow).google;
      if (!google?.accounts?.id) {
        setError("Google sign-in could not load. Check your connection and reload.");
        return;
      }

      setError(null);
      google.accounts.id.initialize({
        client_id: clientId,
        nonce,
        callback: (response) => {
          if (!response.credential) {
            setError("Google did not return a sign-in credential. Please try again.");
            return;
          }
          callbackRef.current(response.credential, nonce);
        },
      });
      containerRef.current.replaceChildren();
      google.accounts.id.renderButton(containerRef.current, {
        theme: "outline",
        size: "large",
        type: "standard",
        text,
        shape: "pill",
        logo_alignment: "left",
        width: String(Math.min(400, Math.max(220, Math.floor(containerRef.current.getBoundingClientRect().width)))),
      });
    };

    let script = document.getElementById(GOOGLE_SCRIPT_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = GOOGLE_SCRIPT_ID;
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    if ((window as unknown as GoogleIdentityWindow).google?.accounts?.id) {
      render();
    } else if (script.dataset.loaded === "true") {
      render();
    } else {
      const onLoad = () => {
        script!.dataset.loaded = "true";
        render();
      };
      const onError = () => setError("Google sign-in could not load. Check your connection and reload.");
      script.addEventListener("load", onLoad, { once: true });
      script.addEventListener("error", onError, { once: true });
      return () => {
        disposed = true;
        script?.removeEventListener("load", onLoad);
        script?.removeEventListener("error", onError);
      };
    }

    return () => {
      disposed = true;
    };
  }, [clientId, text]);

  return (
    <div>
      <div
        ref={containerRef}
        aria-label="Continue with Google"
        aria-disabled={disabled}
        className={`google-sign-in-control ${disabled ? "pointer-events-none opacity-60" : ""}`}
      />
      {error && <p role="status" className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">{error}</p>}
    </div>
  );
}
