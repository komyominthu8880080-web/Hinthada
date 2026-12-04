// Cloudflare Pages Function: POST /api/telegram-webhook
// Admin က သက်ဆိုင်ရာ User Topic ထဲမှာ စာရိုက်ပို့ရုံနဲ့ (Reply နှိပ်စရာမလိုဘဲ) Website ဆီ တန်းရောက်မည်
export async function onRequestPost(context) {
  const { request, env } = context;
  const update = await request.json();

  const msg = update.message;
  if (!msg || !msg.text || msg.from?.is_bot || !env.FIREBASE_DB_URL) {
    return new Response("OK", { status: 200 });
  }

  const dbUrl = env.FIREBASE_DB_URL.replace(/\/$/, "");
  const authParam = env.FIREBASE_DB_SECRET ? `?auth=${env.FIREBASE_DB_SECRET}` : "";

  let guestId = null;

  // ၁။ Topic (Thread) ထဲကနေ စာရိုက်ပို့တာဆိုရင် Topic ID ကနေ Guest ID ကို ရှာမည်
  if (msg.message_thread_id) {
    try {
      const res = await fetch(`${dbUrl}/chats/_topics/${msg.message_thread_id}.json${authParam}`);
      const mapped = await res.json();
      if (typeof mapped === "string" && mapped.startsWith("guest_")) {
        guestId = mapped;
      }
    } catch (_) {}
  }

  // ၂။ General ထဲမှာ Bot စာကို Reply ပြန်တာဆိုရင်လည်း အလုပ်လုပ်အောင် ထားမည်
  if (!guestId && msg.reply_to_message?.text) {
    const match = msg.reply_to_message.text.match(/ID:\s*#(guest_[a-zA-Z0-9]+)/);
    if (match) guestId = match[1];
  }

  if (guestId) {
    await fetch(`${dbUrl}/chats/${guestId}/messages.json${authParam}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: "admin",
        text: msg.text,
        ts: Date.now()
      })
    });
  }

  return new Response("OK", { status: 200 });
}