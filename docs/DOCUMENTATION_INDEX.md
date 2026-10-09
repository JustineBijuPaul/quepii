# Quepii — Documentation Index

**Title:** Documentation index  
**Purpose:** Navigate architecture, security, operations, and product docs that match the repository.  
**Scope:** All normative and implementation docs under `docs/` and root specs.  
**Last reviewed:** 2026-10-09

## Current status

| Document | Notes |
| -------- | ----- |
| [PRODUCTION_READINESS_MASTER_AUDIT.md](./PRODUCTION_READINESS_MASTER_AUDIT.md) | **Current go-live verdict (2026-10-09): full production NOT READY** |
| [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) | Living module notes; verdict follows the master audit |

Older audits (`FINAL_AUDIT_REPORT.md`, `MODULE_100_FINAL_PRODUCTION_AUDIT.md`, `PRODUCTION_READINESS_ASSESSMENT.md`, root `PRODUCTION_READINESS_REPORT.md`) keep their original dates and test counts. They are not the current verdict.  
**Source of truth:** this file + linked documents  
**Implementation status:** Living index — update when docs are added  
**Known limitations:** Some OCI/IaC details remain UNKNOWN pending committed Terraform.

---

## Architecture

| Document | Notes |
| -------- | ----- |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System overview |
| [PRODUCT_SPEC.md](./PRODUCT_SPEC.md) | Product invariants (couples-only) |
| [DATABASE_SPEC.md](./DATABASE_SPEC.md) | Schema & constraints |
| [REALTIME_ARCHITECTURE.md](./REALTIME_ARCHITECTURE.md) | WebSocket / presence |
| [CALLING_ARCHITECTURE.md](./CALLING_ARCHITECTURE.md) | WebRTC signaling |
| [PRESENCE_ARCHITECTURE.md](./PRESENCE_ARCHITECTURE.md) | Presence / typing |
| [LOCAL_STORAGE_ARCHITECTURE.md](./LOCAL_STORAGE_ARCHITECTURE.md) | Client storage |

## Development

| Document | Notes |
| -------- | ----- |
| [../README.md](../README.md) | Onboarding, commands |
| [DEVELOPMENT.md](./DEVELOPMENT.md) | Local workflow |
| [OPEN_DECISIONS.md](./OPEN_DECISIONS.md) | Unresolved product/tech decisions |
| [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) | Module status matrix |

## API

| Document | Notes |
| -------- | ----- |
| [API_SPEC.md](./API_SPEC.md) | Normative API |
| [API_SECURITY.md](./API_SECURITY.md) | Authz, RL, headers |

## Database

| Document | Notes |
| -------- | ----- |
| [DATABASE_SPEC.md](./DATABASE_SPEC.md) | Schema |
| `database/migrations/` | Applied migrations (incl. `004_modules_36_admin`) |

## Cryptography

| Document | Notes |
| -------- | ----- |
| [CRYPTOGRAPHY_SPEC.md](./CRYPTOGRAPHY_SPEC.md) | Identity / sessions / seals |
| [DEVICE_MODEL.md](./DEVICE_MODEL.md) | Device keys & revocation |

## Security

| Document | Notes |
| -------- | ----- |
| [SECURITY_MODEL.md](./SECURITY_MODEL.md) | Trust boundaries |
| [THREAT_MODEL.md](./THREAT_MODEL.md) | Threats |
| [THREAT_IMPLEMENTATION_MATRIX.md](./THREAT_IMPLEMENTATION_MATRIX.md) | Threat ↔ mitigation |
| [SECURITY_IMPLEMENTATION_MATRIX.md](./SECURITY_IMPLEMENTATION_MATRIX.md) | Control inventory |
| [BACKEND_SECURITY.md](./BACKEND_SECURITY.md) | Server hardening |
| [STORAGE_SECURITY.md](./STORAGE_SECURITY.md) | Object storage |
| [WEB_SECURITY.md](./WEB_SECURITY.md) | Browser client |
| [MOBILE_SECURITY.md](./MOBILE_SECURITY.md) | Mobile client |
| [DATA_CLASSIFICATION.md](./DATA_CLASSIFICATION.md) | Data classes |
| [PRIVACY_MODEL.md](./PRIVACY_MODEL.md) / [PRIVACY_ARCHITECTURE.md](./PRIVACY_ARCHITECTURE.md) | Privacy |
| [SECURITY_VALIDATION_REPORT.md](./SECURITY_VALIDATION_REPORT.md) | Module 40 adversarial validation |
| [FINAL_AUDIT_REPORT.md](./FINAL_AUDIT_REPORT.md) | Module 42 final audit |
| [COMPREHENSIVE_IMPLEMENTATION_STATUS.md](./COMPREHENSIVE_IMPLEMENTATION_STATUS.md) | Full 01–42 evidence audit (2026-10-02) |
| [FEATURE_LEVEL_IMPLEMENTATION_STATUS.md](./FEATURE_LEVEL_IMPLEMENTATION_STATUS.md) | Feature-level gap matrix (2026-10-02) |
| [PRODUCTION_ENV_INVENTORY.md](./PRODUCTION_ENV_INVENTORY.md) | Env var inventory |
| [INCIDENT_RESPONSE_RUNBOOK.md](./INCIDENT_RESPONSE_RUNBOOK.md) | IR playbooks |
| [RELEASE_GO_LIVE_CHECKLIST.md](./RELEASE_GO_LIVE_CHECKLIST.md) | Go-live gate |

