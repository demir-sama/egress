import "./globals.css";

export const metadata = {
  title: "Egress: can you leave?",
  description: "Before you hold it, know whether you can leave. Exit checks for every token in a Solana wallet, powered by Coingecko API.",
  icons: { icon: "/icon.svg" },
  metadataBase: new URL("https://egress-exit.vercel.app"),
  openGraph: { title: "Egress: can you leave?", description: "Every token in your Solana wallet becomes a door: open, narrow or jammed.", images: ["/api/card"] },
  twitter: { card: "summary_large_image", images: ["/api/card"] },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;800&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
