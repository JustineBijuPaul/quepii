/**
 * Privacy-safe calling / TURN metrics (Module 68).
 * Never store credentials, SDP bodies, or crypto material.
 */

export type TurnMetric =
  | "credential_issued"
  | "credential_denied_auth"
  | "credential_denied_rate"
  | "credential_denied_config"
  | "stun_only";

const counters: Record<TurnMetric, number> = {
  credential_issued: 0,
  credential_denied_auth: 0,
  credential_denied_rate: 0,
  credential_denied_config: 0,
  stun_only: 0,
};

export function recordTurnMetric(metric: TurnMetric, n = 1) {
  counters[metric] += n;
}

export function turnMetricsSnapshot() {
  return { ...counters };
}
