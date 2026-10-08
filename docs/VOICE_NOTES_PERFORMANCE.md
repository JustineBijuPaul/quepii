# Voice notes performance

Encryption is synchronous AES-GCM on the recorded bytes after stop. A 3-minute note is capped at 10 MB. No worker thread was added. Recording uses one analyser frame loop and clears it on stop.

No latency, memory, or battery numbers were measured.
