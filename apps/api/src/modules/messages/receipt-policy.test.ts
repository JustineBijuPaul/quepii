import assert from "node:assert/strict";
import { test } from "node:test";
import { clampReceiptStatus } from "./receipt-policy.js";

test("read receipts stay read when the user allows them", () => {
  assert.equal(clampReceiptStatus("read", true), "read");
  assert.equal(clampReceiptStatus("delivered", true), "delivered");
});

test("read receipts collapse to delivered when the user disabled them", () => {
  assert.equal(clampReceiptStatus("read", false), "delivered");
  assert.equal(clampReceiptStatus("delivered", false), "delivered");
});
