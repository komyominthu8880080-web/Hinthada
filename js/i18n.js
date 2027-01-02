const STR = {
  my: {
    langBtn: "EN",
    brandSub: "Super App & E-commerce",
    cityLabel: "မြို့ရွေးချယ်ရန်",
    sos: "🚨 SOS",
    sosTitle: "အရေးပေါ် SOS",
    themeTitle: "နေ့/ည မြင်ကွင်းပြောင်းရန်",
    cartTitle: "ဈေးဝယ်ခြင်း",
    ambulance: "🚑 အရေးပေါ်ကာလ အထူးအစီအစဉ် — Ambulance ဖုန်းနံပါတ်များကို အခမဲ့ ကြည့်ရှုခေါ်ဆိုနိုင်ပါသည်",
    search: "ရှာဖွေရန်... (ဆေးခန်း၊ ကားဂိတ်၊ အိုးဝေ၊ ဟိုတယ်၊ ပစ္စည်း)",
    installTitle: "ဖုန်းထဲတွင် App အဖြစ် သုံးစွဲရန်",
    installSub: "အင်တာနက်နှေးချိန်တွင်ပါ မြန်ဆန်စွာ ကြည့်ရှုနိုင်သည်",
    installBtn: "📲 App သွင်းမယ်",
    cats: "✨ ကဏ္ဍများ ရွေးချယ်ရန်",
    seeAll: "📂 အားလုံးကြည့်ရန် ▾",
    recent: "🕒 မကြာသေးမီက ကြည့်ခဲ့သည်များ",
    navDir: "လမ်းညွှန်",
    navShop: "ဈေးဝယ်",
    navNews: "သတင်း/အလုပ်",
    navGuide: "ခရီးသွား",
    chatTitle: "💬 Admin Live Chat",
    chatPh: "စာရိုက်ပါ...",
    chatSend: "ပို့",
    chatHello: "မင်္ဂလာပါ 🙏 ဟင်္သာတ Portal Admin ပါ။ သိလိုတာရှိရင် မေးမြန်းနိုင်ပါတယ်။",
    cartHead: "🛒 ဈေးဝယ်ခြင်းနှင့် မှာယူရန်",
    cartTotal: "စုစုပေါင်း ကျသင့်ငွေ:",
    namePh: "ဝယ်သူအမည် *",
    phonePh: "ဆက်သွယ်ရန် ဖုန်းနံပါတ် *",
    cityPh: "မြို့နာမည် (ဥပမာ - ဟင်္သာတ) *",
    addrPh: "ပို့ဆောင်ရမည့် လိပ်စာအပြည့်အစုံ *",
    orderBtn: "✅ အော်ဒါတင်မည်",
    trackBtn: "📦 အော်ဒါအခြေအနေ ကြည့်မည်",
    offlineTitle: "အင်တာနက် မရှိသေးပါ",
    offlineBody: "သိမ်းထားသော စာမျက်နှာအချို့ကို ပြန်ဖွင့်ကြည့်နိုင်ပါသည်။ အသစ်ရှာရန် အင်တာနက် ပြန်လိုပါသည်။",
    offlineBtn: "ပြန်လည်ကြိုးစားမယ်"
  },
  en: {
    langBtn: "MM",
    brandSub: "Super App & E-commerce",
    cityLabel: "Choose a city",
    sos: "🚨 SOS",
    sosTitle: "Emergency SOS",
    themeTitle: "Toggle day / night",
    cartTitle: "Cart",
    ambulance: "🚑 Emergency period — ambulance numbers can be viewed and called for free",
    search: "Search clinics, bus gates, hotels, products...",
    installTitle: "Install the app on your phone",
    installSub: "Opens faster, even on a slow connection",
    installBtn: "📲 Install",
    cats: "✨ Choose a category",
    seeAll: "📂 See all ▾",
    recent: "🕒 Recently viewed",
    navDir: "Directory",
    navShop: "Shop",
    navNews: "News / Jobs",
    navGuide: "Travel",
    chatTitle: "💬 Admin Live Chat",
    chatPh: "Type a message...",
    chatSend: "Send",
    chatHello: "Hello. This is Hinthada Portal Admin. Ask us anything.",
    cartHead: "🛒 Cart and checkout",
    cartTotal: "Total:",
    namePh: "Your name *",
    phonePh: "Phone number *",
    cityPh: "City *",
    addrPh: "Full delivery address *",
    orderBtn: "✅ Place order",
    trackBtn: "📦 Track my order",
    offlineTitle: "You are offline",
    offlineBody: "Saved pages may still open. A connection is needed to search again.",
    offlineBtn: "Try again"
  }
};

function pack() {
  const lang = localStorage.getItem("htd_lang") === "en" ? "en" : "my";
  return { lang, text: STR[lang] };
}

export function t(key) {
  return pack().text[key] || STR.my[key] || key;
}

export function applyLang() {
  const { lang, text } = pack();
  document.documentElement.lang = lang === "en" ? "en" : "my";
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const value = text[el.dataset.i18n];
    if (value) el.textContent = value;
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const value = text[el.dataset.i18nPlaceholder];
    if (value) el.placeholder = value;
  });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const value = text[el.dataset.i18nTitle];
    if (value) el.title = value;
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    const value = text[el.dataset.i18nAria];
    if (value) el.setAttribute("aria-label", value);
  });
  const btn = document.getElementById("langToggleBtn");
  if (btn) btn.textContent = text.langBtn;
}

export function initLang() {
  applyLang();
  document.getElementById("langToggleBtn")?.addEventListener("click", () => {
    const next = localStorage.getItem("htd_lang") === "en" ? "my" : "en";
    localStorage.setItem("htd_lang", next);
    applyLang();
  });
}
