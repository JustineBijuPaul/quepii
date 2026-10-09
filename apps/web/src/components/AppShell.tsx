"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

const LINKS = [
  { href: "/chat", label: "Chat" },
  { href: "/connect", label: "Connect" },
  { href: "/devices", label: "Devices" },
  { href: "/settings", label: "Settings" },
] as const;

type ThemeChoice = "dark" | "light" | "system";

function applyTheme(choice: ThemeChoice) {
  const dark =
    choice === "dark" ||
    (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [theme, setTheme] = useState<ThemeChoice>("dark");

  useEffect(() => {
    const stored = localStorage.getItem("quepii_theme");
    const choice: ThemeChoice =
      stored === "light" || stored === "system" || stored === "dark" ? stored : "dark";
    setTheme(choice);
    applyTheme(choice);
  }, []);

  function cycleTheme() {
    const next: ThemeChoice = theme === "dark" ? "light" : theme === "light" ? "system" : "dark";
    localStorage.setItem("quepii_theme", next);
    setTheme(next);
    applyTheme(next);
  }

  return (
    <div className="qp-shell">
      <header className="qp-nav">
        <Link href="/chat" className="qp-brand">
          Quepii
        </Link>
        <nav aria-label="Primary">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={pathname === link.href ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <button type="button" className="qp-theme-toggle" onClick={cycleTheme}>
          {theme === "dark" ? "Dark" : theme === "light" ? "Light" : "System"}
        </button>
      </header>
      <div className={pathname === "/chat" ? "qp-shell-main qp-shell-main--chat" : "qp-shell-main"}>
        {children as never}
      </div>
    </div>
  );
}
