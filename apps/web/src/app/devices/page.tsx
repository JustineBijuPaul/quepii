"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { DevicePublic } from "@quepii/types";
import { Button, Panel } from "@quepii/ui";
import { AppShell } from "@/components/AppShell";
import { api } from "@/lib/api";
import { getAccessToken } from "@/lib/session";
import { userFacingMessage } from "@/lib/user-facing-error";

function formatLastActive(iso: string | null): string {
  if (!iso) return "Unknown";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "Unknown";
  const mins = Math.round((Date.now() - t) / 60_000);
  if (mins < 2) return "Just now";
  if (mins < 60) return `${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} hours ago`;
  return new Date(t).toLocaleDateString();
}

export default function DevicesPage() {
  const router = useRouter();
  const [devices, setDevices] = useState<DevicePublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await api.listDevices();
      setDevices(result.devices ?? []);
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't load devices."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/auth");
      return;
    }
    void load();
  }, [router, load]);

  async function revoke(device: DevicePublic) {
    const isCurrent = device.is_current;
    const ok = window.confirm(
      isCurrent
        ? "Sign out this browser? You will need to sign in again."
        : `Revoke “${device.device_name ?? device.platform}”? It will lose access immediately.`,
    );
    if (!ok) return;
    setBusyId(device.id);
    try {
      await api.revokeDevice(device.id);
      if (isCurrent) {
        const { clearLocalClientState } = await import("@/lib/session");
        await clearLocalClientState();
        router.replace("/auth");
        return;
      }
      await load();
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't revoke device."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AppShell>
    <main id="main" style={{ width: "100%", display: "grid", justifyItems: "center" }}>
      <Panel title="Devices">
        <p style={{ color: "var(--qp-ink-muted)" }}>
          Each installation has independent security state. Revoking a device ends its sessions and
          stops encrypted delivery and push for that device.
        </p>
        {loading ? <p style={{ color: "var(--qp-ink-muted)" }}>Loading…</p> : null}
        {error ? (
          <p role="alert" style={{ color: "var(--qp-danger)" }}>
            {error}{" "}
            <Button variant="ghost" type="button" onClick={() => void load()}>
              Retry
            </Button>
          </p>
        ) : null}
        {!loading && !error && devices.length === 0 ? (
          <p style={{ color: "var(--qp-ink-muted)" }}>No devices found.</p>
        ) : null}
        <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: "0.75rem" }}>
          {devices.map((d) => (
            <li
              key={d.id}
              style={{
                padding: "0.85rem",
                borderRadius: 12,
                background: "rgba(0,0,0,0.22)",
                border: d.is_current ? "1px solid var(--qp-accent)" : undefined,
              }}
            >
              <div>
                <strong>{d.device_name ?? d.platform}</strong>{" "}
                {d.is_current ? (
                  <span style={{ color: "var(--qp-accent)", fontSize: "0.8rem" }}>THIS DEVICE</span>
                ) : null}
              </div>
              <div style={{ color: "var(--qp-ink-muted)", fontSize: "0.85rem" }}>
                {d.platform}
                {d.app_version ? ` · v${d.app_version}` : ""} · {d.status}
              </div>
              <div style={{ color: "var(--qp-ink-muted)", fontSize: "0.85rem" }}>
                Last active: {formatLastActive(d.last_seen_at)}
              </div>
              {d.status === "active" ? (
                <Button
                  variant="danger"
                  style={{ marginTop: "0.5rem" }}
                  disabled={busyId === d.id}
                  onClick={() => void revoke(d)}
                >
                  {busyId === d.id ? "Working…" : d.is_current ? "Sign out here" : "Revoke"}
                </Button>
              ) : (
                <div style={{ color: "var(--qp-ink-muted)", marginTop: "0.5rem" }}>Revoked</div>
              )}
            </li>
          ))}
        </ul>
        <Button variant="ghost" onClick={() => router.push("/chat")}>
          Back
        </Button>
      </Panel>
    </main>
    </AppShell>
  );
}
