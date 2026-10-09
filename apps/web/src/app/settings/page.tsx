"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Panel, TextField } from "@quepii/ui";
import { AppShell } from "@/components/AppShell";
import { api } from "@/lib/api";
import { getAccessToken, notifyLogout } from "@/lib/session";
import {
  loadLockConfig,
  saveLockConfig,
  setLocalUnlockPin,
  type AppLockConfig,
} from "@/lib/privacy-lock";
import { uploadEncryptedAvatar } from "@/lib/avatar";
import { userFacingMessage } from "@/lib/user-facing-error";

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
  const fileRef = useRef<HTMLInputElement>(null);
  const [privacy, setPrivacy] = useState<Privacy | null>(null);
  const [security, setSecurity] = useState<Security | null>(null);
  const [notif, setNotif] = useState<Notif | null>(null);
  const [pin, setPin] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [browserPerm, setBrowserPerm] = useState("unknown");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [avatarMediaId, setAvatarMediaId] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);

  useEffect(() => {
    setBrowserPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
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
      api.getProfile().catch(() => null),
    ]).then(([p, s, n, me]) => {
      setPrivacy(p);
      if (s) setSecurity(s as Security);
      if (n) setNotif(n as Notif);
      if (me) {
        setDisplayName(me.display_name ?? "");
        setUsername(me.username ?? "");
        setAvatarMediaId(me.profile_photo?.media_id ?? null);
      }
      const local = loadLockConfig();
      if (s) {
        local.enabled = Boolean((s as Security).app_lock_enabled);
        local.autoLockTimeoutSeconds = (s as Security).auto_lock_timeout_seconds ?? 60;
        local.lockOnBackground = (s as Security).lock_on_background ?? true;
        saveLockConfig(local);
      }
    });
  }, [router]);

  async function saveProfile() {
    if (profileBusy) return;
    setProfileBusy(true);
    setStatus(null);
    try {
      const updated = await api.updateProfile({
        display_name: displayName.trim() || undefined,
        username: username.trim() || undefined,
      });
      setDisplayName(updated.display_name ?? "");
      setUsername(updated.username ?? "");
      setStatus("Profile updated");
    } catch (err) {
      setStatus(userFacingMessage(err, "Couldn't update profile"));
    } finally {
      setProfileBusy(false);
    }
  }

  async function onAvatarFile(file: File | null) {
    if (!file || avatarBusy) return;
    setAvatarBusy(true);
    setStatus(null);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const result = await uploadEncryptedAvatar(buf, file.type, {
        onProgress: (s) => setStatus(`Avatar: ${s.toLowerCase()}…`),
      });
      setAvatarMediaId(result.mediaId);
      setStatus("Avatar updated (encrypted; key stays on this device)");
    } catch (err) {
      setStatus(userFacingMessage(err, "Avatar upload failed"));
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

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
    <AppShell>
    <main id="main" className="qp-settings">
      <div className="qp-settings-head">
        <h1 style={{ margin: 0, fontSize: "1.15rem" }}>Settings</h1>
        <Button type="button" variant="ghost" aria-label="Close settings" onClick={() => router.push("/chat")}>
          ×
        </Button>
      </div>
      <div className="qp-settings-profile">
        <div />
        <div>
          <div className="qp-chat-avatar" style={{ margin: "1rem auto 0", width: 72, height: 72 }} aria-hidden="true">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <circle cx="12" cy="8" r="3.2" />
              <path d="M5 19c1.4-3 3.8-4.5 7-4.5S17.6 16 19 19" />
            </svg>
          </div>
          <strong>{displayName || "Your name"}</strong>
        </div>
      </div>
      <Panel title="Privacy & security">
        <p style={{ color: "var(--qp-ink-muted)" }}>
          Safer defaults apply when settings cannot be loaded. Notification previews stay generic by
          default. Web cannot guarantee screenshot prevention.
        </p>

        <div style={{ marginBottom: "1.5rem", display: "grid", gap: "0.65rem" }}>
          <h3 style={{ margin: 0 }}>Profile</h3>
          <p style={{ margin: 0, color: "var(--qp-ink-muted)", fontSize: "0.9rem" }}>
            Visible to your partner only. Avatar ciphertext is private; decryption keys stay on-device.
          </p>
          <TextField
            label="Display name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            autoComplete="nickname"
          />
          <TextField
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            placeholder="optional_handle"
          />
          <Button type="button" onClick={saveProfile} disabled={profileBusy}>
            {profileBusy ? "Saving…" : "Save profile"}
          </Button>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              style={{ display: "none" }}
              onChange={(e) => void onAvatarFile(e.target.files?.[0] ?? null)}
            />
            <Button
              type="button"
              variant="ghost"
              disabled={avatarBusy}
              onClick={() => fileRef.current?.click()}
            >
              {avatarBusy ? "Uploading…" : "Upload avatar"}
            </Button>
            {avatarMediaId ? (
              <Button
                type="button"
                variant="ghost"
                disabled={avatarBusy}
                onClick={async () => {
                  setAvatarBusy(true);
                  try {
                    await api.clearAvatar();
                    setAvatarMediaId(null);
                    setStatus("Avatar removed");
                  } catch (err) {
                    setStatus(userFacingMessage(err, "Couldn't remove avatar"));
                  } finally {
                    setAvatarBusy(false);
                  }
                }}
              >
                Remove avatar
              </Button>
            ) : null}
            {avatarMediaId ? (
              <span style={{ fontSize: "0.8rem", color: "var(--qp-ink-muted)" }}>
                Avatar set
              </span>
            ) : null}
          </div>
        </div>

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
            <p style={{ margin: 0, color: "var(--qp-ink-muted)", fontSize: "0.9rem" }}>
              Browser notices say “New message” or “Incoming call”. They never include the message. This
              browser is {browserPerm}.
            </p>
            <Button
              variant="ghost"
              type="button"
              onClick={() => {
                if (typeof Notification === "undefined") return;
                if (Notification.permission === "denied") {
                  setStatus("Notifications are blocked in the browser. Allow them in the site settings.");
                  return;
                }
                void Notification.requestPermission().then((result) => {
                  setBrowserPerm(result);
                  setStatus(result === "granted" ? "Browser notifications on" : "Browser notifications stayed off");
                });
              }}
            >
              Enable browser notifications
            </Button>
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
            Session stays on this browser. Closing the tab does not sign you out. Access
            tokens expire quickly and renew on their own. Sign out ends this login and keeps this
            browser paired. Revoke the device under Devices to remove its keys.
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
                /* still clear the local login */
              }
              notifyLogout();
              router.push("/auth");
            }}
          >
            Sign out
          </Button>
        </div>
      </Panel>
    </main>
    </AppShell>
  );
}
