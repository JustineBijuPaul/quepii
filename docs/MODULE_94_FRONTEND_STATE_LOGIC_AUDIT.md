# Module 94 — Frontend State & Logic Audit

## Status: PARTIAL

## Changes

- Web auth transitions enforced (`AUTH_TRANSITIONS`, `canTransitionAuth`)  
- Documented ownership + machines in `FRONTEND_STATE_MACHINE_MATRIX.md`  
- Existing call/ws/delivery machines retained + unit coverage  

## Tests

`apps/web/src/lib/auth-state.test.ts` — impossible transitions rejected.

## Remaining risks

- Not all screens use a single global store  
- Connection invite UI states still local  
