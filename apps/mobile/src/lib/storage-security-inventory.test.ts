import assert from "node:assert/strict";
import { test } from "node:test";
import { auditStorageInventory, MOBILE_STORAGE_INVENTORY } from "./storage-security-inventory.js";

test("secret and cryptographic entries use secure-store", () => {
  assert.equal(auditStorageInventory().length, 0);
  assert.ok(MOBILE_STORAGE_INVENTORY.some((e) => e.classification === "CRYPTOGRAPHIC"));
});
