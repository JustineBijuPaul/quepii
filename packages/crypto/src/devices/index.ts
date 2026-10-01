import { decodePublicKey, encodePublicKey, generateIdentityKeyPair } from "../identity/index.js";

export interface DeviceCryptoMaterial {
  identityAlgorithm: string;
  identityPublicKeyB64: string;
  /** Private key — LOCAL ONLY / C5. Never serialize into API payloads. */
  identityPrivateKey: Uint8Array;
}

export function createDeviceIdentity(algorithm = "ed25519"): DeviceCryptoMaterial {
  const pair = generateIdentityKeyPair(algorithm);
  return {
    identityAlgorithm: pair.algorithm,
    identityPublicKeyB64: encodePublicKey(pair.publicKey),
    identityPrivateKey: pair.privateKey,
  };
}

export function parseIdentityPublicKey(encoded: string): Uint8Array {
  return decodePublicKey(encoded);
}
