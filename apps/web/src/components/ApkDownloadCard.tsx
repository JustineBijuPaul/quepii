"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@quepii/ui";

const DEFAULT_APK_URL =
  process.env.NEXT_PUBLIC_APK_DOWNLOAD_URL ??
  "https://quepii.129.159.236.124.nip.io/downloads/quepii.apk";

/**
 * Public Android download — available without authentication.
 * Points at the always-latest APK hosted on OCI (overwritten by CI).
 */
export function ApkDownloadCard({ downloadUrl = DEFAULT_APK_URL }: { downloadUrl?: string }) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const absoluteUrl = useMemo(() => {
    if (downloadUrl.startsWith("http")) return downloadUrl;
    if (typeof window !== "undefined") {
      return new URL(downloadUrl, window.location.origin).toString();
    }
    return downloadUrl;
  }, [downloadUrl]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const QR = await import("qrcode");
        const url = await QR.toDataURL(absoluteUrl, {
          margin: 1,
          width: 180,
          color: { dark: "#0f1419", light: "#f2efe8" },
        });
        if (!cancelled) setQrDataUrl(url);
      } catch {
        if (!cancelled) setQrDataUrl(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [absoluteUrl]);

  return (
    <aside
      aria-label="Download Quepii for Android"
      style={{
        marginTop: "1.5rem",
        paddingTop: "1.25rem",
        borderTop: "1px solid rgba(255,255,255,0.1)",
        display: "grid",
        gap: "0.85rem",
        justifyItems: "center",
        textAlign: "center",
      }}
    >
      <div>
        <strong style={{ fontFamily: "var(--qp-font-display)", fontSize: "1.15rem" }}>
          Get the Android app
        </strong>
        <p style={{ color: "var(--qp-ink-muted)", margin: "0.35rem 0 0", fontSize: "0.92rem" }}>
          Scan the QR code or download the latest APK — no sign-in required.
        </p>
      </div>
      {qrDataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={qrDataUrl}
          alt="QR code linking to the latest Quepii Android APK download"
          width={180}
          height={180}
          style={{ borderRadius: 12, border: "1px solid rgba(255,255,255,0.08)" }}
        />
      ) : (
        <div
          style={{
            width: 180,
            height: 180,
            borderRadius: 12,
            background: "rgba(255,255,255,0.04)",
            display: "grid",
            placeItems: "center",
            color: "var(--qp-ink-muted)",
            fontSize: "0.85rem",
          }}
        >
          Generating QR…
        </div>
      )}
      <a href={absoluteUrl} download="quepii.apk" style={{ textDecoration: "none" }}>
        <Button type="button">Download APK</Button>
      </a>
      <p
        style={{
          margin: 0,
          fontSize: "0.75rem",
          color: "var(--qp-ink-muted)",
          wordBreak: "break-all",
          maxWidth: 320,
        }}
      >
        {absoluteUrl}
      </p>
    </aside>
  );
}
