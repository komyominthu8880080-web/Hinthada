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

// Used by Admin image uploads. Public client key by design for this static site.
export const IMGBB_API_KEY = "2be6c8760bf15165a5387fa8545fafbb";

// Optional. Paste a reCAPTCHA v3 site key after enabling App Check in Firebase.
// Left blank so the site keeps working until that key exists.
export const APP_CHECK_SITE_KEY = "6LeDKlcuAAAAAOZGdHcHlH4I-7ZpbfnqlOOJx2p1";

// Public Web Push key. The private key stays in Cloudflare as VAPID_PRIVATE_KEY.
export const VAPID_PUBLIC_KEY = "BPuNRqr7SVwLAjuktj_0HFXHYFaLbECIPRwpi6Xfqzb0mQvnCojrnOqN-Nebp0XOfXxZeNg4YlcwqKHOOnYsYPY";

// Fallback paywall payment details. The public site prefers Firebase
// settings/payment (kpay, wave, priceText, adminPhone) when those strings
// are non-empty, so Admin can change the phone number without a code edit.
export const PAYMENT_INFO = {
  kpay: "09-966549514 (Admin Name)",
  wave: "09-966549514 (Admin Name)",
  priceText: "၁,၀၀၀ ကျပ် (မေးခွန်း ၃ ခု သို့မဟုတ် ၂ ရက်စာ)",
  adminPhone: "09-966549514"
};
