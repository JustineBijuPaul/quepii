# Photo media security

| Limit | Value |
|-------|--------|
| Image bytes before encrypt | 20 MB, matching `MEDIA_MAX_IMAGE_BYTES` |
| Web long edge | 2048 px |
| Pixel budget | 24 million |
| EXIF | JPEG APP1 removed on the client |

Downloads stay behind the existing authenticated media route. Object storage holds ciphertext. Photos are not written to the device gallery automatically.
