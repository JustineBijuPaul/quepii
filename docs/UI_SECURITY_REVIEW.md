# UI security review

The shell does not render keys, tokens, or message plaintext beyond the existing chat decrypt path. Theme preference is a string in `localStorage` (`dark`, `light`, or `system`) and contains no secret.

No authorization check was removed. No new storage of decrypted media was added.
