import { gcm } from "@noble/ciphers/aes";
import { sha256 } from "@noble/hashes/sha2";
import { randomBytes } from "@noble/hashes/utils";

export interface MessageEnvelopeV1 {
  version: 1;
  conversation_id: string;
  sender_device_id: string;
  recipient_device_id: string;
  message_id: string;
  ciphertext: string;
  protocol_header?: string;
  created_at: string;
}

export interface SealedPayload {
  ciphertext: Uint8Array;
  nonce: Uint8Array;
  ciphertextHash: Uint8Array;
}

/**
 * Interim sealed-sender style payload encryption for development/testing.
 *
 * Production messaging MUST use a reviewed Signal-compatible Double Ratchet
 * (libsignal) per CRYPTOGRAPHY_SPEC.md. This AES-GCM helper exists so the
 * envelope pipeline, offline queue, and tests can exercise ciphertext paths
 * without inventing a custom ratchet. Private keys never leave the client.
 *
 * INV-CRYPTO: if encryption fails → fail closed (never plaintext fallback).
 */
export function sealPayload(plaintext: Uint8Array, key: Uint8Array): SealedPayload {
  if (key.length !== 32) {
    throw new Error("Message key must be 32 bytes");
  }
  const nonce = randomBytes(12);
  const aes = gcm(key, nonce);
  const ciphertext = aes.encrypt(plaintext);
  return {
    ciphertext,
    nonce,
    ciphertextHash: sha256(ciphertext),
  };
}

export function openPayload(
  ciphertext: Uint8Array,
  key: Uint8Array,
  nonce: Uint8Array,
): Uint8Array {
  if (key.length !== 32) {
    throw new Error("Message key must be 32 bytes");
  }
  const aes = gcm(key, nonce);
  return aes.decrypt(ciphertext);
}

export function buildEnvelope(input: Omit<MessageEnvelopeV1, "version">): MessageEnvelopeV1 {
  return { version: 1, ...input };
}
