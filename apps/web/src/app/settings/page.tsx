"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Panel, TextField } from "@quepii/ui";
import { api } from "@/lib/api";
import { getAccessToken, clearLocalClientState } from "@/lib/session";
import {
  loadLockConfig,
  saveLockConfig,
  setLocalUnlockPin,
  type AppLockConfig,
} from "@/lib/privacy-lock";

type Privacy = {
  read_receipts: boolean;
  typing_indicators: boolean;
  last_seen: boolean;
  online_status: boolean;
  media_auto_download: boolean;
};

type Security = {
  app_lock_enabled: boolean;
  biometric_unlock_enabled: boolean;
  screenshot_protection: boolean;
  auto_lock_timeout_seconds: number;
  lock_on_background: boolean;
};

type Notif = {
  show_preview: boolean;
  push_enabled: boolean;
  privacy_mode: "full" | "generic" | "hidden";
};

const AUTO_LOCK_OPTIONS = [0, 30, 60, 300, 900] as const;

export default function SettingsPage() {
  const router = useRouter();
  const [privacy, setPrivacy] = useState<Privacy | null>(null);
  const [security, setSecurity] = useState<Security | null>(null);
  const [notif, setNotif] = useState<Notif | null>(null);
  const [pin, setPin] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/auth");
      return;
    }
    const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
    const headers = { Authorization: `Bearer ${getAccessToken()}` };
    Promise.all([
      fetch(`${base}/v1/privacy/settings`, { headers }).then((r) => r.json()),
      api.getSecuritySettings().catch(() => null),
      api.getNotificationPreferences().catch(() => null),
    ]).then(([p, s, n]) => {
      setPrivacy(p);
      if (s) setSecurity(s as Security);
      if (n) setNotif(n as Notif);
      const local = loadLockConfig();
      if (s) {
        local.enabled = Boolean((s as Security).app_lock_enabled);
        local.autoLockTimeoutSeconds = (s as Security).auto_lock_timeout_seconds ?? 60;
        local.lockOnBackground = (s as Security).lock_on_background ?? true;
        saveLockConfig(local);
      }
    });
  }, [router]);

  async function togglePrivacy(key: keyof Privacy) {
    if (!privacy) return;
    const next = { ...privacy, [key]: !privacy[key] };
    setPrivacy(next);
    await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/v1/privacy/settings`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${getAccessToken()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ [key]: next[key] }),
    });
  }

  async function patchSecurity(patch: Partial<Security>) {
    if (!security) return;
    const next = { ...security, ...patch };
    setSecurity(next);
    await api.patchSecuritySettings(patch);
    const local: AppLockConfig = loadLockConfig();
    local.enabled = next.app_lock_enabled;
    local.autoLockTimeoutSeconds = next.auto_lock_timeout_seconds;
    local.lockOnBackground = next.lock_on_background;
    saveLockConfig(local);
  }

  async function patchNotif(patch: Partial<Notif>) {
    if (!notif) return;
    const next = { ...notif, ...patch };
    setNotif(next);
    await api.patchNotificationPreferences(patch);
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1.5rem" }}>
      <Panel title="Privacy & security">
        <p style={{ color: "var(--qp-ink-muted)" }}>
          Safer defaults apply when settings cannot be loaded. Notification previews stay generic by
          default. Web cannot guarantee screenshot prevention.
        </p>
        {privacy ? (
          <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: "0.75rem" }}>
            {(Object.keys(privacy) as Array<keyof Privacy>).map((key) => (
              <li key={key} style={{ display: "flex", justifyContent: "space-between", gap: "1rem" }}>
                <span>{key.replaceAll("_", " ")}</span>
                <Button variant="ghost" onClick={() => togglePrivacy(key)}>
                  {privacy[key] ? "On" : "Off"}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p>Loading…</p>
        )}

        {security ? (
          <div style={{ marginTop: "1.25rem", display: "grid", gap: "0.65rem" }}>
            <h3 style={{ margin: 0 }}>App lock</h3>
            <Button
              variant="ghost"
              onClick={() => patchSecurity({ app_lock_enabled: !security.app_lock_enabled })}
            >
              App lock: {security.app_lock_enabled ? "On" : "Off"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => patchSecurity({ lock_on_background: !security.lock_on_background })}
            >
              Lock on background: {security.lock_on_background ? "On" : "Off"}
            </Button>
            <label style={{ display: "grid", gap: "0.35rem", fontSize: "0.9rem" }}>
              Auto-lock timeout
              <select
                value={security.auto_lock_timeout_seconds}
                onChange={(e) =>
                  patchSecurity({
                    auto_lock_timeout_seconds: Number(e.target.value) as (typeof AUTO_LOCK_OPTIONS)[number],
                  })
                }
                style={{ padding: "0.45rem", borderRadius: 8 }}
              >
                {AUTO_LOCK_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s === 0 ? "Immediate" : s < 60 ? `${s}s` : `${s / 60} min`}
                  </option>
                ))}
              </select>
            </label>
            <TextField
              type="password"
              placeholder="Set local unlock PIN (web)"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
            <Button
              variant="ghost"
              onClick={async () => {
                try {
                  await setLocalUnlockPin(pin);
                  setStatus("Local unlock PIN saved on this browser");
                  setPin("");
                } catch (err) {
                  setStatus(err instanceof Error ? err.message : "PIN failed");
                }
              }}
            >
              Save unlock PIN
            </Button>
          </div>
        ) : null}

        {notif ? (
          <div style={{ marginTop: "1.25rem", display: "grid", gap: "0.65rem" }}>
            <h3 style={{ margin: 0 }}>Notification privacy</h3>
            <Button
              variant="ghost"
              onClick={() => patchNotif({ push_enabled: !notif.push_enabled })}
            >
              Push: {notif.push_enabled ? "On" : "Off"}
            </Button>
            <label style={{ display: "grid", gap: "0.35rem", fontSize: "0.9rem" }}>
              Privacy mode
              <select
                value={notif.privacy_mode}
                onChange={(e) =>
                  patchNotif({ privacy_mode: e.target.value as Notif["privacy_mode"] })
                }
                style={{ padding: "0.45rem", borderRadius: 8 }}
              >
                <option value="full">Full (still no message body)</option>
                <option value="generic">Generic</option>
                <option value="hidden">Hidden</option>
              </select>
            </label>
          </div>
        ) : null}

        {status ? <p style={{ color: "var(--qp-accent)" }}>{status}</p> : null}
        <div style={{ marginTop: "1rem" }}>
          <p style={{ color: "var(--qp-ink-muted)", fontSize: "0.85rem" }}>
            Session tokens stay in this browser tab&apos;s session storage. Device keys and encrypted
            outbox live in IndexedDB. See Devices to revoke other sessions.
          </p>
          <Button variant="ghost" onClick={() => router.push("/devices")}>
            Manage devices
          </Button>
        </div>
        <div style={{ marginTop: "1.25rem", display: "flex", gap: "0.5rem" }}>
          <Button variant="ghost" onClick={() => router.push("/chat")}>
            Back to chat
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              try {
                await api.logout();
              } catch {
                /* still wipe local */
              }
              await clearLocalClientState();
              router.push("/auth");
            }}
          >
            Sign out
          </Button>
        </div>
      </Panel>
    </main>
  );
}
