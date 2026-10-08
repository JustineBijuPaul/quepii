import type { Metadata } from "next";
import "@quepii/ui/styles.css";
import { SessionKeepAlive } from "@/components/SessionKeepAlive";
import { BrowserPush } from "@/components/BrowserPush";

export const metadata: Metadata = {
  title: "Quepii",
  description: "Private two-person communication — end-to-end encrypted.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('quepii_theme')||'dark';var dark=t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=dark?'dark':'light';}catch(e){}",
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;550;650;700&family=Fraunces:opsz,wght@9..144,500;9..144,650&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <a className="qp-skip-link" href="#main">
          Skip to main content
        </a>
        {children}
        <SessionKeepAlive />
        <BrowserPush />
      </body>
    </html>
  );
}
