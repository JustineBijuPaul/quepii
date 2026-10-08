"use client";

import { useEffect, useRef, useState } from "react";
import { decryptMedia, decodePublicKey } from "@quepii/crypto";
import { Button } from "@quepii/ui";
import { bytesToObjectUrl, downloadAndDecryptMedia, revokeObjectUrl } from "@/lib/media";
import { getOutboxItem } from "@/lib/offline-queue";

type Meta = {
  media_id?: string;
  media_key?: string;
  nonce?: string;
  mime?: string;
  duration_seconds?: number;
};

const stoppers = new Set<() => void>();

function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function parseVoiceNote(plaintext: string | null | undefined, messageType?: string): Meta | null {
  if (!plaintext) return null;
  try {
    const parsed = JSON.parse(plaintext) as Meta;
    if (messageType === "voice_note" || parsed.duration_seconds != null) {
      if (parsed.media_id || parsed.duration_seconds != null) return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Play one voice note at a time. Audio is decrypted in memory and the blob URL
 * is revoked when the note unmounts.
 */
export function VoiceNotePlayer({
  messageId,
  meta,
}: {
  messageId: string;
  meta: Meta;
}) {
  const [phase, setPhase] = useState<"idle" | "loading" | "playing" | "paused" | "failed">("idle");
  const [rate, setRate] = useState(1);
  const urlRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  function stopLocal() {
    audioRef.current?.pause();
    setPhase((p) => (p === "playing" ? "paused" : p));
  }

  useEffect(() => {
    stoppers.add(stopLocal);
    return () => {
      stoppers.delete(stopLocal);
      audioRef.current?.pause();
      revokeObjectUrl(urlRef.current);
      urlRef.current = null;
    };
  }, []);

  async function bytesForNote(): Promise<Uint8Array> {
    if (meta.media_id && meta.media_key && meta.nonce) {
      return downloadAndDecryptMedia(meta.media_id, meta.media_key, meta.nonce);
    }
    const row = await getOutboxItem(messageId);
    const pending = row?.pending_media;
    if (!pending?.ciphertext_b64 || !pending.media_key || !pending.nonce) {
      throw new Error("missing");
    }
    return decryptMedia(
      decodePublicKey(pending.ciphertext_b64),
      decodePublicKey(pending.media_key),
      decodePublicKey(pending.nonce),
    );
  }

  async function play() {
    for (const stop of stoppers) {
      if (stop !== stopLocal) stop();
    }
    setPhase("loading");
    try {
      if (!urlRef.current) {
        const bytes = await Promise.race([
          bytesForNote(),
          new Promise<Uint8Array>((_, reject) => setTimeout(() => reject(new Error("timeout")), 20_000)),
        ]);
        urlRef.current = bytesToObjectUrl(bytes, (meta.mime || "audio/webm").split(";")[0]!);
      }
      if (!audioRef.current) {
        const audio = new Audio(urlRef.current);
        audio.onended = () => setPhase("idle");
        audio.onerror = () => setPhase("failed");
        audioRef.current = audio;
      }
      audioRef.current.playbackRate = rate;
      await audioRef.current.play();
      setPhase("playing");
    } catch {
      setPhase("failed");
    }
  }

  function pause() {
    audioRef.current?.pause();
    setPhase("paused");
  }

  const label = `Voice note${meta.duration_seconds ? `, ${clock(meta.duration_seconds)}` : ""}`;

  return (
    <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
      <span>{label}</span>
      {phase === "playing" ? (
        <Button type="button" variant="ghost" onClick={pause} aria-label="Pause voice message">
          Pause
        </Button>
      ) : (
        <Button
          type="button"
          variant="ghost"
          onClick={() => void play()}
          aria-label={phase === "failed" ? "Retry voice message" : "Play voice message"}
          disabled={phase === "loading"}
        >
          {phase === "loading" ? "Opening…" : phase === "failed" ? "Try again" : "Play"}
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        aria-label={`Playback speed ${rate}x`}
        onClick={() => {
          const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
          setRate(next);
          if (audioRef.current) audioRef.current.playbackRate = next;
        }}
      >
        {rate}x
      </Button>
    </div>
  );
}
