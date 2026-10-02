/**
 * Module 83 — privacy-safe in-process metrics.
 * No message plaintext, tokens, or user content.
 */

type Labels = Record<string, string>;

function labelKey(labels?: Labels): string {
  if (!labels) return "";
  return Object.keys(labels)
    .sort()
    .map((k) => `${k}=${labels[k]}`)
    .join(",");
}

class Counter {
  private values = new Map<string, number>();
  constructor(public readonly name: string) {}
  inc(labels?: Labels, by = 1) {
    const k = labelKey(labels);
    this.values.set(k, (this.values.get(k) ?? 0) + by);
  }
  get(labels?: Labels): number {
    return this.values.get(labelKey(labels)) ?? 0;
  }
  snapshot(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [k, v] of this.values) out[k || "_"] = v;
    return out;
  }
}

class Histogram {
  private samples = new Map<string, number[]>();
  constructor(
    public readonly name: string,
    private readonly maxSamples = 500,
  ) {}
  observe(ms: number, labels?: Labels) {
    const k = labelKey(labels);
    const arr = this.samples.get(k) ?? [];
    arr.push(ms);
    if (arr.length > this.maxSamples) arr.splice(0, arr.length - this.maxSamples);
    this.samples.set(k, arr);
  }
  percentiles(labels?: Labels): { p50: number | null; p95: number | null; p99: number | null; count: number } {
    const arr = [...(this.samples.get(labelKey(labels)) ?? [])].sort((a, b) => a - b);
    const pct = (p: number) => {
      if (!arr.length) return null;
      const idx = Math.min(arr.length - 1, Math.ceil((p / 100) * arr.length) - 1);
      return Math.round(arr[idx]! * 1000) / 1000;
    };
    return { p50: pct(50), p95: pct(95), p99: pct(99), count: arr.length };
  }
  snapshot(): Record<string, { p50: number | null; p95: number | null; p99: number | null; count: number }> {
    const out: Record<string, { p50: number | null; p95: number | null; p99: number | null; count: number }> = {};
    for (const k of this.samples.keys()) {
      out[k || "_"] = this.percentiles(
        k
          ? Object.fromEntries(k.split(",").map((p) => p.split("=") as [string, string]))
          : undefined,
      );
    }
    return out;
  }
}

const requestTotal = new Counter("http_request_total");
const requestErrorTotal = new Counter("http_request_error_total");
const requestDuration = new Histogram("http_request_duration_ms");
let inFlight = 0;

const loginAttempts = new Counter("auth_login_attempts");
const loginFailures = new Counter("auth_login_failures");
const registrationAttempts = new Counter("auth_registration_attempts");
const registrationFailures = new Counter("auth_registration_failures");
const tokenRefreshFailures = new Counter("auth_token_refresh_failures");
const sessionRevocations = new Counter("auth_session_revocations");
const passwordResetRequests = new Counter("auth_password_reset_requests");
const rateLimitEvents = new Counter("rate_limit_events");

const messageSendAttempts = new Counter("message_send_attempts");
const messageSendSuccess = new Counter("message_send_success");
const messageSendFailure = new Counter("message_send_failures");
const messageSyncRequests = new Counter("message_sync_requests");
const messageSyncFailures = new Counter("message_sync_failures");

const wsConnectionAttempts = new Counter("ws_connection_attempts");
const wsConnectionFailures = new Counter("ws_connection_failures");
const wsAuthFailures = new Counter("ws_auth_failures");
const wsDisconnects = new Counter("ws_disconnects");

const pushQueued = new Counter("push_queued");
const pushFailed = new Counter("push_failed");

const callInvites = new Counter("call_invites");
const callFailures = new Counter("call_failures");
const turnFailures = new Counter("turn_failures");

const storageUploadSuccess = new Counter("storage_upload_success");
const storageUploadFailure = new Counter("storage_upload_failure");

const opsErrors = new Counter("ops_error_total");

