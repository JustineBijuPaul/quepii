# Mobile Security

## Storage

- Private keys / session tokens → Expo SecureStore (Keystore / Keychain)
- App-lock PIN → SHA-256 hash in SecureStore
- Never AsyncStorage for secrets

## Network

- Cleartext traffic disabled for release builds
- Android backup disabled
- Pinning not enabled (rotation plan required before adoption)

## Deep links

Only `quepii://connect` and `https://quepii.app/connect|invite` with bounded tokens.

## Limitations

Root/jailbreak detection is not an absolute boundary. Screenshots / external cameras cannot be fully prevented.
