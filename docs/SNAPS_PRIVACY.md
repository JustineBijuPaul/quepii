# Snap privacy

Push payload type `SNAP_RECEIVED`, body "New snap". Hidden privacy mode omits the body. No plaintext, thumbnail, or URL.

Android and iOS call `preventScreenCaptureAsync` while the Snap viewer is visible, and allow capture again when it closes. That is a platform request. It does not stop another camera, a modified OS, or a screenshot tool that ignores the flag.

A browser cannot block screenshots. The web viewer says so, drops the blob URL on close, and does not put the picture in a notification.