## Web / Mobile / UX

| Document | Notes |
| -------- | ----- |
| [UX_UI_COMPLETION.md](./UX_UI_COMPLETION.md) | Module 37 |
| [ACCESSIBILITY.md](./ACCESSIBILITY.md) | Module 38 |
| [ANDROID_RELEASE.md](./ANDROID_RELEASE.md) | Android release notes |

## Operations / Infrastructure

| Document | Notes |
| -------- | ----- |
| [ADMIN_OPERATIONS.md](./ADMIN_OPERATIONS.md) | Module 36 admin |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | Deploy |
| [OCI_INFRASTRUCTURE.md](./OCI_INFRASTRUCTURE.md) | OCI |
| [OCI_DEPLOY.md](./OCI_DEPLOY.md) | Deploy to dedicated `quepii` VM |
| [DISASTER_RECOVERY_RUNBOOK.md](./DISASTER_RECOVERY_RUNBOOK.md) | Backup/restore |
| [OBSERVABILITY_AUDIT.md](./OBSERVABILITY_AUDIT.md) | Logs/metrics |
| [BACKGROUND_JOBS.md](./BACKGROUND_JOBS.md) | Worker |
| [PERFORMANCE_RELIABILITY.md](./PERFORMANCE_RELIABILITY.md) | Perf |

## CI/CD / Testing

| Document | Notes |
| -------- | ----- |
| [CI_CD_SECURITY.md](./CI_CD_SECURITY.md) | Pipeline security |
| [TESTING.md](./TESTING.md) / [TESTING_STRATEGY.md](./TESTING_STRATEGY.md) | Test strategy |

## Module reports

