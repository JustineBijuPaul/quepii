# Web session threat model

| Threat | Response |
|---|---|
| Stolen access token | Useful for at most 15 minutes. Refresh still needs the cookie. |
| Stolen refresh cookie | Usable until rotation, idle cutoff (14 days), or absolute expiry (30 days). Replay after rotation revokes the session. |
| XSS | Can read the access token and IndexedDB private keys. The refresh cookie is HttpOnly. CSP is set on the web app. This does not stop a script already running in the page. |
| Cross-site POST | SameSite=Lax withholds the cookie. A present Origin that is not APP_URL is rejected for cookie refresh. |
| Closed browser | Cookie and IndexedDB remain. sessionStorage access token does not. Boot refreshes. |
| Revoked device | Server rejects refresh and closes the socket. Local keys are wiped when this browser performs the revoke. |

Persistent login does not protect a compromised browser.
