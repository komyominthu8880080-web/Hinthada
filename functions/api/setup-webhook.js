export async function onRequestPost(context) {
  const { env } = context;
  if (!env.TELEGRAM_BOT_TOKEN) {
    return new Response(JSON.stringify({ ok: false, error: "TELEGRAM_BOT_TOKEN missing" }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
  const hook = "https://hinthada.pages.dev/api/telegram-webhook";
  const res = await fetch(
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/setWebhook?url=${encodeURIComponent(hook)}`
  );
  const data = await res.json();
  return new Response(JSON.stringify({ ok: !!data.ok, description: data.description || "", url: hook }), {
    headers: { "Content-Type": "application/json" }
  });
}
