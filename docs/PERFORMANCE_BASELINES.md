# Quepii — Performance Baselines (Modules 88–89)

## How to measure

```bash
pnpm perf:baseline          # API health/ready/metrics latencies
pnpm perf:client-budgets    # Client budgets + optional .next size
LOAD_PROFILE=baseline pnpm load:auth
```

Never invent Core Web Vitals or FPS numbers without tooling output.

## Budgets (declared)

| Metric | Soft | Hard | Status |
| ------ | ---- | ---- | ------ |
| API `/v1/ready` p95 | 200 ms | 500 ms | Measure via baseline |
| Web chat DOM window | 120 messages | — | CODE IMPLEMENTED |
| Mobile FlatList initialNumToRender | 16 | — | CODE IMPLEMENTED |
| Mobile FlatList windowSize | 7 | — | CODE IMPLEMENTED |
| Web first-load JS | 450 KB | 900 KB | NOT_TESTED until Next build artifact |

## Observed (local, this pass)

| Metric | Value | Classification |
| ------ | ----- | -------------- |
| Web `.next/static` size | not built | NOT_TESTED |
| Mobile FPS / memory instruments | — | NOT_TESTED (device) |
| LCP / INP / CLS | — | NOT_TESTED (Lighthouse) |
| Load baseline auth (Module 87) | p95≈306 ms | OBSERVED (API) |

## Optimizations applied

1. Debounced WS → sync (web + mobile, 400 ms)  
2. Web chat viewport height (flex, not 280px)  
3. Web render window (last 120 non-reaction messages)  
4. Mobile FlatList windowing props  
5. Shared tokens package (no runtime perf impact)  
