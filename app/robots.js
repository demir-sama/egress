export default function robots() {
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/api/"] }], sitemap: "https://egress-exit.vercel.app/sitemap.xml" };
}
