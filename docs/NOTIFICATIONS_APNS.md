# APNs

`sendApns` posts to APNs when `APNS_AUTH_TOKEN` is set. The adapter does not mint a JWT from a `.p8` key.

iOS uses the same Expo registration path as Android when the app runs on iOS, and those tokens are routed to Expo, not APNs, because of the token prefix.

No iOS device and no APNs credential were used.
