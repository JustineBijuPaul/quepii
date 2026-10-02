/**
 * Module 67 — WebRTC peer connection lifecycle for web.
 * Signaling uses existing call APIs; media is DTLS-encrypted by WebRTC.
 * Application-layer call E2EE beyond DTLS is not claimed here (see MODULE_67 docs).
 */

import { api } from "./api";
import { type CallState, reduceCallState } from "./call-state";

export type CallController = {
  getState: () => CallState;
  getCallId: () => string | null;
  getLocalStream: () => MediaStream | null;
  getRemoteStream: () => MediaStream | null;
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

function iceServersFromTurn(servers: Array<{ urls: string[]; username?: string; credential?: string }>) {
  return servers.map((s) => ({
    urls: s.urls,
    username: s.username,
    credential: s.credential,
  }));
}

export function createCallController(): CallController {
  let state: CallState = "IDLE";
  let callId: string | null = null;
  let callType: "audio" | "video" = "audio";
  let pc: RTCPeerConnection | null = null;
  let localStream: MediaStream | null = null;
  let remoteStream: MediaStream | null = null;
  let ringTimer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<(s: CallState) => void>();
  const pendingRemoteIce: RTCIceCandidateInit[] = [];

  function setState(next: CallState) {
    state = next;
    for (const l of listeners) l(state);
  }

  function apply(event: Parameters<typeof reduceCallState>[1]) {
    setState(reduceCallState(state, event));
  }

  function clearRingTimer() {
    if (ringTimer) {
      clearTimeout(ringTimer);
      ringTimer = null;
    }
  }

  async function ensurePc() {
    if (pc) return pc;
    const turn = await api.getTurnCredentials();
    pc = new RTCPeerConnection({ iceServers: iceServersFromTurn(turn.servers) });
    remoteStream = new MediaStream();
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
      else if (st === "disconnected" || st === "connecting") {
        if (state === "CONNECTED") apply("ice_restart");
      } else if (st === "failed") apply("fail");
      else if (st === "closed" && state === "CONNECTED") apply("end");
    };
    return pc;
  }

  async function acquireMedia(video: boolean) {
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: video ? { facingMode: "user" } : false,
    });
    const peer = await ensurePc();
    for (const track of localStream.getTracks()) {
      peer.addTrack(track, localStream);
    }
  }

  async function cleanupMedia() {
    clearRingTimer();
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
    pendingRemoteIce.length = 0;
  }

  async function flushPendingIce() {
    if (!pc) return;
    while (pendingRemoteIce.length) {
      const c = pendingRemoteIce.shift()!;
      try {
        await pc.addIceCandidate(c);
      } catch {
        /* ignore stale */
      }
    }
  }

  return {
    getState: () => state,
    getCallId: () => callId,
    getLocalStream: () => localStream,
    getRemoteStream: () => remoteStream,
    onState: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    async startOutgoing(type, partnerDeviceId) {
      if (state !== "IDLE") return;
      callType = type;
      apply("start_outgoing");
      try {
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
        clearRingTimer();
        ringTimer = setTimeout(() => {
          if (state === "OUTGOING_RINGING") {
            apply("timeout");
            void api.endCall(callId!).catch(() => undefined);
            void cleanupMedia();
            callId = null;
          }
        }, 60_000);
      } catch {
        apply("fail");
        await cleanupMedia();
        callId = null;
      }
    },

    handleIncoming(id, type) {
      if (state !== "IDLE") return;
      callId = id;
      callType = type;
      apply("incoming");
      clearRingTimer();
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
        // Wait for remote offer via handleSignal; if already have remote desc, create answer
        const peer = await ensurePc();
        if (peer.remoteDescription) {
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          await api.callAnswer(callId, answer.sdp ?? "");
          await flushPendingIce();
        }
      } catch {
        apply("fail");
        await cleanupMedia();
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
      await cleanupMedia();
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
      await cleanupMedia();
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
        await cleanupMedia();
        callId = null;
        return;
      }
      if (action === "end" || action === "cancel") {
        apply(action === "cancel" ? "cancel" : "end");
        await cleanupMedia();
        callId = null;
        return;
      }

      if (action === "offer" && typeof payload.sdp === "string") {
        callId = id;
        if (state === "IDLE") apply("incoming");
        const peer = await ensurePc();
        await peer.setRemoteDescription({ type: "offer", sdp: payload.sdp });
        await flushPendingIce();
        if (state === "CONNECTING" || state === "INCOMING_RINGING") {
          // If user already accepted (CONNECTING) or auto-answer after accept path
          if (state === "CONNECTING" && localStream) {
            const answer = await peer.createAnswer();
            await peer.setLocalDescription(answer);
            await api.callAnswer(id, answer.sdp ?? "");
          }
        }
        return;
      }

      if (action === "answer" && typeof payload.sdp === "string") {
        const peer = await ensurePc();
        await peer.setRemoteDescription({ type: "answer", sdp: payload.sdp });
        await flushPendingIce();
        clearRingTimer();
        apply("accept");
        return;
      }

      if (action === "ice" && typeof payload.candidate === "string") {
        const init: RTCIceCandidateInit = {
          candidate: payload.candidate,
          sdpMid: typeof payload.sdp_mid === "string" ? payload.sdp_mid : undefined,
          sdpMLineIndex:
            typeof payload.sdp_m_line_index === "number" ? payload.sdp_m_line_index : undefined,
        };
        if (!pc || !pc.remoteDescription) {
          pendingRemoteIce.push(init);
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
      void cleanupMedia();
      listeners.clear();
      callId = null;
      setState("IDLE");
    },
  };
}
