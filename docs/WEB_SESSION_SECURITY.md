# Web session security

- Refresh tokens are stored server-side as hashes only.
- Rotation replaces the hash in one conditional update. A second use of the old token revokes that session.
- The browser copy is an HttpOnly, SameSite=Lax cookie. Secure is set on HTTPS.
- Cookie refresh from another origin is rejected when an Origin header is present.
- Script cannot read the refresh cookie. The short-lived access token remains in sessionStorage so the existing Bearer calls keep working.
- Private keys stay in IndexedDB. They are not sent to the API.
- Sign-out clears the cookie and the access token. It does not delete device keys, so the same person can sign in again on this browser.
- Revoking the device in Devices deletes local keys and the server marks the device revoked.
- A second account on this browser cannot reuse the first account's device key. Login then creates a new device identity.
