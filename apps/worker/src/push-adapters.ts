/**
 * Module 66 — Push provider adapters (FCM / APNs / Web Push).
 * Credentials stay server-side via env. Never log tokens or plaintext bodies.
 */

export type PushDeliveryResult =
  | { ok: true; provider: string }
  | { ok: false; provider: string; permanent: boolean; reason: string };

export type PushJob = {
  provider: string;
  token: string;
  token_fp?: string;
  payload: {
    type?: string;
    title?: string;
    body?: string;
    conversation_id?: string;
    message_id?: string;
    call_id?: string;
    event_id?: string;
  };
  attempts?: number;
};

function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : undefined;
}

/** Legacy FCM HTTP API — used when FCM_SERVER_KEY is set. */
export async function sendFcm(job: PushJob): Promise<PushDeliveryResult> {
  const key = env("FCM_SERVER_KEY");
  if (!key) {
    return { ok: false, provider: "fcm", permanent: false, reason: "FCM_NOT_CONFIGURED" };
  }
  const data: Record<string, string> = {
    type: String(job.payload.type ?? "NEW_MESSAGE"),
  };
  if (job.payload.conversation_id) data.conversation_id = job.payload.conversation_id;
  if (job.payload.message_id) data.message_id = job.payload.message_id;
  if (job.payload.call_id) data.call_id = job.payload.call_id;
  if (job.payload.event_id) data.event_id = job.payload.event_id;

  const res = await fetch("https://fcm.googleapis.com/fcm/send", {
    method: "POST",
    headers: {
      Authorization: `key=${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: job.token,
      priority: "high",
      notification:
        job.payload.title || job.payload.body
          ? { title: job.payload.title ?? "Quepii", body: job.payload.body ?? "New activity" }
          : undefined,
      data,
    }),
  });

  if (res.status === 200) {
    const body = (await res.json().catch(() => ({}))) as {
      success?: number;
      failure?: number;
      results?: Array<{ error?: string }>;
    };
    const err = body.results?.[0]?.error;
    if (err === "NotRegistered" || err === "InvalidRegistration") {
      return { ok: false, provider: "fcm", permanent: true, reason: err };
    }
    if (body.failure && body.failure > 0 && err) {
      return { ok: false, provider: "fcm", permanent: false, reason: err };
    }
    return { ok: true, provider: "fcm" };
  }
  if (res.status === 400 || res.status === 404) {
    return { ok: false, provider: "fcm", permanent: true, reason: `HTTP_${res.status}` };
  }
  return { ok: false, provider: "fcm", permanent: false, reason: `HTTP_${res.status}` };
}

/**
 * APNs — requires APNS_AUTH_TOKEN (pre-minted bearer) + APNS_HOST.
 * Full JWT minting from .p8 is ops-side; adapter sends when token present.
 */
export async function sendApns(job: PushJob): Promise<PushDeliveryResult> {
  const auth = env("APNS_AUTH_TOKEN");
  const host = env("APNS_HOST") ?? "api.push.apple.com";
  const topic = env("APNS_TOPIC") ?? "com.quepii.app";
  if (!auth) {
    return { ok: false, provider: "apns", permanent: false, reason: "APNS_NOT_CONFIGURED" };
  }
  const res = await fetch(`https://${host}/3/device/${job.token}`, {
    method: "POST",
    headers: {
      authorization: `bearer ${auth}`,
      "apns-topic": topic,
      "apns-push-type": "alert",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      aps: {
        alert:
          job.payload.title || job.payload.body
            ? { title: job.payload.title ?? "Quepii", body: job.payload.body ?? "New activity" }
            : undefined,
        sound: "default",
      },
      type: job.payload.type,
      conversation_id: job.payload.conversation_id,
      message_id: job.payload.message_id,
      call_id: job.payload.call_id,
      event_id: job.payload.event_id,
    }),
  });
  if (res.status === 200) return { ok: true, provider: "apns" };
  if (res.status === 410 || res.status === 400) {
    return { ok: false, provider: "apns", permanent: true, reason: `HTTP_${res.status}` };
  }
  return { ok: false, provider: "apns", permanent: false, reason: `HTTP_${res.status}` };
}

