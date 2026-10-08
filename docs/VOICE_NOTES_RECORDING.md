# Voice note recording

Web (`VoiceRecorder`): secure context and `MediaRecorder` required, otherwise a short explanation is shown. Permission denial, a missing microphone, and an insecure page have distinct messages. The timer is `Date.now()` minus start, capped at 180 seconds. Eight bars are frequency bins from an `AnalyserNode`, not random values. Stop sends. Cancel stops the tracks, closes the audio context, and drops the chunks. Unmount stops the microphone.

Mobile: Expo AV permission prompt, then recording. Cancel unloads the recorder. Stop deletes the raw file after the ciphertext file is written. The timer uses the same clock and stops at 180 seconds.

Hold-to-record and swipe-to-cancel are not implemented. iOS recording was not run.
