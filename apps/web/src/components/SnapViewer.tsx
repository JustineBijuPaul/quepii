"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { bytesToObjectUrl, downloadAndDecryptMedia, revokeObjectUrl } from "@/lib/media";

/** UX timer only. The server decides whether the Snap can be opened or downloaded. */
const VIEW_MS = 8_000;
const OPEN_TIMEOUT_MS = 20_000;

type Phase = "opening" | "ready" | "expired" | "failed";

type Props = {
  open: boolean;
  snapId: string | null;
  mediaKey: string | null;
  nonce: string | null;
  mimeHint?: string;
  onClose: () => void;
};

export function SnapViewer({ open, snapId, mediaKey, nonce, mimeHint, onClose }: Props) {
  const [phase, setPhase] = useState<Phase>("opening");
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(VIEW_MS / 1000);
  const urlRef = useRef<string | null>(null);

  function revoke() {
    revokeObjectUrl(urlRef.current);
    urlRef.current = null;
  }

  useEffect(() => {
    if (!open || !snapId || !mediaKey || !nonce) return;
    let cancelled = false;
    setPhase("opening");
    setError(null);
    setUrl(null);
    const timeout = window.setTimeout(() => {
      if (cancelled) return;
      setPhase("failed");
      setError("Couldn't open this Snap. Try again.");
    }, OPEN_TIMEOUT_MS);
    void (async () => {
      try {
        const opened = await api.openSnap(snapId);
        const plain = await downloadAndDecryptMedia(opened.media_id, mediaKey, nonce);
        if (cancelled) return;
        const mime = mimeHint?.split(";")[0] || "image/jpeg";
        const objectUrl = bytesToObjectUrl(plain, mime);
        urlRef.current = objectUrl;
        setUrl(objectUrl);
        setPhase("ready");
        window.clearTimeout(timeout);
      } catch (err) {
        if (cancelled) return;
        window.clearTimeout(timeout);
        const msg = err instanceof Error ? err.message.toLowerCase() : "";
        if (msg.includes("expired") || msg.includes("already") || msg.includes("no longer")) {
          setPhase("expired");
          setError("This Snap is no longer available.");
        } else {
          setPhase("failed");
          setError("Couldn't open this Snap.");
        }
      }
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      revoke();
      setUrl(null);
    };
  }, [open, snapId, mediaKey, nonce, mimeHint]);

  useEffect(() => {
    if (!open || phase !== "ready") return;
    const started = Date.now();
    const tick = window.setInterval(() => {
      const remaining = Math.max(0, VIEW_MS - (Date.now() - started));
      setLeft(Math.ceil(remaining / 1000));
    }, 250);
    const done = window.setTimeout(onClose, VIEW_MS);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(done);
    };
  }, [open, phase, onClose]);

  if (!open) return null;
  const video = (mimeHint || "").startsWith("video/");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Snap"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 40,
        background: "#000",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
      }}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close Snap"
        style={{ position: "absolute", top: 16, right: 16, color: "#fff", background: "transparent", border: 0, fontWeight: 700 }}
      >
        Close
      </button>
      <p style={{ position: "absolute", top: 18, left: 16, color: "#fff" }}>
        {phase === "ready" ? `Snap · ${left}s` : "Snap"}
      </p>
      {phase === "opening" ? <p style={{ color: "#fff" }}>Opening…</p> : null}
      {phase === "ready" && url && video ? (
        <video src={url} autoPlay playsInline controls={false} style={{ maxWidth: "100%", maxHeight: "80vh" }} aria-label="Snap video" />
      ) : null}
      {phase === "ready" && url && !video ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="Snap photo" style={{ maxWidth: "100%", maxHeight: "80vh", objectFit: "contain" }} />
      ) : null}
      {error ? (
        <p role="alert" style={{ color: "#fff", textAlign: "center" }}>
          {error}
        </p>
      ) : null}
      <p style={{ position: "absolute", bottom: 24, color: "#aaa", fontSize: 12, textAlign: "center", maxWidth: 420 }}>
        A browser cannot stop screenshots or screen recording. Closing this view does not erase a copy someone already saved.
      </p>
    </div>
  );
}
