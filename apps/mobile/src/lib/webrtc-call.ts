/**
 * Module 67 — Mobile WebRTC via react-native-webrtc (dev/production builds).
 * Signaling reuses existing call APIs. Media is DTLS/SRTP — not claimed as
 * application-layer E2EE beyond transport.
 */

import { api } from "./api";
import { type CallState, reduceCallState } from "./call-state";

type RnWebrtc = {
  RTCPeerConnection: new (config: { iceServers: unknown[] }) => {
    onicecandidate: ((ev: { candidate: { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null } | null }) => void) | null;
    ontrack: ((ev: { track: unknown; streams: Array<{ getTracks: () => unknown[] }> }) => void) | null;
    onconnectionstatechange: (() => void) | null;
    connectionState: string;
    remoteDescription: unknown;
    addTrack: (track: unknown, stream: unknown) => void;
    addIceCandidate: (c: unknown) => Promise<void>;
    setLocalDescription: (d: unknown) => Promise<void>;
    setRemoteDescription: (d: unknown) => Promise<void>;
    createOffer: () => Promise<{ sdp?: string; type: string }>;
    createAnswer: () => Promise<{ sdp?: string; type: string }>;
    close: () => void;
  };
  mediaDevices: {
    getUserMedia: (c: { audio: boolean; video: boolean | object }) => Promise<{
      getTracks: () => Array<{ stop: () => void; enabled: boolean }>;
      getAudioTracks: () => Array<{ enabled: boolean }>;
      getVideoTracks: () => Array<{ enabled: boolean }>;
    }>;
  };
  MediaStream: new (tracks?: unknown[]) => {
    addTrack: (t: unknown) => void;
    getTracks: () => Array<{ stop: () => void }>;
  };
};

async function loadWebrtc(): Promise<RnWebrtc | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("react-native-webrtc") as RnWebrtc;
  } catch {
    return null;
  }
}

export type MobileCallController = {
  getState: () => CallState;
  getCallId: () => string | null;
  getLocalStream: () => unknown;
  getRemoteStream: () => unknown;
  webrtcAvailable: () => boolean;
  onState: (cb: (s: CallState) => void) => () => void;
  startOutgoing: (callType: "audio" | "video", partnerDeviceId?: string | null) => Promise<void>;
  handleIncoming: (callId: string, callType: "audio" | "video") => void;
  accept: () => Promise<void>;
  reject: () => Promise<void>;
  end: () => Promise<void>;
  setMuted: (muted: boolean) => void;
  setCameraEnabled: (enabled: boolean) => void;
  handleSignal: (payload: Record<string, unknown>) => Promise<void>;
  dispose: () => void;
};

