# Cross-platform

| Event | Web tab in background | Closed browser | Android | iOS |
| --- | --- | --- | --- | --- |
| New message | Page notification if permitted | Needs VAPID gateway, not configured | Expo token path, not sent live | Not installed |
| Voice / Snap | Same generic page notice | Same | Server label exists | Not installed |
| Incoming call | Page notice if the socket event says incoming | Server queues CALL_INCOMING | Not sent live | Not installed |

Web was checked only as far as the settings control rendering. A notification was not fired.