| Document | Modules |
| -------- | ------- |
| [MODULES_06_10.md](./MODULES_06_10.md) | 06–10 |
| [MODULES_11_15.md](./MODULES_11_15.md) | 11–15 |
| [MODULES_16_20.md](./MODULES_16_20.md) | 16–20 |
| [MODULES_21_25.md](./MODULES_21_25.md) | 21–25 |
| [MODULES_26_30_IMPLEMENTATION_REPORT.md](./MODULES_26_30_IMPLEMENTATION_REPORT.md) | 26–30 |
| [MODULES_31_35_IMPLEMENTATION_REPORT.md](./MODULES_31_35_IMPLEMENTATION_REPORT.md) | 31–35 |
| [MODULES_36_40_IMPLEMENTATION_REPORT.md](./MODULES_36_40_IMPLEMENTATION_REPORT.md) | 36–40 |
| [MODULES_41_42_IMPLEMENTATION_REPORT.md](./MODULES_41_42_IMPLEMENTATION_REPORT.md) | 41–42 |
| [MODULES_43_47_IMPLEMENTATION_REPORT.md](./MODULES_43_47_IMPLEMENTATION_REPORT.md) | 43–47 reliability |
| [MODULE_43_OFFLINE_RELIABILITY.md](./MODULE_43_OFFLINE_RELIABILITY.md) | Offline outbox |
| [MODULE_44_E2EE_SESSION_STORAGE.md](./MODULE_44_E2EE_SESSION_STORAGE.md) | Durable sessions |
| [MODULE_45_MESSAGE_SYNCHRONIZATION.md](./MODULE_45_MESSAGE_SYNCHRONIZATION.md) | Sync / recovery |
| [MODULE_46_LOCAL_STORAGE_SECURITY.md](./MODULE_46_LOCAL_STORAGE_SECURITY.md) | Storage lifecycle |
| [MODULE_47_FAILURE_STATE_UX.md](./MODULE_47_FAILURE_STATE_UX.md) | Failure UX |
| [MODULES_48_52_IMPLEMENTATION_REPORT.md](./MODULES_48_52_IMPLEMENTATION_REPORT.md) | 48–52 mobile journeys |
| [MODULE_48_MOBILE_AUTH_ONBOARDING.md](./MODULE_48_MOBILE_AUTH_ONBOARDING.md) | Mobile auth |
| [MODULE_49_MOBILE_COUPLE_CONNECTION.md](./MODULE_49_MOBILE_COUPLE_CONNECTION.md) | Mobile connect |
| [MODULE_50_MOBILE_CHAT.md](./MODULE_50_MOBILE_CHAT.md) | Mobile chat |
| [MODULE_51_MOBILE_MEDIA.md](./MODULE_51_MOBILE_MEDIA.md) | Mobile media |
| [MODULE_52_MOBILE_VOICE_NOTES.md](./MODULE_52_MOBILE_VOICE_NOTES.md) | Mobile voice |
| [MODULES_53_57_IMPLEMENTATION_REPORT.md](./MODULES_53_57_IMPLEMENTATION_REPORT.md) | 53–57 stickers/snaps/push/lock/shield |
| [MODULE_53_MOBILE_STICKERS_REACTIONS.md](./MODULE_53_MOBILE_STICKERS_REACTIONS.md) | Mobile stickers & reactions |
| [MODULE_54_MOBILE_SNAPS.md](./MODULE_54_MOBILE_SNAPS.md) | Mobile snaps |
| [MODULE_55_MOBILE_NOTIFICATIONS.md](./MODULE_55_MOBILE_NOTIFICATIONS.md) | Mobile notifications |
| [MODULE_56_MOBILE_APP_LOCK_BIOMETRICS.md](./MODULE_56_MOBILE_APP_LOCK_BIOMETRICS.md) | App lock & biometrics |
| [MODULE_57_MOBILE_PRIVACY_SHIELD.md](./MODULE_57_MOBILE_PRIVACY_SHIELD.md) | Privacy shield |
| [MODULES_58_62_IMPLEMENTATION_REPORT.md](./MODULES_58_62_IMPLEMENTATION_REPORT.md) | 58–62 devices/security/web |
| [MODULE_58_MOBILE_DEVICE_MANAGEMENT.md](./MODULE_58_MOBILE_DEVICE_MANAGEMENT.md) | Mobile device management |
| [MODULE_59_MOBILE_SECURITY_HARDENING.md](./MODULE_59_MOBILE_SECURITY_HARDENING.md) | Mobile security hardening |
| [MODULE_60_WEB_AUTHENTICATION_SESSION.md](./MODULE_60_WEB_AUTHENTICATION_SESSION.md) | Web auth & session |
| [MODULE_61_WEB_COUPLE_CONNECTION.md](./MODULE_61_WEB_COUPLE_CONNECTION.md) | Web couple connection |
| [MODULE_62_WEB_CHAT.md](./MODULE_62_WEB_CHAT.md) | Web chat completion |
| [MODULES_63_67_IMPLEMENTATION_REPORT.md](./MODULES_63_67_IMPLEMENTATION_REPORT.md) | 63–67 media/privacy/realtime/push/WebRTC |
| [MODULE_63_WEB_MEDIA_VOICE.md](./MODULE_63_WEB_MEDIA_VOICE.md) | Web media & voice |
| [MODULE_64_WEB_PRIVACY_SECURITY.md](./MODULE_64_WEB_PRIVACY_SECURITY.md) | Web privacy & security |
| [MODULE_65_REALTIME_INFRASTRUCTURE.md](./MODULE_65_REALTIME_INFRASTRUCTURE.md) | Realtime infrastructure |
| [MODULE_66_PUSH_WORKER_PROVIDERS.md](./MODULE_66_PUSH_WORKER_PROVIDERS.md) | Push worker & providers |
| [MODULE_67_WEBRTC_CALLING.md](./MODULE_67_WEBRTC_CALLING.md) | WebRTC calling |

## Incident / Troubleshooting

| Document | Notes |
| -------- | ----- |
| [DISASTER_RECOVERY_RUNBOOK.md](./DISASTER_RECOVERY_RUNBOOK.md) | Restore drills |
| [ADMIN_OPERATIONS.md](./ADMIN_OPERATIONS.md) | Maintenance, suspend, revoke |

## Documentation quality bar

Major docs should include: title, purpose, scope, last reviewed, source of truth, implementation status, known limitations. Avoid absolute claims (“unhackable”, “100% secure”).
