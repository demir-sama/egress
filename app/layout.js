import "./globals.css";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";

const SITE = "https://egress-exit.vercel.app";
const DESC = "Before you hold it, know if you can leave. Free, read-only exit checks for every token in a Solana wallet: price impact, freeze and mint authority, impostor tickers, holder concentration.";

export const metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Egress: can you leave? Exit checks for Solana wallets", template: "%s · Egress" },
  description: DESC,
  applicationName: "Egress",
  keywords: ["Solana", "wallet checker", "token liquidity", "price impact", "rug check", "freeze authority", "Coingecko", "GeckoTerminal"],
  authors: [{ name: "Demir", url: "https://github.com/demir-sama" }],
  creator: "Demir",
  alternates: { canonical: "/" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }] },
  appleWebApp: { capable: true, title: "Egress", statusBarStyle: "black-translucent" },
  openGraph: { type: "website", url: SITE, siteName: "Egress", title: "Egress: can you leave?", description: "Every token in your Solana wallet becomes a door: open, narrow or jammed.", images: [{ url: "/api/card", width: 1200, height: 630, alt: "Egress exit check" }] },
  twitter: { card: "summary_large_image", title: "Egress: can you leave?", description: "Every token in your Solana wallet becomes a door: open, narrow or jammed.", images: ["/api/card"] },
  robots: { index: true, follow: true },
};

export const viewport = { themeColor: "#0B0F0D", colorScheme: "dark", width: "device-width", initialScale: 1 };

const LD = { "@context": "https://schema.org", "@type": "WebApplication", name: "Egress", url: SITE, applicationCategory: "FinanceApplication", operatingSystem: "Any", description: DESC, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, creator: { "@type": "Person", name: "Demir" } };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;800&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(LD) }} />
      </head>
      <body>
        <a className="skip" href="#addr">Skip to wallet check</a>
        {children}
        <SpeedInsights />
        {process.env.NEXT_PUBLIC_VERCEL_ANALYTICS === "1" && <Analytics />}
      </body>
    </html>
  );
}
