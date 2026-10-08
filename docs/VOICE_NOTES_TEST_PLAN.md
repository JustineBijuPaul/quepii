# Voice notes test plan

Run in this session:

- `packages/crypto` media tests: round-trip, tamper, wrong key, sentinel string absent from ciphertext.
- Web and mobile `validateMediaBytes` tests: WebM header accepted, random bytes rejected, M4A `ftyp` accepted, codec suffix `audio/webm;codecs=opus` accepted.
- `tsc` for `@quepii/web` and `@quepii/mobile`.

Not run: browser microphone, Android install, iOS, offline kill/reopen, HTTP error matrix, auth refresh during upload, couple isolation against a second account, accessibility audit, stress loop of hundreds of recordings.
