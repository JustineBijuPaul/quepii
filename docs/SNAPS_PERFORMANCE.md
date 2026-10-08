# Snap performance

No timings were measured. Photo Snaps follow the photo path (resize and EXIF strip, then one-shot AES-GCM). Video Snaps encrypt the whole file in memory, same as normal video, with a 100 MB and 10 minute cap. Playback waits for a full decrypt. Upload is not resumable.
