# Video upload reliability

The outbox retries temporary network errors with the existing backoff. Each retry uploads the ciphertext from the start. Resumable or chunked upload is not implemented.

The message id stays stable, so a successful retry does not create a second chat row. A second media object can be created if the first upload finished and the send did not. That orphan is not garbage-collected in this pass.
