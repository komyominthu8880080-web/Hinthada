export async function onRequestPost(context) {
  const { request, env } = context;
  let body = {};
  try {
    body = await request.json();
  } catch (_) {}
  const entry = {
    message: String(body.message || "").slice(0, 500),
    href: String(body.href || "").slice(0, 300),
    src: String(body.src || "").slice(0, 200),
    line: Number(body.line) || 0,
    type: String(body.type || "error").slice(0, 40),
    ts: Date.now()
  };
  console.error("hinthada-client-error", JSON.stringify(entry));

  const dbUrl = env.FIREBASE_DB_URL || "https://hinthada-a45e1-default-rtdb.asia-southeast1.firebasedatabase.app";
  if (env.FIREBASE_DB_SECRET) {
    await fetch(`${dbUrl}/logs.json?auth=${encodeURIComponent(env.FIREBASE_DB_SECRET)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entry)
    }).catch(() => {});
  }

  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json" }
  });
}
