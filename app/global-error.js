"use client";
export default function GlobalError({ reset }) {
  return (
    <html lang="en"><body style={{ background: "#0B0F0D", color: "#E8EFEA", fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0 }}>
      <div style={{ textAlign: "center", padding: 24 }}>
        <h1>Egress hit an error.</h1>
        <p>Please reload. If it keeps happening, try the demo wallet.</p>
        <button onClick={() => reset()} style={{ padding: "10px 16px", borderRadius: 8, border: 0, background: "#19F28A", fontWeight: 700, cursor: "pointer" }}>Reload</button>
      </div>
    </body></html>
  );
}
