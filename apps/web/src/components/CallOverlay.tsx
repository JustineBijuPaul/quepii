"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@quepii/ui";
import type { CallController } from "@/lib/webrtc-call";
import { callStateLabel, type CallState } from "@/lib/call-state";

type Props = {
  controller: CallController;
  partnerName: string;
};

export function CallOverlay({ controller, partnerName }: Props) {
  const [state, setState] = useState<CallState>(controller.getState());
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const localRef = useRef<HTMLVideoElement>(null);
  const remoteRef = useRef<HTMLVideoElement>(null);

  useEffect(() => controller.onState(setState), [controller]);

  useEffect(() => {
    if (state !== "CONNECTED") {
      setSeconds(0);
      return;
    }
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [state]);

  useEffect(() => {
    // Tab close / refresh must not leave camera/mic active.
    const onUnload = () => {
      void controller.end();
    };
    window.addEventListener("pagehide", onUnload);
    return () => window.removeEventListener("pagehide", onUnload);
  }, [controller]);

  useEffect(() => {
    const local = controller.getLocalStream();
    const remote = controller.getRemoteStream();
    if (localRef.current) localRef.current.srcObject = local;
    if (remoteRef.current) remoteRef.current.srcObject = remote;
  }, [controller, state]);

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  if (state === "IDLE" || state === "ENDED" || state === "REJECTED" || state === "MISSED" || state === "CANCELLED" || state === "FAILED") {
    if (state === "IDLE") return null;
    return (
      <div
        role="status"
        aria-live="polite"
        style={{
          position: "fixed",
          bottom: 16,
          right: 16,
          background: "rgba(0,0,0,0.85)",
          color: "#fff",
          padding: "0.75rem 1rem",
          borderRadius: 12,
          zIndex: 90,
        }}
      >
        {callStateLabel(state)}
        <Button
          type="button"
          variant="ghost"
          style={{ marginLeft: 8 }}
          onClick={() => controller.dispose()}
        >
          Dismiss
        </Button>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Call with ${partnerName}`}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(8,10,14,0.94)",
        zIndex: 90,
        display: "grid",
        gridTemplateRows: "1fr auto",
        padding: "1rem",
      }}
    >
      <div style={{ position: "relative", minHeight: 0 }}>
        <video
          ref={remoteRef}
          autoPlay
          playsInline
          aria-label="Partner video"
          style={{ width: "100%", height: "100%", objectFit: "contain", background: "#111" }}
        />
        <video
          ref={localRef}
          autoPlay
          muted
          playsInline
          aria-label="Your video"
          style={{
            position: "absolute",
            right: 12,
            bottom: 12,
            width: 140,
            height: 100,
            objectFit: "cover",
            borderRadius: 10,
            background: "#222",
          }}
        />
      </div>
      <div style={{ display: "grid", gap: "0.75rem", justifyItems: "center" }}>
        <p aria-live="polite" style={{ color: "#fff", margin: 0 }}>
          {partnerName} · {callStateLabel(state)}
          {state === "CONNECTED" ? ` · ${mm}:${ss}` : ""}
        </p>
        {state === "INCOMING_RINGING" ? (
          <div style={{ display: "flex", gap: "0.75rem" }}>
            <Button type="button" onClick={() => void controller.accept()} aria-label="Accept call">
              Accept
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => void controller.reject()}
              aria-label="Decline call"
            >
              Decline
            </Button>
          </div>
        ) : (
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
            <Button
              type="button"
              variant="ghost"
              aria-pressed={muted}
              onClick={() => {
                const next = !muted;
                setMuted(next);
                controller.setMuted(next);
              }}
            >
              {muted ? "Unmute" : "Mute"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              aria-pressed={!cameraOn}
              onClick={() => {
                const next = !cameraOn;
                setCameraOn(next);
                controller.setCameraEnabled(next);
              }}
            >
              {cameraOn ? "Camera off" : "Camera on"}
            </Button>
            <Button type="button" variant="danger" onClick={() => void controller.end()} aria-label="End call">
              End call
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
