import "./globals.css";
import { Archivo, JetBrains_Mono } from "next/font/google";

const display = Archivo({ subsets: ["latin"], variable: "--font-display", weight: ["400", "600", "800"] });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", weight: ["400", "600"] });

export const metadata = {
  title: "Egress: can you leave?",
  description: "Before you hold it, know whether you can leave. Exit checks for every token in a Solana wallet, powered by Coingecko API.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={display.variable + " " + mono.variable}>
      <body>{children}</body>
    </html>
  );
}
