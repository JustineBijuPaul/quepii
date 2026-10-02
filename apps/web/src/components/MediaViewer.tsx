"use client";

import { useEffect, useState } from "react";
import { Button } from "@quepii/ui";
import { bytesToObjectUrl, downloadAndDecryptMedia, revokeObjectUrl } from "@/lib/media";

type Props = {
  open: boolean;
  mediaId: string | null;
  mediaKey: string | null;
  nonce: string | null;
  mimeHint?: string;
  onClose: () => void;
};

/**
 * Decrypt-in-memory media viewer — blob URLs revoked on close.
 */
export function MediaViewer({ open, mediaId, mediaKey, nonce, mimeHint, onClose }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mime, setMime] = useState("application/octet-stream");

  useEffect(() => {
    if (!open || !mediaId || !mediaKey || !nonce) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const bytes = await downloadAndDecryptMedia(mediaId, mediaKey, nonce);
        if (cancelled) return;
        const m = mimeHint || "application/octet-stream";
        setMime(m);
        objectUrl = bytesToObjectUrl(bytes, m);
        setUrl(objectUrl);
      } catch {
        if (!cancelled) setError("This file could not be opened securely.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      revokeObjectUrl(objectUrl);
      setUrl(null);
    };
  }, [open, mediaId, mediaKey, nonce, mimeHint]);

  if (!open) return null;

  const isImage = mime.startsWith("image/");
  const isVideo = mime.startsWith("video/");
  const isAudio = mime.startsWith("audio/");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Media viewer"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.85)",
        zIndex: 80,
        display: "grid",
        placeItems: "center",
        padding: "1rem",
      }}
    >
      <div style={{ maxWidth: "min(920px, 100%)", width: "100%" }}>
        {loading ? <p style={{ color: "#fff" }}>Decrypting…</p> : null}
        {error ? (
          <p role="alert" style={{ color: "#ff8a8a" }}>
            {error}
          </p>
        ) : null}
        {url && isImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="Encrypted attachment" style={{ maxWidth: "100%", maxHeight: "80vh" }} />
        ) : null}
        {url && isVideo ? (
          <video src={url} controls playsInline style={{ maxWidth: "100%", maxHeight: "80vh" }} />
        ) : null}
        {url && isAudio ? <audio src={url} controls style={{ width: "100%" }} /> : null}
        {url && !isImage && !isVideo && !isAudio ? (
          <a href={url} download style={{ color: "#9ad" }}>
            Download decrypted file
          </a>
        ) : null}
        <div style={{ marginTop: "1rem" }}>
          <Button
            type="button"
            onClick={() => {
              revokeObjectUrl(url);
              setUrl(null);
              onClose();
            }}
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
