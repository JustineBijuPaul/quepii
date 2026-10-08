# Notification architecture

One pipeline already exists. This change does not add another.

```text
message or call saved
 → notifyUserDevices
 → preference check
 → skip devices with a live WebSocket
 → Redis push:outbox (ids and a generic label only)
 → worker deliverPush
 → FCM, APNs, Web Push, or Expo
```

The live OCI compose file runs API, web, Postgres, and Redis. It does not run the worker, so queued pushes are not handed to a provider on that VM until a worker process is added.

While a chat tab is in the background and the browser has already allowed notifications, the page shows “New message” or “Incoming call”. That text is fixed. It is not the message body.
