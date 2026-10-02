"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { rememberPendingInvite } from "@/lib/auth-state";
import { getAccessToken } from "@/lib/session";

/**
 * Deep-link route `/connect/:token` → canonical query form with invite preserve.
 */
export default function ConnectTokenPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();

  useEffect(() => {
    const token = typeof params.token === "string" ? decodeURIComponent(params.token) : "";
    if (!token || token.length > 512) {
      router.replace("/connect");
      return;
    }
    rememberPendingInvite(token);
    if (!getAccessToken()) {
      router.replace(`/auth?next=${encodeURIComponent(`/connect?token=${encodeURIComponent(token)}`)}`);
      return;
    }
    router.replace(`/connect?token=${encodeURIComponent(token)}`);
  }, [params.token, router]);

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
      <p style={{ color: "var(--qp-ink-muted)" }}>Opening invitation…</p>
    </main>
  );
}
