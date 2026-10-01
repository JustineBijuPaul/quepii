"use client";

import { parseSocialLink, toSafeLinkCard } from "@quepii/shared/links";

/** Renders decrypted URL text as a safe card — never injects remote HTML. */
export function SafeLinkCard({ text }: { text: string }) {
  const urlMatch = text.match(/https?:\/\/[^\s]+|(?:www\.)?[a-z0-9.-]+\.[a-z]{2,}[^\s]*/i);
  if (!urlMatch) return <div>{text}</div>;
  const parsed = parseSocialLink(urlMatch[0]!);
  if (!parsed.ok) {
    return (
      <div>
        {text}
        <div style={{ color: "var(--qp-ink-muted)", fontSize: "0.75rem" }}>Link not previewed</div>
      </div>
    );
  }
  const card = toSafeLinkCard(parsed);
  return (
    <div>
      <div>{text.replace(urlMatch[0]!, "").trim()}</div>
      <a
        href={card.targetUrl}
        target="_blank"
        rel="noopener noreferrer nofollow"
        style={{
          display: "block",
          marginTop: "0.4rem",
          padding: "0.55rem 0.7rem",
          borderRadius: 10,
          background: "rgba(255,255,255,0.06)",
          color: "inherit",
          textDecoration: "none",
        }}
      >
        <div style={{ fontWeight: 650 }}>{card.displayTitle}</div>
        <div style={{ color: "var(--qp-ink-muted)", fontSize: "0.75rem" }}>{card.displayDomain}</div>
        <div style={{ fontSize: "0.8rem", wordBreak: "break-all" }}>{card.targetUrl}</div>
      </a>
    </div>
  );
}
