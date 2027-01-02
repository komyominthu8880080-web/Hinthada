export const firebaseConfig = {
  apiKey: "AIzaSyCKpPlh8BJzLRCDUjeFgAbC4rUofVenVTU",
  authDomain: "hinthada-a45e1.firebaseapp.com",
  databaseURL: "https://hinthada-a45e1-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "hinthada-a45e1",
  storageBucket: "hinthada-a45e1.firebasestorage.app",
  messagingSenderId: "84244261703",
  appId: "1:84244261703:web:03aa1b0fe23eafd390fa62",
  measurementId: "G-664P4MVZV7"
};

// ImgBB key is still a placeholder. The owner must set a real key here
// or save one in Firebase at settings/imgbb_api_key from the Admin dashboard.
// Do not commit a live key unless the owner chooses to.
export const IMGBB_API_KEY = "YOUR_IMGBB_API_KEY";

// Fallback paywall payment details. The public site prefers Firebase
// settings/payment (kpay, wave, priceText, adminPhone) when those strings
// are non-empty, so Admin can change the phone number without a code edit.
// These hardcoded values stay in place so checkout/paywall never goes blank.
export const PAYMENT_INFO = {
  kpay: "09-966549514 (Admin Name)",
  wave: "09-966549514 (Admin Name)",
  priceText: "၁,၀၀၀ ကျပ် (မေးခွန်း ၃ ခု သို့မဟုတ် ၂ ရက်စာ)",
  adminPhone: "09-966549514"
};
