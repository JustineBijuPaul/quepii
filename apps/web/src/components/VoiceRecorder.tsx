"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@quepii/ui";

type Props = {
  disabled?: boolean;
  onRecorded: (blob: Blob, durationSeconds: number) => Promise<void>;
};

/**
 * Browser voice note recorder with preview before send.
 * Hidden when MediaRecorder / getUserMedia unavailable.
 */
export function VoiceRecorder({ disabled, onRecorded }: Props) {
  const [supported, setSupported] = useState(false);
  const [phase, setPhase] = useState<"idle" | "recording" | "preview" | "sending">("idle");
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const startedAt = useRef(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setSupported(
      typeof window !== "undefined" &&
        typeof MediaRecorder !== "undefined" &&
        !!navigator.mediaDevices?.getUserMedia,
    );
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!supported) {
    return (
      <p style={{ color: "var(--qp-ink-muted)", fontSize: "0.85rem" }}>
        Voice recording isn&apos;t available in this browser.
      </p>
    );
  }

  async function start() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size) chunksRef.current.push(ev.data);
      };
      recorderRef.current = recorder;
      startedAt.current = Date.now();
      setElapsed(0);
      tickRef.current = setInterval(() => {
        const sec = Math.floor((Date.now() - startedAt.current) / 1000);
        setElapsed(sec);
        if (sec >= 180) void stop();
      }, 250);
      recorder.start();
      setPhase("recording");
    } catch {
      setError("Microphone permission is required for voice notes.");
    }
  }

  async function stop() {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    if (tickRef.current) clearInterval(tickRef.current);
    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      recorder.stop();
    });
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
    blobRef.current = blob;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(blob));
    setPhase("preview");
  }

  function discard() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    blobRef.current = null;
    setPhase("idle");
    setElapsed(0);
  }

  async function send() {
    if (!blobRef.current) return;
    setPhase("sending");
    try {
      const duration = Math.max(1, elapsed || Math.round(blobRef.current.size / 16000));
      await onRecorded(blobRef.current, duration);
      discard();
    } catch {
      setError("Couldn't send voice note.");
      setPhase("preview");
    }
  }

  return (
    <div style={{ display: "grid", gap: "0.5rem" }}>
      {phase === "idle" ? (
        <Button type="button" variant="ghost" disabled={disabled} onClick={() => void start()}>
          Record voice note
        </Button>
      ) : null}
      {phase === "recording" ? (
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          <span aria-live="polite" style={{ color: "var(--qp-danger)" }}>
            Recording {elapsed}s
          </span>
          <Button type="button" onClick={() => void stop()}>
            Stop
          </Button>
        </div>
      ) : null}
      {phase === "preview" || phase === "sending" ? (
        <div style={{ display: "grid", gap: "0.5rem" }}>
          {previewUrl ? <audio src={previewUrl} controls /> : null}
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <Button type="button" disabled={phase === "sending"} onClick={() => void send()}>
              {phase === "sending" ? "Sending…" : "Send voice note"}
            </Button>
            <Button type="button" variant="ghost" disabled={phase === "sending"} onClick={discard}>
              Discard
            </Button>
          </div>
        </div>
      ) : null}
      {error ? (
        <p role="alert" style={{ color: "var(--qp-danger)", margin: 0 }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
