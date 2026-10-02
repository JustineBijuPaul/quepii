# Cross-Platform Regression Matrix

| Test | Platform | Environment | Result | Evidence | Failure | Severity | Owner | Status |
| ---- | -------- | ----------- | ------ | -------- | ------- | -------- | ----- | ------ |
| Couple isolation A/B vs C | API | local | PASS | `tests/regression/modules-98-100.test.ts` | — | P0 | platform | IMPLEMENTED |
| Unauth fail-closed | API | local | PASS | same | — | P0 | platform | IMPLEMENTED |
| E2EE sentinel suite | API | local | PASS 71/71 | `test:security` | — | P0 | security | IMPLEMENTED |
| User journeys | API | local | PASS 9/9 | `test:e2e` | — | P1 | qa | IMPLEMENTED |
| Contracts | API↔clients | local | PASS 6/6 | `test:contract` | — | P1 | platform | IMPLEMENTED |
| Crypto seal/media roundtrip | shared lib | local | PASS 14/14 | `@quepii/crypto` | — | P0 | crypto | IMPLEMENTED |
| Web auth/outbox/WS unit | Web | local | PASS 29/29 | `@quepii/web` test | — | P1 | web | IMPLEMENTED |
| Web prod build | Web | local | PASS | `acceptance:web` | — | P1 | web | IMPLEMENTED |
| Android device journey | Android | device | — | — | no device | P1 | mobile | NOT VERIFIED |
| iOS device journey | iOS | device | — | — | no device | P1 | mobile | NOT VERIFIED |
| Web browser matrix | Web | browsers | — | — | no farm | P2 | web | NOT VERIFIED |
| Push provider delivery | all | prod/staging | — | outbox only | no credentials | P1 | infra | NOT VERIFIED |
| Call media exchange | all | WebRTC | — | signaling/TURN only | no media proof | P1 | realtime | NOT VERIFIED |
| Offline browser flush | Web | browser | — | unit only | manual | P1 | web | NOT VERIFIED |
| Visual snapshots | Web/mobile | CI | — | — | no infra | P3 | qa | DEFERRED |
