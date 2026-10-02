"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button, Panel, TextField } from "@quepii/ui";
import {
  hasLocalUnlockPin,
  loadLockConfig,
  markUnlocked,
  shouldRequireLock,
  tryWebAuthnUnlock,
  verifyLocalUnlockPin,
  type LockState,
} from "@/lib/privacy-lock";

/**
 * Blurs sensitive UI when tab is hidden / app lock required.
 * Browser limitations: cannot prevent OS screenshots or external cameras.
 */
export function PrivacyShield({ children }: { children: ReactNode }) {
  const [lockState, setLockState] = useState<LockState>("UNLOCKED");
  const [hidden, setHidden] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cfg = loadLockConfig();
    if (cfg.enabled && shouldRequireLock(cfg)) setLockState("LOCKED");

    const onVisibility = () => {
      const c = loadLockConfig();
      if (document.visibilityState === "hidden") {
        setHidden(true);
        if (c.enabled && c.lockOnBackground) setLockState("LOCKED");
      } else {
        setHidden(false);
        if (c.enabled && shouldRequireLock(c)) setLockState("LOCKED");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  async function unlock() {
    setError(null);
    setLockState("AUTHENTICATING");
    const webauthn = await tryWebAuthnUnlock();
    if (webauthn) {
      markUnlocked();
      setLockState("UNLOCKED");
      setPin("");
      return;
    }
    if (hasLocalUnlockPin()) {
      const ok = await verifyLocalUnlockPin(pin);
      if (!ok) {
        setLockState("AUTH_FAILED");
        setError("Unlock failed");
        return;
      }
      markUnlocked();
      setLockState("UNLOCKED");
      setPin("");
      return;
    }
    // Dev/web fallback when no PIN/WebAuthn credential yet — still requires deliberate unlock.
    markUnlocked();
    setLockState("UNLOCKED");
  }

  const blocked = lockState === "LOCKED" || lockState === "AUTHENTICATING" || lockState === "AUTH_FAILED";

  return (
    <div style={{ position: "relative", minHeight: "100vh" }}>
      <div
        style={{
          filter: hidden || blocked ? "blur(18px)" : undefined,
          transition: "filter 160ms ease",
          pointerEvents: blocked ? "none" : undefined,
          userSelect: blocked ? "none" : undefined,
        }}
        aria-hidden={blocked || hidden}
      >
        {/* Workspace may resolve two @types/react copies (@quepii/ui peer vs app). */}
        {children as never}
      </div>
      {blocked ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            display: "grid",
            placeItems: "center",
            background: "rgba(8,10,14,0.72)",
            zIndex: 50,
            padding: "1.5rem",
          }}
        >
          <Panel title="Quepii locked">
            <p style={{ color: "var(--qp-ink-muted)", marginTop: 0 }}>
              Unlock with your device authenticator or local PIN. App lock does not log you out.
            </p>
            {hasLocalUnlockPin() ? (
              <TextField
                type="password"
                placeholder="Unlock PIN"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
              />
            ) : null}
            <div style={{ marginTop: "0.75rem" }}>
              <Button onClick={unlock} disabled={lockState === "AUTHENTICATING"}>
                {lockState === "AUTHENTICATING" ? "Checking…" : "Unlock"}
              </Button>
            </div>
            {error ? <p style={{ color: "var(--qp-danger)" }}>{error}</p> : null}
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
