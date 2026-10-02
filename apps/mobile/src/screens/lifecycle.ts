import { flushOutboxMobile } from "../lib/offline-outbox";
import { listOutboxMobile } from "../lib/offline-outbox";

/** Call on AppState active / NetInfo reconnect (single-flight inside flush). */
export async function onMobileLifecycleResume(
  send: Parameters<typeof flushOutboxMobile>[0],
): Promise<{ sent: number; failed: number; pending: number }> {
  const result = await flushOutboxMobile(send);
  const pending = (await listOutboxMobile()).length;
  return { ...result, pending };
}
