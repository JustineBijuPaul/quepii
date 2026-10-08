# FCM

`sendFcm` uses the legacy HTTP API when `FCM_SERVER_KEY` is set. Without that key it returns `FCM_NOT_CONFIGURED`.

Android currently registers an Expo push token with provider `fcm`. `resolvePushProvider` sends tokens that start with `ExponentPushToken` through the Expo API instead of FCM.

No live FCM or Expo delivery was sent from this session.
