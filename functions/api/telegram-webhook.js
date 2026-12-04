// Cloudflare Pages Function: POST /api/telegram-webhook
export async function onRequestPost(context) {
  const { request, env } = context;
  const update = await request.json();

  const msg = update.message;
  if (!msg || !msg.text || !env.FIREBASE_DB_URL) {
    return new Response("OK", { status: 200 });
  }

  // Bot ကိုယ်တိုင်ပို့တဲ့စာကိုပဲ ကျော်မည် (Anonymous Admin ဖြစ်နေရင် လက်ခံမည်)
  const isOwnBot = msg.from?.is_bot && msg.from?.username !== "GroupAnonymousBot";
  if (isOwnBot) {
    return new Response("OK", { status: 200 });
  }

  const dbUrl = env.FIREBASE_DB_URL.replace(/\/$/, "");
  const authParam = env.FIREBASE_DB_SECRET ? `?auth=${env.FIREBASE_DB_SECRET}` : "";

  let guestId = null;

  // ၁။ Topic ID ကနေ Firebase မှာ Guest ID ရှာမည်
  if (msg.message_thread_id) {
    try {
      const res = await fetch(`${dbUrl}/chats/_topics/${msg.message_thread_id}.json${authParam}`);
      const mapped = await res.json();
      if (typeof mapped === "string" && mapped.startsWith("guest_")) {
        guestId = mapped;
      }
    } catch (_) {}
  }

  // ၂။ Firebase မှာ မတွေ့ရင် Telegram Topic နာမည် (👤 guest_...) ထဲကနေ တိုက်ရိုက်ဖတ်မည်
  if (!guestId && msg.reply_to_message?.forum_topic_created?.name) {
    const match = msg.reply_to_message.forum_topic_created.name.match(/(guest_[a-zA-Z0-9]+)/);
    if (match) guestId = match[1];
  }

  // ၃။ General ထဲမှာ Bot စာကို Reply ပြန်တာဆိုရင်လည်း ဖတ်မည်
  if (!guestId && msg.reply_to_message?.text) {
    const match = msg.reply_to_message.text.match(/(guest_[a-zA-Z0-9]+)/);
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