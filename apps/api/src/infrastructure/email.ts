/**
 * Email delivery abstraction (Module 72).
 *
 * Distinguishes:
 * - code implemented (this module)
 * - provider configured (EMAIL_DELIVERY_MODE + secrets)
 * - real delivery verified (ops must confirm in production)
 *
 * NEVER log recovery tokens, passwords, or message plaintext.
 */

import { env } from "../config/env.js";

export type EmailMessage = {
  to: string;
  subject: string;
  /** Plain-text body only — no HTML with embedded secrets beyond the intended link. */
  text: string;
  /** Opaque purpose for metrics — not content. */
  purpose: "password_reset" | "password_changed" | "email_verification" | "security_notice";
};

export type EmailDeliveryResult = {
  accepted: boolean;
  mode: typeof env.EMAIL_DELIVERY_MODE;
  /** true only when a real provider accepted the message (not console/noop). */
  provider_delivery: boolean;
};

export async function sendEmail(message: EmailMessage): Promise<EmailDeliveryResult> {
  const mode = env.EMAIL_DELIVERY_MODE;
  const from = env.EMAIL_FROM ?? `noreply@${new URL(env.APP_URL).hostname}`;

  if (mode === "noop") {
    return { accepted: true, mode, provider_delivery: false };
  }

  if (mode === "console") {
    // Dev/test: log envelope metadata only — strip query tokens from any URLs in body.
    const redacted = message.text.replace(/([?&]token=)[^\s&]+/gi, "$1[REDACTED]");
    // eslint-disable-next-line no-console
    console.info("[email:console]", {
      from,
      to: message.to.replace(/(^.).*(@.*$)/, "$1***$2"),
      subject: message.subject,
      purpose: message.purpose,
      body_preview: redacted.slice(0, 200),
    });
    return { accepted: true, mode, provider_delivery: false };
  }

  // smtp reserved — not wired to a transport library yet.
  // Fail closed rather than pretend delivery succeeded.
  if (!env.EMAIL_SMTP_URL) {
    return { accepted: false, mode, provider_delivery: false };
  }
  return { accepted: false, mode, provider_delivery: false };
}
