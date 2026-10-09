import Link from "next/link";
import { BrandMark, Button } from "@quepii/ui";
import { ApkDownloadCard } from "@/components/ApkDownloadCard";

export default function HomePage() {
  return (
    <main
      id="main"
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "2rem",
      }}
    >
      <div style={{ textAlign: "center", maxWidth: 640 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: "1.25rem" }}>
          <BrandMark size={64} />
        </div>
        <h1
          style={{
            fontFamily: "var(--qp-font-display)",
            fontSize: "clamp(2rem, 5vw, 2.75rem)",
            margin: "0 0 0.75rem",
            letterSpacing: "-0.03em",
          }}
        >
          Quepii
        </h1>
        <p
          style={{
            color: "var(--qp-ink-muted)",
            fontSize: "1.15rem",
            lineHeight: 1.55,
            margin: "0 0 2rem",
          }}
        >
          A private space for two. End-to-end encrypted messaging with a
          one-partner connection — your conversation stays on your devices.
        </p>
        <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
          <Link href="/auth">
            <Button>Get started</Button>
          </Link>
          <Link href="/connect">
            <Button variant="ghost">Connect partner</Button>
          </Link>
        </div>
        <div style={{ marginTop: "1.5rem", display: "flex", justifyContent: "center" }}>
          <div style={{ width: "min(420px, 100%)", textAlign: "left" }}>
            <ApkDownloadCard />
          </div>
        </div>
      </div>
    </main>
  );
}
