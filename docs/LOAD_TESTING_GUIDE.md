# Quepii — Load Testing Guide (Module 87)

## Tools

| Tool | Path | Notes |
| ---- | ---- | ----- |
| Node driver | `scripts/load/auth-messaging.mjs` | Auth + metrics; profiles |
| k6 smoke | `scripts/load/k6-smoke.js` | Health/ready |
| Baseline | `scripts/perf/baseline.mjs` | Existing |

## Profiles

| Profile | Concurrency | Iterations |
| ------- | ----------- | ---------- |
| baseline | 5 | 20 |
| load | 20 | 40 |
| stress | 50 | 30 |
| spike | 80 | 15 |
| soak | 10 | 100 |
| recovery | 5 | 20 |

```bash
LOAD_PROFILE=baseline pnpm load:auth
# k6:
docker run --rm -e API_URL=http://host.docker.internal:3001 grafana/k6 run - < scripts/load/k6-smoke.js
```

## Safety

- Synthetic users only  
- Never production unless approved canary  
- No plaintext message assertions  
- Reports under `.perf/` (gitignored)  
- Classify results: OBSERVED / ESTIMATED / NOT TESTED  

## Example OBSERVED (local, 2026-10-02)

| Metric | Value |
| ------ | ----- |
| Profile | baseline |
| Samples | 300 |
| error_rate | 0 |
| p50_ms | ~161 |
| p95_ms | ~306 |
| p99_ms | ~326 |
| login 200 | 100 |

Do **not** claim production capacity from this run.
