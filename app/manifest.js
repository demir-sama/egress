/** PWA manifest: installs Egress on phones and desktops. */
export default function manifest() {
  return {
    name: "Egress: can you leave?",
    short_name: "Egress",
    description: "Exit checks for every token in a Solana wallet.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    background_color: "#0B0F0D",
    theme_color: "#0B0F0D",
    categories: ["finance", "utilities"],
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512?maskable=1", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
