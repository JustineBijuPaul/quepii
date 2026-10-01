export type AdminRole =
  | "super_admin"
  | "security_admin"
  | "operations_admin"
  | "support_admin"
  | "read_only_admin";

/** Fine-grained permissions — never grant plaintext content access. */
export type AdminPermission =
  | "ops:read"
  | "flags:read"
  | "flags:write"
  | "maintenance:write"
  | "security:read"
  | "account:read"
  | "account:write"
  | "device:read"
  | "device:write"
  | "session:write"
  | "jobs:read"
  | "audit:read"
  | "admin:manage";

const ROLE_PERMS: Record<AdminRole, AdminPermission[] | ["*"]> = {
  super_admin: ["*"],
  security_admin: [
    "security:read",
    "account:read",
    "account:write",
    "device:read",
    "device:write",
    "session:write",
    "audit:read",
    "ops:read",
  ],
  operations_admin: [
    "ops:read",
    "jobs:read",
    "flags:read",
    "flags:write",
    "maintenance:write",
    "audit:read",
  ],
  support_admin: ["account:read", "device:read", "security:read", "ops:read", "audit:read"],
  read_only_admin: [
    "ops:read",
    "flags:read",
    "security:read",
    "account:read",
    "device:read",
    "jobs:read",
    "audit:read",
  ],
};

export function roleHasPermission(role: AdminRole, permission: AdminPermission): boolean {
  const perms = ROLE_PERMS[role];
  if (!perms) return false;
  if (perms[0] === "*") return true;
  return (perms as AdminPermission[]).includes(permission);
}

/** Mutations that require recent password step-up (15 minutes). */
export const STEP_UP_PERMISSIONS = new Set<AdminPermission>([
  "account:write",
  "device:write",
  "session:write",
  "maintenance:write",
  "flags:write",
  "admin:manage",
]);
