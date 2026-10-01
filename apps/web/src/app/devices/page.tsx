"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { DevicePublic } from "@quepii/types";
import { Button, Panel } from "@quepii/ui";
import { api } from "@/lib/api";
import { getAccessToken } from "@/lib/session";

export default function DevicesPage() {
  const router = useRouter();
  const [devices, setDevices] = useState<DevicePublic[]>([]);

  async function load() {
    const result = await api.listDevices();
    setDevices(result.devices);
  }

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/auth");
      return;
    }
    load().catch(() => router.replace("/auth"));
  }, [router]);

  async function revoke(deviceId: string) {
    await fetch(
      `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/v1/devices/${deviceId}/revoke`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${getAccessToken()}` },
      },
    );
    await load();
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1.5rem" }}>
      <Panel title="Devices">
        <p style={{ color: "var(--qp-ink-muted)" }}>
          Each installation has independent security state. Revoking a device ends its sessions and
          stops encrypted delivery.
        </p>
        <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: "0.75rem" }}>
          {devices.map((d) => (
            <li
              key={d.id}
              style={{
                padding: "0.85rem",
                borderRadius: 12,
                background: "rgba(0,0,0,0.22)",
              }}
            >
              <div>
                <strong>{d.device_name ?? d.platform}</strong>{" "}
                {d.is_current ? <span style={{ color: "var(--qp-accent)" }}>(this device)</span> : null}
              </div>
              <div style={{ color: "var(--qp-ink-muted)", fontSize: "0.85rem" }}>
                {d.platform} · {d.verification_status} · {d.status}
              </div>
              {!d.is_current && d.status === "active" ? (
                <Button variant="danger" style={{ marginTop: "0.5rem" }} onClick={() => revoke(d.id)}>
                  Revoke
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        <Button variant="ghost" onClick={() => router.push("/chat")}>
          Back
        </Button>
      </Panel>
    </main>
  );
}
