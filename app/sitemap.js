const BASE = "https://egress-exit.vercel.app";
export default function sitemap() {
  const now = new Date("2026-12-13");
  return ["", "/methodology", "/about", "/privacy", "/terms"].map((p) => ({ url: BASE + p, lastModified: now, changeFrequency: p ? "monthly" : "weekly", priority: p ? 0.6 : 1 }));
}
