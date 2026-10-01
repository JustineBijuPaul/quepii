# Social Link Security

## Trust boundary

Shared URLs are part of the E2EE plaintext payload. The server stores ciphertext only.

## Preview policy

Quepii uses **client-local** preview metadata (domain, provider label, target URL).  
`POST /v1/link-preview` does **not** fetch remote HTML (SSRF / privacy).

## Blocked

- Schemes: `javascript:`, `data:`, `file:`, `vbscript:`, `blob:`, `intent:`, …
- Hosts: localhost, private/reserved IPs, link-local, cloud metadata hostnames
- Credentialed URLs, oversized URLs (>2048)

## Rendering

Never inject remote HTML/SVG. Render text fields + `target="_blank" rel="noopener noreferrer nofollow"`.
