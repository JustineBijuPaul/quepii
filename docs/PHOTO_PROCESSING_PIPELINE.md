# Photo processing

Web images are decoded with `createImageBitmap` (`imageOrientation: "from-image"`), rejected above 12,000 px or 24 million pixels, scaled so the long edge is at most 2048, and encoded as JPEG quality 0.82. JPEG APP1 is removed after that.

Android and the shared library path use the picker quality setting (0.82 camera, 0.85 library) and then the same APP1 strip. There is no crop or markup editor.

The server does not resize or thumbnail.
