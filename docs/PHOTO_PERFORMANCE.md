# Photo performance

No timings were measured. Web resize is done on the main thread after Send, capped at a 2048 px JPEG. Chat history does not decode every received photo; the existing viewer decrypts when opened. The sender bubble uses the in-memory preview.
