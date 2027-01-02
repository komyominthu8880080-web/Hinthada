export async function onRequestPost(context) {
  const { request, env } = context;
  let sub = {};
  try {
    sub = await request.json();
  } catch (_) {}
  if (!sub?.endpoint) {
    return new Response(JSON.stringify({ ok: false }), { status: 400, headers: { "Content-Type": "application/json" } });
  }
  const dbUrl = env.FIREBASE_DB_URL || "https://hinthada-a45e1-default-rtdb.asia-southeast1.firebasedatabase.app";
  const authParam = env.FIREBASE_DB_SECRET ? `?auth=${encodeURIComponent(env.FIREBASE_DB_SECRET)}` : "";
  const id = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sub.endpoint))))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const res = await fetch(`${dbUrl}/push_subs/${id}.json${authParam}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: sub.endpoint,
      keys: sub.keys || {},
      guestId: typeof sub.guestId === "string" ? sub.guestId.slice(0, 40) : "",
      role: sub.role === "admin" ? "admin" : "guest",
      ts: Date.now()
    })
  });
  return new Response(JSON.stringify({ ok: res.ok }), {
    status: res.ok ? 200 : 403,
    headers: { "Content-Type": "application/json" }
  });
}
