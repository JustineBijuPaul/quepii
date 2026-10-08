# Web Push

`sendWebPush` runs only when `WEB_PUSH_GATEWAY_URL` and `VAPID_PUBLIC_KEY` are set. Those are not configured here, so closed-browser push is not live.

`apps/web/public/sw.js` can show a generic notification and open an allowlisted path. The page also uses the Notification API when the chat tab is hidden and permission is already granted.

Settings has one button to request permission. Denied permission is not requested again; the page tells the user to change it in the browser.
