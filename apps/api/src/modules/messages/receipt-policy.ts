/**
 * Read receipts are optional. A client asking for "read" is stored and
 * announced as "delivered" when the acknowledging user has receipts off.
 */
export function clampReceiptStatus(
  requested: "delivered" | "read",
  readReceiptsEnabled: boolean,
): "delivered" | "read" {
  if (requested === "read" && !readReceiptsEnabled) return "delivered";
  return requested;
}