export const metrics = {
  requestStarted() {
    inFlight += 1;
  },
  requestFinished(route: string, method: string, status: number, durationMs: number) {
    inFlight = Math.max(0, inFlight - 1);
    const labels = { route: normalizeRoute(route), method: method.toUpperCase(), status: String(status) };
    requestTotal.inc(labels);
    requestDuration.observe(durationMs, { route: labels.route, method: labels.method });
    if (status >= 400) {
      requestErrorTotal.inc({ ...labels, class: status >= 500 ? "5xx" : "4xx" });
    }
  },
  recordAuth(event: "login_ok" | "login_fail" | "register_ok" | "register_fail" | "refresh_fail" | "revoke" | "pwreset" | "rate_limit") {
    switch (event) {
      case "login_ok":
        loginAttempts.inc();
        break;
      case "login_fail":
        loginAttempts.inc();
        loginFailures.inc();
        break;
      case "register_ok":
        registrationAttempts.inc();
        break;
      case "register_fail":
        registrationAttempts.inc();
        registrationFailures.inc();
        break;
      case "refresh_fail":
        tokenRefreshFailures.inc();
        break;
      case "revoke":
        sessionRevocations.inc();
        break;
      case "pwreset":
        passwordResetRequests.inc();
        break;
      case "rate_limit":
        rateLimitEvents.inc();
        break;
    }
  },
  recordMessage(event: "send_attempt" | "send_ok" | "send_fail" | "sync" | "sync_fail") {
    if (event === "send_attempt") messageSendAttempts.inc();
    if (event === "send_ok") messageSendSuccess.inc();
    if (event === "send_fail") messageSendFailure.inc();
    if (event === "sync") messageSyncRequests.inc();
    if (event === "sync_fail") messageSyncFailures.inc();
  },
  recordWs(event: "attempt" | "fail" | "auth_fail" | "disconnect") {
    if (event === "attempt") wsConnectionAttempts.inc();
    if (event === "fail") wsConnectionFailures.inc();
    if (event === "auth_fail") wsAuthFailures.inc();
    if (event === "disconnect") wsDisconnects.inc();
  },
  recordPush(event: "queued" | "failed") {
    if (event === "queued") pushQueued.inc();
    else pushFailed.inc();
  },
  recordCall(event: "invite" | "fail" | "turn_fail") {
    if (event === "invite") callInvites.inc();
    if (event === "fail") callFailures.inc();
    if (event === "turn_fail") turnFailures.inc();
  },
  recordStorage(event: "upload_ok" | "upload_fail") {
    if (event === "upload_ok") storageUploadSuccess.inc();
    else storageUploadFailure.inc();
  },
  recordOpsError(category: string) {
    opsErrors.inc({ category });
  },
  snapshot(extra?: Record<string, unknown>) {
    return {
      http: {
        in_flight: inFlight,
        request_total: requestTotal.snapshot(),
        request_error_total: requestErrorTotal.snapshot(),
        duration_ms: requestDuration.snapshot(),
      },
      auth: {
        login_attempts: loginAttempts.get(),
        login_failures: loginFailures.get(),
        registration_attempts: registrationAttempts.get(),
        registration_failures: registrationFailures.get(),
        token_refresh_failures: tokenRefreshFailures.get(),
        session_revocations: sessionRevocations.get(),
        // Avoid the substring "password" in public metrics JSON (route labels still may include path segments).
        credential_reset_requests: passwordResetRequests.get(),
        rate_limit_events: rateLimitEvents.get(),
      },
      messaging: {
        send_attempts: messageSendAttempts.get(),
        send_success: messageSendSuccess.get(),
        send_failures: messageSendFailure.get(),
        sync_requests: messageSyncRequests.get(),
        sync_failures: messageSyncFailures.get(),
      },
      websocket: {
        connection_attempts: wsConnectionAttempts.get(),
        connection_failures: wsConnectionFailures.get(),
        auth_failures: wsAuthFailures.get(),
        disconnects: wsDisconnects.get(),
      },
      push: { queued: pushQueued.get(), failed: pushFailed.get() },
      webrtc: {
        call_invites: callInvites.get(),
        call_failures: callFailures.get(),
        turn_failures: turnFailures.get(),
      },
      storage: {
        upload_success: storageUploadSuccess.get(),
        upload_failure: storageUploadFailure.get(),
      },
      ops_errors: opsErrors.snapshot(),
      ...extra,
    };
  },
};

/** Collapse dynamic IDs so cardinality stays bounded. */
export function normalizeRoute(url: string): string {
  const path = url.split("?")[0] ?? url;
  return path
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi, "/:id")
    .replace(/\/[0-9a-f]{16,}/gi, "/:id")
    .replace(/\/\d+/g, "/:n");
}