export function createMobileCallController(): MobileCallController {
  let state: CallState = "IDLE";
  let callId: string | null = null;
  let callType: "audio" | "video" = "audio";
  let pc: InstanceType<RnWebrtc["RTCPeerConnection"]> | null = null;
  let localStream: Awaited<ReturnType<RnWebrtc["mediaDevices"]["getUserMedia"]>> | null = null;
  let remoteStream: InstanceType<RnWebrtc["MediaStream"]> | null = null;
  let ringTimer: ReturnType<typeof setTimeout> | null = null;
  let webrtcMod: RnWebrtc | null = null;
  const listeners = new Set<(s: CallState) => void>();
  const pendingIce: unknown[] = [];

  function setState(next: CallState) {
    state = next;
    for (const l of listeners) l(state);
  }
  function apply(event: Parameters<typeof reduceCallState>[1]) {
    setState(reduceCallState(state, event));
  }
  function clearRing() {
    if (ringTimer) clearTimeout(ringTimer);
    ringTimer = null;
  }

  async function ensureMod() {
    if (!webrtcMod) webrtcMod = await loadWebrtc();
    return webrtcMod;
  }

  async function ensurePc() {
    const mod = await ensureMod();
    if (!mod) throw new Error("WebRTC is unavailable in this build.");
    if (pc) return pc;
    const turn = await api.getTurnCredentials();
    pc = new mod.RTCPeerConnection({
      iceServers: turn.servers.map((s) => ({
        urls: s.urls,
        username: s.username,
        credential: s.credential,
      })),
    });
    remoteStream = new mod.MediaStream();
    pc.ontrack = (ev) => {
      for (const track of ev.streams[0]?.getTracks() ?? [ev.track]) {
        remoteStream?.addTrack(track);
      }
    };
    pc.onicecandidate = (ev) => {
      if (!ev.candidate || !callId) return;
      void api
        .callIce(callId, {
          candidate: ev.candidate.candidate,
          sdp_mid: ev.candidate.sdpMid ?? undefined,
          sdp_m_line_index: ev.candidate.sdpMLineIndex ?? undefined,
        })
        .catch(() => undefined);
    };
    pc.onconnectionstatechange = () => {
      const st = pc?.connectionState;
      if (st === "connected") apply("connected");
      else if (st === "disconnected") {
        if (state === "CONNECTED") apply("ice_restart");
      } else if (st === "failed") apply("fail");
    };
    return pc;
  }

  async function acquireMedia(video: boolean) {
    const mod = await ensureMod();
    if (!mod) throw new Error("WebRTC is unavailable in this build.");
    localStream = await mod.mediaDevices.getUserMedia({
      audio: true,
      video: video ? { facingMode: "user" } : false,
    });
    const peer = await ensurePc();
    for (const track of localStream.getTracks()) {
      peer.addTrack(track, localStream);
    }
  }

  async function cleanup() {
    clearRing();
    localStream?.getTracks().forEach((t) => t.stop());
    localStream = null;
    remoteStream = null;
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      pc = null;
    }
    pendingIce.length = 0;
  }

  async function flushIce() {
    if (!pc?.remoteDescription) return;
    while (pendingIce.length) {
      const c = pendingIce.shift();
      try {
        await pc.addIceCandidate(c);
      } catch {
        /* ignore */
      }
    }
  }

  return {
    getState: () => state,
    getCallId: () => callId,
    getLocalStream: () => localStream,
    getRemoteStream: () => remoteStream,
    webrtcAvailable: () => Boolean(webrtcMod),
    onState: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    async startOutgoing(type, partnerDeviceId) {
      if (state !== "IDLE") return;
      callType = type;
      apply("start_outgoing");
      try {
        await ensureMod();
        await acquireMedia(type === "video");
        const created = await api.createCall({
          call_type: type,
          callee_device_id: partnerDeviceId ?? undefined,
        });
        callId = created.call_id;
        const peer = await ensurePc();
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        await api.callOffer(callId, offer.sdp ?? "");
        clearRing();
        ringTimer = setTimeout(() => {
          if (state === "OUTGOING_RINGING") {
            apply("timeout");
            void api.endCall(callId!).catch(() => undefined);
            void cleanup();
            callId = null;
          }
        }, 60_000);
      } catch {
        apply("fail");
        await cleanup();
        callId = null;
      }
    },

    handleIncoming(id, type) {
      if (state !== "IDLE") return;
      callId = id;
      callType = type;
      apply("incoming");
      clearRing();
      ringTimer = setTimeout(() => {
        if (state === "INCOMING_RINGING") {
          apply("timeout");
          void api.rejectCall(id).catch(() => undefined);
          callId = null;
        }
      }, 60_000);
    },

    async accept() {
      if (!callId || state !== "INCOMING_RINGING") return;
      apply("accept");
      try {
        await acquireMedia(callType === "video");
        const peer = await ensurePc();
        if (peer.remoteDescription) {
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          await api.callAnswer(callId, answer.sdp ?? "");
          await flushIce();
        }
      } catch {
        apply("fail");
        await cleanup();
      }
    },

    async reject() {
      if (!callId) return;
      apply("reject");
      try {
        await api.rejectCall(callId);
      } catch {
        /* ignore */
      }
      await cleanup();
      callId = null;
    },

    async end() {
      const id = callId;
      apply("end");
      if (id) {
        try {
          await api.endCall(id);
        } catch {
          /* ignore */
        }
      }
      await cleanup();
      callId = null;
    },

    setMuted(muted) {
      localStream?.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    },

    setCameraEnabled(enabled) {
      localStream?.getVideoTracks().forEach((t) => {
        t.enabled = enabled;
      });
    },

    async handleSignal(payload) {
      const action = String(payload.action ?? "");
      const id = String(payload.call_id ?? "");
      if (!id) return;

      if (action === "incoming") {
        this.handleIncoming(id, payload.call_type === "video" ? "video" : "audio");
        return;
      }
      if (action === "reject") {
        apply("reject");
        await cleanup();
        callId = null;
        return;
      }
      if (action === "end" || action === "cancel") {
        apply(action === "cancel" ? "cancel" : "end");
        await cleanup();
        callId = null;
        return;
      }
      if (action === "offer" && typeof payload.sdp === "string") {
        callId = id;
        if (state === "IDLE") apply("incoming");
        const peer = await ensurePc();
        await peer.setRemoteDescription({ type: "offer", sdp: payload.sdp });
        await flushIce();
        if (state === "CONNECTING" && localStream) {
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          await api.callAnswer(id, answer.sdp ?? "");
        }
        return;
      }
      if (action === "answer" && typeof payload.sdp === "string") {
        const peer = await ensurePc();
        await peer.setRemoteDescription({ type: "answer", sdp: payload.sdp });
        await flushIce();
        clearRing();
        apply("accept");
        return;
      }
      if (action === "ice" && typeof payload.candidate === "string") {
        const init = {
          candidate: payload.candidate,
          sdpMid: typeof payload.sdp_mid === "string" ? payload.sdp_mid : undefined,
          sdpMLineIndex:
            typeof payload.sdp_m_line_index === "number" ? payload.sdp_m_line_index : undefined,
        };
        if (!pc?.remoteDescription) {
          pendingIce.push(init);
          return;
        }
        try {
          await pc.addIceCandidate(init);
        } catch {
          /* ignore */
        }
      }
    },

    dispose() {
      void cleanup();
      listeners.clear();
      callId = null;
      setState("IDLE");
    },
  };
}
