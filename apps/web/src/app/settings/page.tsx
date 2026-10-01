"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Panel } from "@quepii/ui";
import { getAccessToken, clearSession } from "@/lib/session";

type Privacy = {
  read_receipts: boolean;
  typing_indicators: boolean;
  last_seen: boolean;
  online_status: boolean;
  media_auto_download: boolean;
};

export default function SettingsPage() {
  const router = useRouter();
  const [privacy, setPrivacy] = useState<Privacy | null>(null);

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/auth");
      return;
    }
    fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/v1/privacy/settings`, {
      headers: { Authorization: `Bearer ${getAccessToken()}` },
    })
      .then((r) => r.json())
      .then(setPrivacy)
      .catch(() => undefined);
  }, [router]);

  async function toggle(key: keyof Privacy) {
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

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1.5rem" }}>
      <Panel title="Privacy & security">
        <p style={{ color: "var(--qp-ink-muted)" }}>
          Safer defaults apply when settings cannot be loaded. Notification previews stay off by default.
        </p>
        {privacy ? (
          <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: "0.75rem" }}>
            {(Object.keys(privacy) as Array<keyof Privacy>).map((key) => (
              <li key={key} style={{ display: "flex", justifyContent: "space-between", gap: "1rem" }}>
                <span>{key.replaceAll("_", " ")}</span>
                <Button variant="ghost" onClick={() => toggle(key)}>
                  {privacy[key] ? "On" : "Off"}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p>Loading…</p>
        )}
        <div style={{ marginTop: "1.25rem", display: "flex", gap: "0.5rem" }}>
          <Button variant="ghost" onClick={() => router.push("/chat")}>
            Back to chat
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              clearSession();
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
