# Voice note states

Recording: idle → recording → sending, or cancel back to idle, or failed with the same blob kept for retry.

Sending uses the message outbox states: queued, sending, sent, retry wait, failed. Upload happens inside the outbox flush before the message is posted. The bubble is visible as soon as the ciphertext is queued.

Playback: idle, opening, playing, paused, failed. A failed decrypt does not start audio. One web note plays at a time. Mobile stops the previous sound before starting another.