/**
 * Web Push — requires WEB_PUSH_ENDPOINT-style token as full subscription JSON string
 * and VAPID keys. Minimal RFC8291-style send is delegated to fetch when
 * WEB_PUSH_GATEWAY_URL is set (ops gateway); otherwise marks not configured.
 */
export async function sendWebPush(job: PushJob): Promise<PushDeliveryResult> {
  const gateway = env("WEB_PUSH_GATEWAY_URL");
  const vapidPublic = env("VAPID_PUBLIC_KEY");
  if (!gateway || !vapidPublic) {
    return { ok: false, provider: "webpush", permanent: false, reason: "WEBPUSH_NOT_CONFIGURED" };
  }
  const res = await fetch(gateway, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      subscription: job.token,
      payload: {
        type: job.payload.type,
        title: job.payload.title,
        body: job.payload.body,
        conversation_id: job.payload.conversation_id,
        message_id: job.payload.message_id,
        call_id: job.payload.call_id,
        event_id: job.payload.event_id,
      },
      vapid_public_key: vapidPublic,
    }),
  });
  if (res.ok) return { ok: true, provider: "webpush" };
  if (res.status === 404 || res.status === 410) {
    return { ok: false, provider: "webpush", permanent: true, reason: `HTTP_${res.status}` };
  }
  return { ok: false, provider: "webpush", permanent: false, reason: `HTTP_${res.status}` };
}

const ALLOWED_BODIES = new Set([
  "New message",
  "New voice message",
  "New snap",
  "Incoming call",
  "New activity",
]);

/** Drop anything that is not one of the privacy-safe labels. */
export function sanitizePushBody(body: string | undefined): string {
  if (body && ALLOWED_BODIES.has(body)) return body;
  return "New activity";
}

/** Map stored provider names and Expo tokens onto one adapter. */
export function resolvePushProvider(provider: string, token: string): string {
  if (token.startsWith("ExponentPushToken")) return "expo";
  const name = provider.toLowerCase();
  if (name === "web_push" || name === "webpush" || name === "web") return "webpush";
  if (name === "apns" || name === "ios") return "apns";
  if (name === "expo") return "expo";
  return "fcm";
}

export async function deliverPush(job: PushJob): Promise<PushDeliveryResult> {
  const provider = resolvePushProvider(job.provider || "fcm", job.token || "");
  if (!job.token) {
    return { ok: false, provider, permanent: true, reason: "MISSING_TOKEN" };
  }
  const safeJob: PushJob = {
    ...job,
    payload: { ...job.payload, body: sanitizePushBody(job.payload.body), title: "Quepii" },
  };
  if (provider === "apns") return sendApns(safeJob);
  if (provider === "webpush") return sendWebPush(safeJob);
  if (provider === "expo") return sendExpo(safeJob);
  return sendFcm(safeJob);
}

async function sendExpo(job: PushJob): Promise<PushDeliveryResult> {
  const res = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      to: job.token,
      title: job.payload.title ?? "Quepii",
      body: job.payload.body ?? "New activity",
      data: {
        type: job.payload.type,
        conversation_id: job.payload.conversation_id,
        message_id: job.payload.message_id,
        call_id: job.payload.call_id,
        event_id: job.payload.event_id,
      },
    }),
  });
  if (!res.ok) {
    return { ok: false, provider: "expo", permanent: res.status === 400, reason: `HTTP_${res.status}` };
  }
  const body = (await res.json().catch(() => ({}))) as {
    data?: { status?: string; details?: { error?: string } };
  };
  if (body.data?.status === "error") {
    const err = body.data.details?.error ?? "EXPO_ERROR";
    const permanent = err === "DeviceNotRegistered";
    return { ok: false, provider: "expo", permanent, reason: err };
  }
  return { ok: true, provider: "expo" };
}

export function pushRetryDelaySeconds(attempts: number, jitter = Math.random()): number {
  const a = Math.max(1, Math.min(attempts, 8));
  return Math.min(300, 2 ** a + Math.floor(jitter * 5));
}
