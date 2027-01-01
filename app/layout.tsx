import type { Metadata, Viewport } from "next";
import { Geist, JetBrains_Mono, Shantell_Sans } from "next/font/google";
import { AgentsOpenProvider } from "@/features/connected-agents/agents-open";
import { ReadyConnectorsProvider } from "@/features/connectors/ready-connectors";
import { ProOpenProvider } from "@/features/pro/pro-open";
import { SITE_URL } from "@/shared/constants/links";
import { readMcpAddress } from "./api/auth/agent-login";
import { listReadyApps } from "./api/connectors/apps";
import { isMcpReady } from "./api/mcp/is-mcp-ready";
import { isProOpen } from "./api/plan/is-pro-open";
import { PAGE_THEME_SCRIPT } from "./page-theme";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const jetBrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"] });
const shantellSans = Shantell_Sans({ variable: "--font-shantell-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: "./" },
  title: "Thinkix",
  description: "An infinite canvas for diagrams, mind maps and sketches, with an assistant that draws.",
};

export const viewport: Viewport = { viewportFit: "cover", interactiveWidget: "resizes-content" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${jetBrainsMono.variable} ${shantellSans.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PAGE_THEME_SCRIPT }} />
      </head>
      <body className="antialiased">
        <ProOpenProvider isProOpen={isProOpen()}>
          <AgentsOpenProvider mcpAddress={isMcpReady() ? readMcpAddress() : undefined}>
            <ReadyConnectorsProvider ready={listReadyApps()}>{children}</ReadyConnectorsProvider>
          </AgentsOpenProvider>
        </ProOpenProvider>
      </body>
    </html>
  );
}
