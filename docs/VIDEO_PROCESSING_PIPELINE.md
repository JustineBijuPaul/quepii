# Video processing

Accepted containers: MP4, QuickTime (`ftyp`), and WebM. The client does not transcode, resize, or trim. The file the user selects is the file that is encrypted.

Caps: 100 MB (`MEDIA_MAX_VIDEO_BYTES`) and 10 minutes. Longer or larger files are rejected before encryption.
