# Quepii — Observability SLIs / SLOs (Module 83)

**Environment assumptions:** single-region compose or small OCI VM; couple-scale product (not hyperscale). Targets are engineering goals, not contractual SLAs.

| SLI | Measurement | SLO (target) | Window |
| --- | ----------- | ------------ | ------ |
| API availability | `/v1/ready` success ratio | ≥ 99.5% | 30 days |
| API latency | HTTP p95 excluding media upload | ≤ 500 ms (local OBSERVED often lower) | 7 days |
| Message API success | `message_send_success / attempts` | ≥ 99% | 7 days |
| WebSocket availability | auth success / attempts (process-local) | ≥ 99% | 7 days |
| Push processing | worker sent / queued (excl. invalid tokens) | ≥ 95% | 7 days |
| Background jobs | completed / (completed+dead_letter) | ≥ 99% | 7 days |
| Backup success | successful daily backup + verify | ≥ 99% days | 30 days |
| Restore success | last restore drill `RESTORE_OK` | 100% of scheduled drills | quarterly |
| Database availability | PG check in readiness | ≥ 99.5% | 30 days |

## Privacy

SLIs use counters and latencies only. No message bodies, keys, or tokens.
