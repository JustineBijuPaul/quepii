# Reliability

Retries use `pushRetryDelaySeconds` (exponential, capped, with jitter) and `shouldDeadLetter`.

If push fails, the encrypted message remains in the conversation and syncs when the app reconnects. Push is not message delivery.

The production VM does not run the worker, so this retry loop is not active there.
