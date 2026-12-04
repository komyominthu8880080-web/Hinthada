// Cloudflare Pages Function: POST /api/telegram
export async function onRequestPost(context) {
  const { request, env } = context;
  const { guestId, text } = await request.json();

  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    return new Response(JSON.stringify({ ok: false, error: "Telegram env not set" }), { status: 500 });
  }

  const msg = `💬 [Hinthada Web Chat]\nID: #${guestId}\n\n${text}\n\n(ဤစာကို Reply ပြန်ပြီး ဖြေကြားနိုင်ပါသည်)`;
  const tgRes = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: env.TELEGRAM_CHAT_ID,
      text: msg
    })
  });

  const data = await tgRes.json();
  return new Response(JSON.stringify({ ok: data.ok }), {
    headers: { "Content-Type": "application/json" }
  });
}
