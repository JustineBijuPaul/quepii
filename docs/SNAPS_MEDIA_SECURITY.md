# Snap media security

Stored objects are ciphertext. Thumbnails are not generated on the server. Push text is "New snap" with no media URL and no preview of the picture.

Couple checks use the conversation's connection. A user outside that connection gets 403 on open.

Web closes the viewer by revoking the blob URL. Mobile keeps the decrypted picture in a data URI in memory and clears it when the viewer unmounts. Neither platform writes the decrypted Snap into the photo library.
