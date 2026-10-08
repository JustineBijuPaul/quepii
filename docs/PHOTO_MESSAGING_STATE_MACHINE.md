# Photo states

Picker: idle, preview, cancelled, or a validation error.

Send: the bubble is queued or sending as soon as the ciphertext is stored. Flush then uploads and posts the message. Failure stays on the bubble with Try again. Delivery ticks still come from message receipts, not from the upload finishing.

Receive: the existing media viewer downloads ciphertext, decrypts, and shows the image. A failed decrypt shows the existing safe error and does not render bytes.
