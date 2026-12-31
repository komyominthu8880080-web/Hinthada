# Hinthada (ဟင်္သာတမြို့) Super Portal — Setup Guide

ဤ Zip ဖိုင်ထဲတွင် Phase 1, 2, 3 အားလုံး (Directory, E-commerce, Community, City Guide, PWA, Dynamic Social Share, Paywall/Voucher, Emergency 1-Week Free Ambulance, Telegram Group Live Chat) အပြည့်အစုံ ပါဝင်ပါသည်။

---

## အဆင့် ၁ — Firebase & ImgBB ချိတ်ဆက်ခြင်း
1. [Firebase Console](https://console.firebase.google.com/) တွင် Project အသစ်ဆောက်ပါ။
2. **Realtime Database** ကို ဖွင့်ပြီး `database.rules.json` ထဲက Rules များကို ကူးထည့် Publish လုပ်ပါ။
3. **Authentication** -> **Sign-in method** တွင် **Email/Password** ကို ဖွင့်ပြီး Admin အတွက် Email + Password တစ်ခု Create လုပ်ပါ။
4. Project Settings မှ Firebase Config ကို ကူးပြီး `js/firebase-config.js` ထဲတွင် အစားထိုးထည့်ပါ။
5. [ImgBB API](https://api.imgbb.com/) မှ API Key ယူပြီး `js/firebase-config.js` ထဲက `IMGBB_API_KEY` တွင် ထည့်ပါ။

---

## အဆင့် ၂ — GitHub & Cloudflare Pages တင်ခြင်း
1. ဤဖိုဒါထဲက ဖိုင်အားလုံးကို GitHub Repository အသစ်တစ်ခုထဲ Push လုပ်ပါ။
2. Cloudflare Dashboard -> **Workers & Pages** -> **Create** -> **Pages** -> **Connect to Git** ကို ရွေးပြီး GitHub Repo နှင့် ချိတ်ပါ။
3. Build command ကို ဗလာထားပြီး Output directory ကို `/` (root) ထားကာ Deploy လုပ်ပါ။

---

## အဆင့် ၃ — Cloudflare Environment Variables (Share Preview & Telegram Chat အတွက်)
Cloudflare Pages -> **Settings** -> **Environment variables** တွင် အောက်ပါ ၃ ခုကို ထည့်ပြီး **Redeploy** လုပ်ပါ -
* `FIREBASE_DB_URL` : သင့် Firebase Realtime Database URL (နောက်ဆုံး `/` မပါစေရ၊ ဥပမာ `https://your-project-default-rtdb.asia-southeast1.firebasedatabase.app`)
* `TELEGRAM_BOT_TOKEN` : BotFather ထံမှ ရသော Bot Token
* `TELEGRAM_CHAT_ID` : သင့် Telegram Group Chat ID (ဥပမာ `-1001234567890`)

Telegram Functions (`functions/api/telegram.js`, `functions/api/telegram-webhook.js`) သည် `FIREBASE_DB_SECRET` ကိုလည်း ဖတ်ပါသည်။ Rules တင်းကျပ်ပြီးနောက် Chat topic mapping ကို ရေးရန် ဤ secret ကို ထည့်ထားသင့်ပါသည်။ တန်ဖိုးကို README ထဲတွင် မရေးပါ။

### Telegram Group မှ Website Chat သို့ ပြန်ဖြေနိုင်ရန် Webhook ချိတ်ခြင်း
Browser Address Bar တွင် အောက်ပါ URL ကို ဖွင့်လိုက်ပါ (Token နှင့် Domain ကို မိမိဟာနှင့် အစားထိုးပါ) -
```
https://api.telegram.org/bot<YOUR_BOT_TOKEN>/setWebhook?url=https://<YOUR_DOMAIN>/api/telegram-webhook
```

---

## အဆင့် ၄ — Admin Dashboard အသုံးပြုခြင်း
* `https://<YOUR_DOMAIN>/admin.html` သို့ ဝင်ပြီး Firebase Authentication တွင် ဖွင့်ထားသော Admin Email/Password ဖြင့် Login ဝင်ပါ။
* လိပ်စာ၊ ဆေးရုံ၊ Ambulance၊ ကားဂိတ်၊ ပစ္စည်းများ၊ Banner၊ Paywall နှင့် ၁ ပတ်စာ အရေးပေါ် Ambulance Free ခလုတ်များကို တစ်နေရာတည်းမှ ထိန်းချုပ်နိုင်ပါပြီ။
* Paywall ငွေလွှဲဖုန်းနံပါတ်ကို Admin Dashboard ၏ Banner & Paywall ကတ်ရှိ **Paywall ငွေလွှဲအချက်အလက်** မှ ပြင်နိုင်ပါသည်။ တန်ဖိုးများကို Firebase `settings/payment` တွင် သိမ်းပါသည်။ ဗလာဖြစ်နေပါက `js/firebase-config.js` ထဲက `PAYMENT_INFO` ကို fallback အဖြစ် သုံးပါသည်။

---

## Owner attention required

The following values were **not** changed in this update because the current owner keys/secrets are unknown. Please review them yourself:

1. **ImgBB API key** — referenced as `IMGBB_API_KEY` in `js/firebase-config.js`, and also as `settings/imgbb_api_key` from Admin/Vendor upload code (`js/admin.js`, `js/vendor.js`). The public shop still reads the whole `settings` object, so a key stored at `settings/imgbb_api_key` remains readable by anyone who can read `settings`. The live key value is not copied here.
2. **Cloudflare environment variables** — set these in Cloudflare Pages, not in the repo:
   * `FIREBASE_DB_URL` (`functions/place/[id].js`)
   * `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` (`functions/api/telegram.js`, `functions/api/telegram-webhook.js`)
   * `ORDER_CHAT_ID` / `CHAT_GROUP_ID` (`functions/api/notify-order.js`)
   * `FIREBASE_DB_SECRET` (optional auth query used by the Telegram functions)

This repository update does **not** publish Firebase rules. After review, paste `database.rules.json` into the Firebase console yourself.

---

## Recent maintenance notes

### Service Worker
`index.html` is now the only page that registers `/sw.js`. The duplicate registration in `js/app.js` was removed. `admin.html` and `vendor.html` still only call `getRegistrations()` / `update()` and do not register a second worker.

### Firebase Database rules
JSON cannot contain comments, so the rule changes are recorded here.

**Why root `.read: true` was removed:** a parent read grant cannot be taken back by child rules. Root read made orders, vouchers, chats, and vendor records publicly downloadable.

**Public reads kept, because the shop needs them:**
* `listings`, `categories`, `products`, `ratings`, `settings`
* a single chat thread at `chats/$guestId` (guest IDs are unguessable enough for this app, but anyone who knows a guest ID can still read that thread)
* a single voucher at `vouchers/$code` (needed to activate a code)
* `chats/_topics/$threadId` (needed by the Telegram webhook lookup)

**Reads limited to signed-in Admin/Vendor users:**
* `orders`, `vendor_orders`, `vendors`, the full `chats` list, and the full `vouchers` list

**Writes:**
* Guests may **create** an order only when `status` is `pending`, with required customer fields and basic type/length checks. Guests cannot edit or delete orders.
* Guests may **create** a rating with stars 1–5 and the required verification fields. Guests cannot overwrite or delete ratings. The first-rating path can no longer replace an entire place node.
* Guests may append chat messages (`sender` `user` or `admin`, non-empty text, timestamp) and update numeric `lastUpdated`. They cannot rewrite or delete a whole chat. `sender: admin` remains allowed without login so the Telegram webhook can still post replies if `FIREBASE_DB_SECRET` is unset.
* Guests may increment a voucher `used_views` by 1 and set `activated_at` on first use. They cannot list, create, or delete voucher codes.
* `vendor_orders` guest create was removed because the public shop writes `orders` only. Admin/Vendor signed-in writes are unchanged.
* Catalog/settings writes still require `auth != null`. Vendor accounts are also signed-in Firebase users, matching the current app.

**Compatibility risks after you publish these rules:**
* `checkMyOrders()` in `js/app.js` reads the whole `orders` list. It is not wired to a button today, but it will fail for guests until a server-side lookup exists.
* Ratings remain publicly readable, including phone/address stored on each review.
* `settings` stays publicly readable so the shop can load banners, fees, and categories. That also exposes `settings/imgbb_api_key` if one is saved there.
* Chat threads stay readable by guest ID because visitors are not signed in.
* If production Firebase rules differ from this file, publish only after checking order, chat, rating, voucher, admin, and vendor flows.

### Payment phone number
The public paywall now reads `settings/payment` and falls back to `PAYMENT_INFO` in `js/firebase-config.js`. Admin can change the number from Settings. The previous hardcoded number remains the fallback so the paywall does not go blank.
