import { tooMany } from "../_rate.js";
import { notifySubscribers } from "../web-push.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*"
  };

  if (tooMany(request, 6, 60000)) {
    return new Response(JSON.stringify({ ok: false, reason: "rate_limited" }), { status: 429, headers });
  }

  try {
    const body = await request.json();
    const { orderId, order, vendorNotifications } = body || {};
    const botToken = env.TELEGRAM_BOT_TOKEN || "";
    const adminChatId = env.ORDER_CHAT_ID || env.CHAT_GROUP_ID || "";

    if (!botToken) {
      return new Response(JSON.stringify({ ok: false, reason: "Missing TELEGRAM_BOT_TOKEN" }), { status: 200, headers });
    }

    const sendTg = async (chatId, text) => {
      if (!chatId) return;
      await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: String(chatId).trim(), text, parse_mode: "HTML" })
      });
    };

    const shortId = String(orderId || "").slice(-6).toUpperCase();
    const itemsLines = (order?.items || [])
      .map((it) => `• ${it.name}${it.variant ? ` (${it.variant})` : ""} × ${it.qty} = ${Number(it.price * it.qty).toLocaleString()} Ks [${it.shopName || "Official"}]`)
      .join("\n");

    const adminMsg = [
      `🛍️ <b>ORDER အသစ်ရောက်ရှိပါသည် (#${shortId})</b>`,
      `👤 ဝယ်သူ: ${order?.customerName || "-"}`,
      `📞 ဖုန်း: ${order?.phone || "-"}`,
      `🏙️ မြို့/လိပ်စာ: ${order?.city || ""} - ${order?.address || "-"}`,
      `💳 ငွေပေးချေမှု: ${order?.paymentMethod || "COD"}`,
      ``,
      `📦 <b>စုစည်းကောက်ယူရမည့် ပစ္စည်းများ:</b>`,
      itemsLines,
      ``,
      `🚚 Delivery ခ: ${Number(order?.deliveryFee || 0).toLocaleString()} ကျပ်`,
      `💰 <b>စုစုပေါင်းကျသင့်ငွေ: ${Number(order?.total || 0).toLocaleString()} ကျပ်</b>`,
      `📈 Admin အမြတ်/ကော်မရှင်: <b>${Number(order?.totalAdminEarn || 0).toLocaleString()} ကျပ်</b>`
    ].join("\n");

    await sendTg(adminChatId, adminMsg);
    await notifySubscribers(env, {
      role: "admin",
      title: "အော်ဒါအသစ်",
      body: `${order?.customerName || "ဝယ်သူ"} — ${Number(order?.total || 0).toLocaleString()} ကျပ်`,
      url: "/admin"
    });

    if (Array.isArray(vendorNotifications)) {
      for (const vn of vendorNotifications) {
        if (!vn.telegramChatId) continue;
        const vLines = (vn.items || [])
          .map((it) => `• ${it.name}${it.variant ? ` (${it.variant})` : ""} × ${it.qty} = ${Number(it.price * it.qty).toLocaleString()} ကျပ်`)
          .join("\n");
        const vMsg = [
          `🏪 <b>ဆိုင်အော်ဒါအသစ် (#${shortId}) — ${vn.shopName || ""}</b>`,
          `📦 <b>မှာယူထားသော ပစ္စည်းများ:</b>`,
          vLines,
          ``,
          `💵 ရောင်းရငွေစုစုပေါင်း: ${Number(vn.grossTotal || 0).toLocaleString()} ကျပ်`,
          `✅ ဆိုင်မှရရှိမည့် အသားတင်ငွေ: <b>${Number(vn.vendorNet || 0).toLocaleString()} ကျပ်</b>`,
          `🚚 <i>Admin Delivery Team မှ လာရောက်ကောက်ယူပေးပါမည်။ ကျေးဇူးပြု၍ ထုပ်ပိုးပြင်ဆင်ထားပေးပါ။</i>`
        ].join("\n");
        await sendTg(vn.telegramChatId, vMsg);
      }
    }

    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err.message }), { status: 200, headers });
  }
}
