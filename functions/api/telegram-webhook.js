// Cloudflare Pages Function: POST /api/telegram-webhook
import { notifySubscribers } from "../web-push.js";
export async function onRequestPost(context) {
  const { request, env } = context;
  const update = await request.json();

  const msg = update.message;
  if (!msg || !msg.text) {
    return new Response("OK", { status: 200 });
  }

  // မိမိ Bot (Hinthada_Chat_Bot) ပို့တဲ့စာကိုပဲ ကျော်မည်
  if (msg.from?.is_bot && msg.from?.username?.toLowerCase() === "hinthada_chat_bot") {
    return new Response("OK", { status: 200 });
  }

  const dbUrl = "https://hinthada-a45e1-default-rtdb.asia-southeast1.firebasedatabase.app";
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

  // ၃။ Bot ပို့ထားတဲ့စာကို Reply ပြန်တာဆိုရင်လည်း ဖတ်မည်
  if (!guestId && msg.reply_to_message?.text) {
    const match = msg.reply_to_message.text.match(/(guest_[a-zA-Z0-9]+)/);
    if (match) guestId = match[1];
  }

  if (guestId) {
    const fbRes = await fetch(`${dbUrl}/chats/${guestId}/messages.json${authParam}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: "admin",
        text: msg.text,
        ts: Date.now()
      })
    });

    // Firebase ဘက်က Error တက်ခဲ့ရင် Telegram ထဲမှာ ချက်ချင်း အသိပေးမည်
    if (!fbRes.ok && env.TELEGRAM_BOT_TOKEN) {
      const errText = await fbRes.text();
      await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: msg.chat.id,
          message_thread_id: msg.message_thread_id,
          text: `⚠️ Firebase Error (${fbRes.status}): ${errText}`
        })
      });
    } else {
      await notifySubscribers(env, {
        guestId,
        title: "Hinthada Admin",
        body: String(msg.text || "").slice(0, 140),
        url: "/"
      });
    }
  } else if (msg.message_thread_id && env.TELEGRAM_BOT_TOKEN) {
    // Topic ထဲမှာ စာပို့ပေမယ့် Guest ID ရှာမတွေ့ရင် အကြောင်းကြားမည်
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: msg.chat.id,
        message_thread_id: msg.message_thread_id,
        text: `⚠️ Guest ID ရှာမတွေ့ပါ (Thread: ${msg.message_thread_id})။`
      })
    });
  }

  return new Response("OK", { status: 200 });
}