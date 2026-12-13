/**
 * Neon's HTTP SQL endpoint (no driver needed). One statement per call. Returns null when DATABASE_URL is not set.
 * @param {string} query @param {unknown[]} [params]
 */
export async function sql(query, params = []) {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  const host = new URL(url).hostname;
  const r = await fetch("https://" + host + "/sql", { method: "POST", headers: { "Neon-Connection-String": url, "content-type": "application/json" }, body: JSON.stringify({ query, params }), cache: "no-store" });
  if (!r.ok) throw new Error("db_" + r.status);
  return r.json();
}

export const dbConfigured = () => Boolean(process.env.DATABASE_URL);
