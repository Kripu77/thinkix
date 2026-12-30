import type { Metadata, Viewport } from "next";
import { Geist, JetBrains_Mono, Shantell_Sans } from "next/font/google";
import { AgentsOpenProvider } from "@/features/connected-agents/agents-open";
import { ReadyConnectorsProvider } from "@/features/connectors/ready-connectors";
import { ProOpenProvider } from "@/features/pro/pro-open";
import { listReadyApps } from "./api/connectors/apps";
import { isMcpOpen } from "./api/mcp/is-mcp-open";
import { isProOpen } from "./api/plan/is-pro-open";
import { PAGE_THEME_SCRIPT } from "./page-theme";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const jetBrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"] });
const shantellSans = Shantell_Sans({ variable: "--font-shantell-sans", subsets: ["latin"] });

export const metadata: Metadata = {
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
            <AgentsOpenProvider isOpen={isMcpOpen()}>
              <ReadyConnectorsProvider ready={listReadyApps()}>{children}</ReadyConnectorsProvider>
            </AgentsOpenProvider>
        </ProOpenProvider>
      </body>
    </html>
  );
}
