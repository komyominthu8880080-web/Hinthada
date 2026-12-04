// =========================================================
// ၁။ Firebase Project Settings -> General -> Your apps မှ
//    ရရှိသော Config ကို အောက်တွင် အစားထိုးထည့်ပါ။
// =========================================================
export const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  databaseURL: "https://YOUR_PROJECT_ID-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// =========================================================
// ၂။ https://api.imgbb.com/ မှ ရရှိသော ImgBB API Key ထည့်ပါ။
// =========================================================
export const IMGBB_API_KEY = "YOUR_IMGBB_API_KEY";

// =========================================================
// ၃။ Admin ဆက်သွယ်ရန် ငွေလွှဲအချက်အလက် (Paywall ဖွင့်သည့်အခါ ပြရန်)
// =========================================================
export const PAYMENT_INFO = {
  kpay: "09-XXXXXXXXX (Admin Name)",
  wave: "09-XXXXXXXXX (Admin Name)",
  priceText: "၁,၀၀၀ ကျပ် (မေးခွန်း ၃ ခု သို့မဟုတ် ၂ ရက်စာ)",
  adminPhone: "09XXXXXXXXX"
};
