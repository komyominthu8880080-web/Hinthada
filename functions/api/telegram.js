// Cloudflare Pages Function: POST /api/telegram
// User တစ်ဦးချင်းစီအတွက် Telegram Topic တစ်ခုစီ အလိုအလျောက် ခွဲဆောက်ပေးမည်
import { tooMany } from "../_rate.js";
import { notifySubscribers } from "../web-push.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  if (tooMany(request, 12, 60000)) {
    return new Response(JSON.stringify({ ok: false, error: "rate_limited" }), {
      status: 429,
      headers: { "Content-Type": "application/json" }
    });
  }
  const { guestId, text, notifyAdmins } = await request.json();

  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    return new Response(JSON.stringify({ ok: false, error: "Telegram env not set" }), { status: 500 });
  }

  const botBase = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}`;
  const dbUrl = "https://hinthada-a45e1-default-rtdb.asia-southeast1.firebasedatabase.app";
  const authParam = env.FIREBASE_DB_SECRET ? `?auth=${env.FIREBASE_DB_SECRET}` : "";

  let topicId = null;

  // ၁။ ဒီ User အတွက် Topic ရှိပြီးသားလား Firebase မှာ စစ်မည်
  if (dbUrl) {
    try {
      const tRes = await fetch(`${dbUrl}/chats/${guestId}/topicId.json${authParam}`);
      topicId = await tRes.json();
    } catch (_) {}
  }

  // Topic အသစ်ဆောက်ပေးမည့် Function
  async function createTopicForGuest() {
    const createRes = await fetch(`${botBase}/createForumTopic`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: env.TELEGRAM_CHAT_ID,
        name: `👤 ${guestId}`
      })
    });
    const createData = await createRes.json();
    if (createData.ok && createData.result?.message_thread_id) {
      const newTopicId = createData.result.message_thread_id;
      if (dbUrl) {
        await fetch(`${dbUrl}/chats/${guestId}/topicId.json${authParam}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(newTopicId)
        });
        await fetch(`${dbUrl}/chats/_topics/${newTopicId}.json${authParam}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(guestId)
        });
      }
      return newTopicId;
    }
    return null;
  }

  // ၂။ Topic မရှိသေးရင် အသစ်ဆောက်မည်
  if (!topicId) {
    topicId = await createTopicForGuest();
  }

  const msgText = topicId
    ? `💬 ${text}`
    : `💬 [Hinthada Web Chat]\nID: #${guestId}\n\n${text}\n\n(ဤစာကို Reply ပြန်ပြီး ဖြေကြားနိုင်ပါသည်)`;

  // ၃။ သက်ဆိုင်ရာ Topic ထဲ စာပို့မည်
  async function sendToTg(threadId) {
    const payload = {
      chat_id: env.TELEGRAM_CHAT_ID,
      text: msgText
    };
    if (threadId) payload.message_thread_id = threadId;
    const res = await fetch(`${botBase}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    return await res.json();
  }

  let data = await sendToTg(topicId);

  // Admin က Topic အဟောင်းကို ဖျက်မိခဲ့ရင် Topic အသစ်ပြန်ဆောက်ပြီး ပို့မည်
  if (!data.ok && topicId) {
    topicId = await createTopicForGuest();
    data = await sendToTg(topicId);
  }

  if (notifyAdmins !== false) {
    const order = String(text || "").includes("အော်ဒါ");
    await notifySubscribers(env, {
      role: "admin",
      title: order ? "အော်ဒါအသစ်" : "Chat အသစ်",
      body: String(text || "").slice(0, 140),
      url: "/admin"
    });
  }

  return new Response(JSON.stringify({ ok: data.ok, topicId }), {
    headers: { "Content-Type": "application/json" }
  });
}