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

### Telegram Group မှ Website Chat သို့ ပြန်ဖြေနိုင်ရန် Webhook ချိတ်ခြင်း
Browser Address Bar တွင် အောက်ပါ URL ကို ဖွင့်လိုက်ပါ (Token နှင့် Domain ကို မိမိဟာနှင့် အစားထိုးပါ) -
```
https://api.telegram.org/bot<YOUR_BOT_TOKEN>/setWebhook?url=https://<YOUR_DOMAIN>/api/telegram-webhook
```

---

## အဆင့် ၄ — Admin Dashboard အသုံးပြုခြင်း
* `https://<YOUR_DOMAIN>/admin.html` သို့ ဝင်ပြီး Firebase Authentication တွင် ဖွင့်ထားသော Admin Email/Password ဖြင့် Login ဝင်ပါ။
* လိပ်စာ၊ ဆေးရုံ၊ Ambulance၊ ကားဂိတ်၊ ပစ္စည်းများ၊ Banner၊ Paywall နှင့် ၁ ပတ်စာ အရေးပေါ် Ambulance Free ခလုတ်များကို တစ်နေရာတည်းမှ ထိန်းချုပ်နိုင်ပါပြီ။
