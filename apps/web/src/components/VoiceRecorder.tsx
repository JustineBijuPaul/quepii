"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@quepii/ui";
import { VOICE_MAX_SECONDS } from "@/lib/media-validate";

type Props = {
  disabled?: boolean;
  compact?: boolean;
  onRecorded: (blob: Blob, durationSeconds: number) => Promise<void>;
};

type Phase = "idle" | "recording" | "sending" | "failed";

function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Click to record, Stop to send, Cancel to discard.
 * The timer follows the microphone clock. Bars come from the live analyser.
 */
export function VoiceRecorder({ disabled, compact, onRecorded }: Props) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const startedAt = useRef(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const finishing = useRef(false);

  function releaseStream() {
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void audioCtxRef.current?.close().catch(() => undefined);
    audioCtxRef.current = null;
    recorderRef.current = null;
  }

  useEffect(() => {
    const ok =
      typeof window !== "undefined" &&
      window.isSecureContext &&
      typeof MediaRecorder !== "undefined" &&
      !!navigator.mediaDevices?.getUserMedia;
    setSupported(ok);
    return () => releaseStream();
  }, []);

  function watchLevels(stream: MediaStream) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audioCtxRef.current = ctx;
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    const draw = () => {
      analyser.getByteFrequencyData(data);
      const bars: number[] = [];
      const step = Math.max(1, Math.floor(data.length / 8));
      for (let i = 0; i < 8; i++) bars.push((data[i * step] ?? 0) / 255);
      setLevels(bars);
      rafRef.current = requestAnimationFrame(draw);
    };
    draw();
  }

  async function start() {
    if (phase === "recording" || phase === "sending") return;
    setError(null);
    blobRef.current = null;
    if (!window.isSecureContext) {
      setError("Voice notes need a secure connection.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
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
        if (sec >= VOICE_MAX_SECONDS) void finish(true);
      }, 200);
      watchLevels(stream);
      recorder.start(250);
      setPhase("recording");
    } catch (err) {
      releaseStream();
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setError("Microphone access is blocked. Allow it in the browser site settings, then try again.");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setError("No microphone was found.");
      } else {
        setError("The microphone could not be started.");
      }
      setPhase("idle");
    }
  }

  async function finish(send: boolean) {
    if (finishing.current) return;
    finishing.current = true;
    const recorder = recorderRef.current;
    const duration = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
    if (recorder && recorder.state !== "inactive") {
      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        recorder.stop();
      });
    }
    const mime = recorder?.mimeType || "audio/webm";
    releaseStream();
    setLevels([0, 0, 0, 0, 0, 0, 0, 0]);
    if (!send) {
      chunksRef.current = [];
      blobRef.current = null;
      setElapsed(0);
      setPhase("idle");
      finishing.current = false;
      return;
    }
    const blob = new Blob(chunksRef.current, { type: mime });
    blobRef.current = blob;
    setElapsed(duration);
    setPhase("sending");
    try {
      await onRecorded(blob, Math.min(VOICE_MAX_SECONDS, duration));
      blobRef.current = null;
      chunksRef.current = [];
      setPhase("idle");
      setElapsed(0);
      finishing.current = false;
    } catch {
      setError("Couldn't send voice note.");
      setPhase("failed");
      finishing.current = false;
    }
  }

  if (supported === null) return null;
  if (!supported) {
    return (
      <p style={{ color: "var(--qp-ink-muted)", fontSize: "0.85rem" }}>
        This browser cannot record voice notes.
      </p>
    );
  }

  return (
    <div style={{ display: "grid", gap: "0.5rem" }}>
      {phase === "idle" || phase === "failed" ? (
        <Button type="button" variant="ghost" disabled={disabled} onClick={() => void start()} aria-label="Record voice note">
          {compact ? "🎙" : "Record voice note"}
        </Button>
      ) : null}
      {phase === "recording" ? (
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
          <span aria-live="polite" style={{ color: "var(--qp-danger)" }}>
            Recording {clock(elapsed)}
          </span>
          <span aria-hidden="true" style={{ display: "inline-flex", gap: 2, alignItems: "flex-end", height: 16 }}>
            {levels.map((n, i) => (
              <span
                key={i}
                style={{
                  width: 3,
                  height: Math.max(2, Math.round(n * 16)),
                  background: "var(--qp-danger)",
                  borderRadius: 1,
                }}
              />
            ))}
          </span>
          <Button type="button" onClick={() => void finish(true)} aria-label="Stop recording">
            Stop
          </Button>
          <Button type="button" variant="ghost" onClick={() => void finish(false)} aria-label="Cancel recording">
            Cancel
          </Button>
        </div>
      ) : null}
      {phase === "sending" ? (
        <p aria-live="polite" style={{ margin: 0, color: "var(--qp-ink-muted)" }}>
          Sending voice note…
        </p>
      ) : null}
      {phase === "failed" && blobRef.current ? (
        <Button type="button" onClick={() => void finish(true)} aria-label="Retry voice message">
          Try again
        </Button>
      ) : null}
      {error ? (
        <p role="alert" style={{ color: "var(--qp-danger)", margin: 0 }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
