// Cloudflare Pages Function: POST /api/telegram-webhook
// Admin က Telegram Group ထဲမှာ Reply ပြန်လိုက်ရင် Website Chat ထဲ တန်းရောက်စေရန်
export async function onRequestPost(context) {
  const { request, env } = context;
  const update = await request.json();

  const msg = update.message;
  if (msg && msg.reply_to_message && msg.text && env.FIREBASE_DB_URL) {
    const origText = msg.reply_to_message.text || "";
    const match = origText.match(/ID:\s*#(guest_[a-zA-Z0-9]+)/);
    if (match) {
      const guestId = match[1];
      const authParam = env.FIREBASE_DB_SECRET ? `?auth=${env.FIREBASE_DB_SECRET}` : "";
      await fetch(`${env.FIREBASE_DB_URL}/chats/${guestId}/messages.json${authParam}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: "admin",
          text: msg.text,
          ts: Date.now()
        })
      });
    }
  }

  return new Response("OK", { status: 200 });
}
