import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, onValue, get, push, update } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig, PAYMENT_INFO, IMGBB_API_KEY, APP_CHECK_SITE_KEY, VAPID_PUBLIC_KEY } from "./firebase-config.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-check.js";
import { initLang } from "./i18n.js";
import { installErrorLogging } from "./log.js";

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
installErrorLogging();
initLang();
if (APP_CHECK_SITE_KEY) {
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(APP_CHECK_SITE_KEY),
    isTokenAutoRefreshEnabled: true
  });
}

// ==========================================
// DEFAULT CITIES & CATEGORIES
// ==========================================
const DEFAULT_CITIES = [
  "ဟင်္သာတ", "ရန်ကုန်", "မန္တလေး", "ပုသိမ်", "ဇလွန်", "လေးမျက်နှာ",
  "ကြံခင်း", "မြန်အောင်", "အင်္ဂပူ", "ကျုံပျော်", "မြောင်းမြ", "မအူပင်",
  "ဖျာပုံ", "ဘိုကလေး", "နေပြည်တော်", "ပဲခူး", "ပြည်", "တောင်ကြီး", "မော်လမြိုင်"
];

const DEFAULT_CATEGORIES_ARR = [
  { id: "ambulance", label: "🚑 Ambulance", module: "directory" },
  { id: "hospital", label: "🏥 ဆေးရုံ/ဆေးခန်း", module: "directory" },
  { id: "bus", label: "🚌 ကားဂိတ်", module: "directory" },
  { id: "restaurant", label: "🍜 စားသောက်ဆိုင်", module: "directory" },
  { id: "hotel", label: "🏨 Hotel / တည်းခိုခန်း", module: "directory" },
  { id: "cafe_drink", label: "☕ အစားအသောက်ဆိုင်", module: "directory" },
  { id: "owai", label: "🛺 အိုးဝေ", module: "directory" },
  { id: "shop_dir", label: "🏪 ဆိုင်များ", module: "directory" },
  { id: "bank", label: "🏦 Bank များ", module: "directory" },
  { id: "gov_office", label: "🏛️ အစိုးရရုံးများ", module: "directory" },
  { id: "jobs", label: "💼 အလုပ်အကိုင်", module: "community" },
  { id: "realestate", label: "🏠 အိမ်ခြံမြေ", module: "community" },
  { id: "news", label: "📢 မြို့တွင်းသတင်း", module: "community" },
  { id: "events", label: "🎉 ပွဲလမ်းသဘင်", module: "community" },
  { id: "pagoda", label: "🛕 ဘုရားစေတီ", module: "guide" },
  { id: "attraction", label: "🌳 လည်ပတ်စရာ", module: "guide" },
  { id: "history", label: "📖 သမိုင်းကြောင်း", module: "guide" }
];

const SHOP_CATEGORIES = [
  { id: "all", label: "✨ အားလုံး" },
  { id: "food", label: "🍱 အစားအသောက်" },
  { id: "local_product", label: "🌾 ဒေသထွက်ကုန်" },
  { id: "general", label: "📦 အထွေထွေပစ္စည်း" },
  { id: "delivery", label: "🛵 Delivery" },
  { id: "fashion", label: "👕 အဝတ်အထည်" },
  { id: "electronics", label: "📱 လျှပ်စစ်/ဖုန်း" }
];

const STORY_CATS = new Set(["news", "events", "pagoda", "attraction", "history"]);
const MYANMAR_DAYS = ["တနင်္ဂနွေ", "တနင်္လာ", "အင်္ဂါ", "ဗုဒ္ဓဟူး", "ကြာသပတေး", "သောကြာ", "စနေ"];

// ==========================================
// STATE & LOCAL CACHE
// ==========================================
const DEFAULT_SUBCATEGORIES = {
  cafe_drink: ["☕ Coffee", "🧋 Drink", "🍿 Snack"],
  shop_dir: ["💄 အလှကုန်", "🧴 လူသုံးကုန်", "📱 Phone", "👗 အဝတ်အထည်", "💊 ဆေးဆိုင်", "🎁 လက်ဆောင်/မုန့်"]
};
let subCategoriesMap = JSON.parse(localStorage.getItem("htd_cache_subcats") || "null") || {
  cafe_drink: [...DEFAULT_SUBCATEGORIES.cafe_drink],
  shop_dir: [...DEFAULT_SUBCATEGORIES.shop_dir]
};

let citiesList = JSON.parse(localStorage.getItem("htd_cache_cities") || "null") || [...DEFAULT_CITIES];
let orderedCategories = JSON.parse(localStorage.getItem("htd_cache_cat_order") || "null") || [...DEFAULT_CATEGORIES_ARR];
let allListings = JSON.parse(localStorage.getItem("htd_cache_listings") || "{}");
let allProducts = JSON.parse(localStorage.getItem("htd_cache_products") || "{}");
let allRatings = JSON.parse(localStorage.getItem("htd_cache_ratings") || "{}");
let settings = JSON.parse(localStorage.getItem("htd_cache_settings") || '{"banner":{},"paywall":{"enabled":false,"emergencyFreeAmbulanceUntil":0}}');

let selectedCity = localStorage.getItem("htd_selected_city") || "ဟင်္သာတ";
let currentModule = "directory";
let currentCategory = "all";
let currentSubFilter = "all";
let filterOpenNow = false;
let filterSavedOnly = false;
let showAllCategories = false;
let searchQuery = "";
let pendingUnlockId = null;

// ==========================================
// BACK BUTTON / MODAL HISTORY (Auto for all modals)
// ==========================================
const modalStack = [];

function pushModalState(modalId) {
  if (!modalId) return;
  if (modalStack[modalStack.length - 1] !== modalId) {
    modalStack.push(modalId);
    try { history.pushState({ modal: modalId, ts: Date.now() }, "", ""); } catch(e) {}
  }
}

function closeTopModal() {
  const top = modalStack.pop();
  if (!top) return false;
  const el = document.getElementById(top);
  if (el) {
    if (el.classList.contains("open")) el.classList.remove("open");
    else el.remove(); // for dynamically created modals
  }
  return true;
}

let _ignoreNextPop = false;
function popModalState(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.classList.remove("open");
  const idx = modalStack.lastIndexOf(modalId);
  if (idx !== -1) {
    modalStack.splice(idx, 1);
    if (history.state && history.state.modal === modalId) {
      _ignoreNextPop = true;
      history.back();
    }
  }
}

window.addEventListener("popstate", () => {
  if (_ignoreNextPop) { _ignoreNextPop = false; return; }
  if (modalStack.length) {
    closeTopModal();
  }
});

// Manual pushModalState calls are used for modals




// Guest ID
let guestId = localStorage.getItem("htd_guest_id");
if (!guestId) {
  guestId = "guest_" + Math.random().toString(36).substring(2, 10);
  localStorage.setItem("htd_guest_id", guestId);
}

// Saved Items & Recently Viewed & Cart
let savedIds = JSON.parse(localStorage.getItem("htd_saved_ids") || "[]");
let recentItems = JSON.parse(localStorage.getItem("htd_recent_items") || "[]");
let cart = JSON.parse(localStorage.getItem("htd_cart") || "[]");

function saveCart() {
  localStorage.setItem("htd_cart", JSON.stringify(cart));
  updateCartBadge();
}

function updateCartBadge() {
  const badge = document.getElementById("cartBadgeCount");
  if (!badge) return;
  const totalQty = cart.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  badge.textContent = totalQty;
}

function toggleSavedItem(id) {
  if (savedIds.includes(id)) {
    savedIds = savedIds.filter((x) => x !== id);
    showToast("သိမ်းထားသည့် စာရင်းမှ ဖယ်ရှားပြီးပါပြီ");
  } else {
    savedIds.push(id);
    showToast("❤️ စိတ်ကြိုက်စာရင်းထဲ သိမ်းဆည်းပြီးပါပြီ");
  }
  localStorage.setItem("htd_saved_ids", JSON.stringify(savedIds));
  renderSmartFilterBar();
  renderCards();
}

function recordRecentlyViewed(id, title, isProduct = false) {
  recentItems = recentItems.filter((r) => r.id !== id);
  recentItems.unshift({ id, title, isProduct, ts: Date.now() });
  if (recentItems.length > 8) recentItems = recentItems.slice(0, 8);
  localStorage.setItem("htd_recent_items", JSON.stringify(recentItems));
  renderRecentStrip();
}

function renderRecentStrip() {
  const wrap = document.getElementById("recentViewedWrap");
  const track = document.getElementById("recentViewedTrack");
  if (!wrap || !track) return;

  const valid = recentItems.filter((r) => (r.isProduct ? allProducts[r.id] : allListings[r.id]));
  if (!valid.length) {
    wrap.style.display = "none";
    return;
  }

  wrap.style.display = "block";
  track.innerHTML = valid
    .map(
      (r) => `
      <button type="button" class="recent-pill" data-recent-id="${escapeHtml(r.id)}" data-recent-prod="${r.isProduct ? "1" : "0"}">
        <span>${r.isProduct ? "🛒" : "📍"}</span>
        <span>${escapeHtml(r.title)}</span>
      </button>
    `
    )
    .join("");

  track.querySelectorAll("[data-recent-id]").forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.recentId;
      const isProd = btn.dataset.recentProd === "1";
      const item = isProd ? allProducts[id] : allListings[id];
      if (item) openFullDetailModal(id, item, isProd);
    };
  });
}

// ==========================================
// LIGHT / DARK THEME TOGGLE
// ==========================================
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("htd_theme", theme);
  const btn = document.getElementById("themeToggleBtn");
  if (btn) btn.textContent = theme === "dark" ? "☀️" : "🌙";
}

const savedTheme = localStorage.getItem("htd_theme");
if (savedTheme) {
  applyTheme(savedTheme);
} else {
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(prefersDark ? "dark" : "light");
}
window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
  if (!localStorage.getItem("htd_theme")) applyTheme(e.matches ? "dark" : "light");
});

document.getElementById("themeToggleBtn")?.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme") || "light";
  applyTheme(current === "dark" ? "light" : "dark");
});

// ==========================================
// HELPERS & OPEN NOW LOGIC
// ==========================================
function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(msg) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2600);
}

function parsePhones(rawPhone) {
  return String(rawPhone || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
}

function splitIconAndText(label) {
  const str = String(label || "").trim();
  const m = str.match(/^(\S+)\s+(.+)$/);
  if (m && !/^[A-Za-z0-9\u1000-\u109F]/.test(m[1])) {
    return { icon: m[1], text: m[2].trim() };
  }
  return { icon: "📌", text: str };
}

function getUnlockedItems() {
  return JSON.parse(localStorage.getItem("htd_unlocked_items") || "[]");
}
function addUnlockedItem(id) {
  const arr = getUnlockedItems();
  if (!arr.includes(id)) {
    arr.push(id);
    localStorage.setItem("htd_unlocked_items", JSON.stringify(arr));
  }
}

function isItemOpenNow(item) {
  if (!item) return false;
  if (item.category === "ambulance" || item.category === "hotel" || item.category === "owai") return true;
  const ex = item.extra || {};
  if (ex.emergency_24h) return true;

  const todayName = MYANMAR_DAYS[new Date().getDay()];
  if (ex.off_days && String(ex.off_days).includes(todayName)) return false;

  if (item.category === "hospital" && Array.isArray(ex.doctors) && ex.doctors.length) {
    const anyDocOpen = ex.doctors.some((d) => !d.off_days || !String(d.off_days).includes(todayName));
    if (!anyDocOpen) return false;
  }

  const hoursStr = String(ex.hours || ex.work_hours || "");
  if (!hoursStr) return true;
  if (hoursStr.includes("၂၄") || hoursStr.includes("24")) return true;

  // Check if current hour is roughly within daytime/evening operating hours
  const hr = new Date().getHours();
  if (item.category === "bank" || item.category === "gov_office") {
    const day = new Date().getDay();
    if (day === 0 || day === 6) return false;
    return hr >= 9 && hr < 16;
  }
  return hr >= 6 && hr < 22;
}

// ==========================================
// PWA & PAYMENT INFO
// ==========================================
let deferredPrompt;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
});
// Service Worker is registered once in index.html so notification permission
// and reg.update() stay in one place. Do not register it again here.

function getPaymentInfo() {
  const fromSettings = settings.payment && typeof settings.payment === "object" ? settings.payment : {};
  const pick = (key) => {
    const value = typeof fromSettings[key] === "string" ? fromSettings[key].trim() : "";
    return value || PAYMENT_INFO[key];
  };
  return {
    kpay: pick("kpay"),
    wave: pick("wave"),
    priceText: pick("priceText"),
    adminPhone: pick("adminPhone")
  };
}

function renderPaymentInfo() {
  const paymentBox = document.getElementById("paymentInfoBox");
  if (!paymentBox) return;
  const info = getPaymentInfo();
  paymentBox.innerHTML = `
    <b>ဝန်ဆောင်ခ:</b> ${escapeHtml(info.priceText)}<br>
    <b>KBZPay:</b> ${escapeHtml(info.kpay)}<br>
    <b>WavePay:</b> ${escapeHtml(info.wave)}<br>
    <small>ငွေလွှဲပြီးပါက အောက်ညာဘက် Chat မှတစ်ဆင့် ပြေစာပို့ပြီး Code တောင်းယူပါ။</small>
  `;
}

renderPaymentInfo();

// ==========================================
// CITY SELECTOR & EMERGENCY SOS MODAL
// ==========================================
function renderCitySelector() {
  const sel = document.getElementById("citySelector");
  if (!sel) return;
  sel.innerHTML =
    `<option value="all">🇲🇲 တစ်နိုင်ငံလုံး</option>` +
    citiesList.map((c) => `<option value="${escapeHtml(c)}">🏙️ ${escapeHtml(c)}</option>`).join("");

  if (selectedCity !== "all" && !citiesList.includes(selectedCity)) {
    selectedCity = "ဟင်္သာတ";
  }
  sel.value = selectedCity;
}

document.getElementById("citySelector")?.addEventListener("change", (e) => {
  selectedCity = e.target.value;
  localStorage.setItem("htd_selected_city", selectedCity);
  renderCategoryGrid();
  renderCards();
});

document.getElementById("sosOpenBtn")?.addEventListener("click", () => {
  const modal = document.getElementById("sosModal");
  const sub = document.getElementById("sosCitySubtitle");
  const body = document.getElementById("sosListBody");
  if (!modal || !body) return;

  const cityLabel = selectedCity === "all" ? "တစ်နိုင်ငံလုံး" : selectedCity;
  if (sub) sub.textContent = `🏙️ ${cityLabel} အတွက် အရေးပေါ် ဆက်သွယ်ရန် နံပါတ်များ`;

  const sosEntries = Object.entries(allListings).filter(([_id, item]) => {
    if (!item || item.is_hidden) return false;
    if (!matchesCity(item)) return false;
    return item.category === "ambulance" || item.extra?.emergency_24h || item.extra?.night_available;
  });

  const builtinEmergency = `
    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; margin-bottom:4px;">
      <a href="tel:199" style="padding:10px 6px; background:#FEE2E2; color:#B91C1C; border-radius:10px; text-align:center; text-decoration:none; font-weight:700; font-size:0.8rem;">🚓 ရဲစခန်း<br>199</a>
      <a href="tel:191" style="padding:10px 6px; background:#FFEDD5; color:#C2410C; border-radius:10px; text-align:center; text-decoration:none; font-weight:700; font-size:0.8rem;">🚒 မီးသတ်<br>191</a>
      <a href="tel:192" style="padding:10px 6px; background:#DCFCE7; color:#15803D; border-radius:10px; text-align:center; text-decoration:none; font-weight:700; font-size:0.8rem;">🚑 လူနာတင်<br>192</a>
    </div>
  `;

  if (!sosEntries.length) {
    body.innerHTML =
      builtinEmergency +
      `<p style="font-size:0.84rem; color:var(--muted); text-align:center; padding:10px 0;">${escapeHtml(cityLabel)} အတွက် ထပ်မံထည့်သွင်းထားသော Ambulance စာရင်း မရှိသေးပါ။</p>`;
  } else {
    const listHtml = sosEntries
      .map(([_id, item]) => {
        const phones = parsePhones(item.phone);
        const callBtns = phones
          .map(
            (p) =>
              `<a href="tel:${p.replace(/[^+\d]/g, "")}" style="display:inline-block; margin-top:4px; margin-right:6px; padding:5px 10px; background:#16A34A; color:#fff; border-radius:8px; text-decoration:none; font-size:0.8rem; font-weight:700;">📞 ${escapeHtml(p)}</a>`
          )
          .join("");
        return `
          <div class="info-box" style="margin:0;">
            <b>${escapeHtml(item.name_mm || "")}</b> <small>(${escapeHtml(getCategoryLabel(item.category))})</small><br>
            ${item.address ? `<small>📍 ${escapeHtml(item.address)}</small><br>` : ""}
            ${callBtns || `<small style="color:#DC2626;">ဖုန်းနံပါတ် မပါရှိပါ</small>`}
          </div>
        `;
      })
      .join("");
    body.innerHTML = builtinEmergency + listHtml;
  }

  modal.classList.add("open");
  pushModalState("sosModal");
  pushModalState("sosModal");
  pushModalState("detailModal");
});

document.getElementById("closeSosModal")?.addEventListener("click", () => {
  popModalState("sosModal");
});

// ==========================================
// FIREBASE REALTIME LISTENERS
// ==========================================
onValue(ref(db, "settings"), (snap) => {
  if (snap.exists()) {
    settings = snap.val() || { banner: {}, paywall: {} };
    localStorage.setItem("htd_cache_settings", JSON.stringify(settings));
  }
  if (Array.isArray(settings.cities) && settings.cities.length) {
    citiesList = settings.cities;
    localStorage.setItem("htd_cache_cities", JSON.stringify(citiesList));
  }
  if (settings.subcategories && typeof settings.subcategories === "object") {
    subCategoriesMap = {
      cafe_drink: Array.isArray(settings.subcategories.cafe_drink) && settings.subcategories.cafe_drink.length
        ? settings.subcategories.cafe_drink
        : [...DEFAULT_SUBCATEGORIES.cafe_drink],
      shop_dir: Array.isArray(settings.subcategories.shop_dir) && settings.subcategories.shop_dir.length
        ? settings.subcategories.shop_dir
        : [...DEFAULT_SUBCATEGORIES.shop_dir]
    };
    localStorage.setItem("htd_cache_subcats", JSON.stringify(subCategoriesMap));
  }
  if (Array.isArray(settings.category_order) && settings.category_order.length) {
    const existingIds = new Set(settings.category_order.map((c) => c.id));
    const missing = DEFAULT_CATEGORIES_ARR.filter((d) => !existingIds.has(d.id));
    orderedCategories = [...settings.category_order, ...missing];
    localStorage.setItem("htd_cache_cat_order", JSON.stringify(orderedCategories));
  }
  renderCitySelector();
  renderBanner();
  renderFreeAmbulanceNotice();
  const vBtn = document.getElementById("voucherStatusBtn");
  if (vBtn) vBtn.style.display = settings.paywall?.enabled ? "inline-block" : "none";
  renderPaymentInfo();
  renderCategoryGrid();
  renderCards();
});

onValue(ref(db, "categories"), (snap) => {
  const customCats = snap.val();
  if (!customCats || Array.isArray(settings.category_order)) return;
  const existingIds = new Set(orderedCategories.map((c) => c.id));
  const extra = Object.entries(customCats)
    .filter(([id]) => !existingIds.has(id))
    .map(([id, label]) => ({ id, label, module: "directory" }));
  if (extra.length) {
    orderedCategories = [...orderedCategories, ...extra];
    renderCategoryGrid();
  }
});

onValue(ref(db, "listings"), (snap) => {
  if (snap.exists()) {
    allListings = snap.val() || {};
    localStorage.setItem("htd_cache_listings", JSON.stringify(allListings));
  }
  renderCategoryGrid();
  renderRecentStrip();
  renderCards();
  checkDeepLink();
});

onValue(ref(db, "products"), (snap) => {
  if (snap.exists()) {
    allProducts = snap.val() || {};
    localStorage.setItem("htd_cache_products", JSON.stringify(allProducts));
  }
  if (currentModule === "shop") {
    renderCategoryGrid();
    renderCards();
  }
});

onValue(ref(db, "ratings"), (snap) => {
  if (snap.exists()) {
    allRatings = snap.val() || {};
    localStorage.setItem("htd_cache_ratings", JSON.stringify(allRatings));
  }
  renderCards();
});

// ==========================================
// BANNER, PAYWALL & 4x2 QUICK CATEGORY GRID
// ==========================================
function isEmergencyAmbulanceFree() {
  const until = settings.paywall?.emergencyFreeAmbulanceUntil || 0;
  return Date.now() < until;
}

function isItemLocked(id, item) {
  if (!settings.paywall?.enabled) return false;
  if (currentModule === "shop" || item.is_free_always) return false;
  if (item.category === "ambulance" && isEmergencyAmbulanceFree()) return false;
  if (getUnlockedItems().includes(id)) return false;

  const activePass = JSON.parse(localStorage.getItem("htd_active_pass") || "null");
  if (activePass && activePass.expiresAt && Date.now() < activePass.expiresAt && activePass.unlimitedTime) {
    return false;
  }
  return true;
}

function renderBanner() {
  const el = document.getElementById("announcementBanner");
  if (!el) return;
  const b = settings.banner;
  if (b && b.active && b.text) {
    el.textContent = (b.type === "emergency" ? "🚨 " : "📢 ") + b.text;
    el.className = `announcement-banner show ${b.type || "info"}`;
    el.onclick = () => {
      if (b.link === "#ambulance") {
        switchModule("directory", "ambulance");
      } else if (b.link && b.link.startsWith("http")) {
        window.open(b.link, "_blank");
      }
    };
  } else {
    el.className = "announcement-banner";
  }
}

function renderFreeAmbulanceNotice() {
  const el = document.getElementById("freeAmbulanceNotice");
  if (!el) return;
  el.classList.toggle("show", isEmergencyAmbulanceFree());
}

function matchesCity(item) {
  if (selectedCity === "all") return true;
  const itemCity = item.city || "ဟင်္သာတ";
  if (itemCity === "တစ်နိုင်ငံလုံး") return true;
  return itemCity === selectedCity;
}

function getCategoryCount(catId) {
  if (currentModule === "shop") {
    const prods = Object.values(allProducts).filter((p) => p && !p.is_hidden && matchesCity(p));
    if (catId === "all") return prods.length;
    return prods.filter((p) => window.productMatchesCategory(p, catId)).length;
  }

  const items = Object.values(allListings).filter((i) => i && !i.is_hidden && matchesCity(i));
  if (catId === "all") {
    if (currentModule === "directory") return items.length;
    return items.filter((i) => (i.module || "directory") === currentModule).length;
  }
  return items.filter((i) => i.category === catId).length;
}

function getCategoryLabel(catId) {
  const found =
    orderedCategories.find((c) => c.id === catId) ||
    SHOP_CATEGORIES.find((c) => c.id === catId);
  return found ? found.label : catId;
}

function renderCategoryGrid() {
  const grid = document.getElementById("categoryGrid");
  const toggleBtn = document.getElementById("toggleAllCatsBtn");
  const heading = document.getElementById("activeCatHeading");
  if (!grid) return;

  let fullList = [];
  if (currentModule === "shop") {
    fullList = SHOP_CATEGORIES;
  } else {
    const modCats = orderedCategories.filter((c) => {
      if (currentModule === "directory") return !c.module || c.module === "directory";
      return c.module === currentModule;
    });
    const otherCats = orderedCategories.filter((c) => !modCats.some((m) => m.id === c.id));
    const merged = [{ id: "all", label: "✨ အားလုံး" }, ...modCats, ...otherCats];
    const seenNames = new Set();
    fullList = merged.filter((c) => {
      const cleanName = splitIconAndText(c.label).text;
      if (seenNames.has(cleanName)) return false;
      seenNames.add(cleanName);
      return true;
    });
  }

  if (heading) {
    heading.textContent = currentCategory === "all" ? "✨ ကဏ္ဍများ ရွေးချယ်ရန်" : `📌 ${getCategoryLabel(currentCategory)}`;
  }

  if (toggleBtn) {
    if (fullList.length > 8) {
      toggleBtn.style.display = "inline-block";
      toggleBtn.textContent = showAllCategories ? "🔼 ပြန်ခေါက်မည်" : `📂 အားလုံး (${fullList.length}) ▾`;
    } else {
      toggleBtn.style.display = "none";
    }
  }

  const visibleList = showAllCategories ? fullList : fullList.slice(0, 8);

  grid.innerHTML = visibleList
    .map((c) => {
      const isActive = currentCategory === c.id;
      const count = getCategoryCount(c.id);
      const { icon, text } = splitIconAndText(c.label);
      return `
        <button
          type="button"
          class="cat-grid-item ${isActive ? "is-active" : ""}"
          data-cat="${escapeHtml(c.id)}"
        >
          <span class="cat-grid-badge">${count}</span>
          <div class="cat-ico-circle">${escapeHtml(icon)}</div>
          <div class="cat-grid-lbl">${escapeHtml(text)}</div>
        </button>
      `;
    })
    .join("");

  grid.querySelectorAll(".cat-grid-item").forEach((btn) => {
    btn.onclick = () => {
      currentCategory = btn.dataset.cat;
      currentSubFilter = "all";
      renderCategoryGrid();
      renderSmartFilterBar();
      renderCards();
    };
  });

  renderSmartFilterBar();
}

document.getElementById("toggleAllCatsBtn")?.addEventListener("click", () => {
  showAllCategories = !showAllCategories;
  renderCategoryGrid();
});

function renderSmartFilterBar() {
  const bar = document.getElementById("smartFilterBar");
  if (!bar) return;

  const chips = [];

  if (currentModule !== "shop") {
    chips.push(
      `<button type="button" class="sub-chip ${filterOpenNow ? "active" : ""}" id="chipOpenNow">🟢 ယခုဖွင့်နေသည်</button>`
    );
  }

  chips.push(
    `<button type="button" class="sub-chip ${filterSavedOnly ? "active" : ""}" id="chipSavedOnly">❤️ သိမ်းထားသည် (${savedIds.length})</button>`
  );

  if (currentModule === "shop") {
    const priceChips = [
      { id: "all", label: "💰 ဈေးအားလုံး" },
      { id: "under_10k", label: "၁၀,၀၀၀ အောက်" },
      { id: "10k_50k", label: "၁၀,၀၀၀ - ၅၀,၀၀၀" },
      { id: "over_50k", label: "၅၀,၀၀၀ အထက်" }
    ];
    priceChips.forEach((p) => {
      chips.push(
        `<button type="button" class="sub-chip ${currentSubFilter === p.id ? "active" : ""}" data-sub="${p.id}">${p.label}</button>`
      );
    });
  } else if (currentCategory !== "all") {
    const normKey = window.normalizeAppDirKey ? window.normalizeAppDirKey(currentCategory) : currentCategory;
    const tree = window.__DIR_TREES?.[normKey] || {};
    const mainList = Object.keys(tree);
    if (mainList.length) {
      chips.push(`<button type="button" class="sub-chip ${currentSubFilter === "all" ? "active" : ""}" data-sub="all">အားလုံး</button>`);
      mainList.forEach((lbl) => {
        chips.push(`<button type="button" class="sub-chip ${currentSubFilter === lbl ? "active" : ""}" data-sub="${escapeHtml(lbl)}">${escapeHtml(lbl)}</button>`);
      });
    }
  }

  bar.innerHTML = chips.join("");

  document.getElementById("chipOpenNow")?.addEventListener("click", () => {
    filterOpenNow = !filterOpenNow;
    renderSmartFilterBar();
    renderCards();
  });

  document.getElementById("chipSavedOnly")?.addEventListener("click", () => {
    filterSavedOnly = !filterSavedOnly;
    renderSmartFilterBar();
    renderCards();
  });

  bar.querySelectorAll("[data-sub]").forEach((btn) => {
    btn.onclick = () => {
      currentSubFilter = btn.dataset.sub;
      window.__activeDirShopChild = "all";
      renderSmartFilterBar();
      renderCards();
    };
  });
}

function getRatingSummary(itemId) {
  const map = allRatings[itemId];
  if (!map || typeof map !== "object") return { avg: "0.0", count: 0 };
  const list = Object.values(map);
  const count = list.length;
  if (!count) return { avg: "0.0", count: 0 };
  const total = list.reduce((sum, r) => sum + (Number(r.stars) || 0), 0);
  return { avg: (total / count).toFixed(1), count };
}

// ==========================================
// COMPACT 2-COLUMN CARDS RENDERING
// ==========================================
function getQuickSummaryLine(item) {
  const ex = item.extra || {};
  if (item.category === "bus" && Array.isArray(ex.routes) && ex.routes[0]) {
    return `🚌 ${ex.routes[0].price || ex.routes[0].route || ""}`;
  }
  if (item.category === "hotel" && Array.isArray(ex.rooms) && ex.rooms[0]) {
    const r = ex.rooms[0];
    return `🛏️ ${r.price_no_pool || r.price_with_pool || r.type || ""}`;
  }
  if (item.category === "owai" && Array.isArray(ex.rates) && ex.rates[0]) {
    return `🛺 ${ex.rates[0].distance || ""}: ${ex.rates[0].price || ""}`;
  }
  if (item.category === "jobs" && Array.isArray(ex.positions) && ex.positions[0]) {
    return `💼 ${ex.positions[0].role || ""} (${ex.positions[0].salary || ""})`;
  }
  if (item.category === "realestate") {
    return ex.re_mode === "rent"
      ? `🔑 အငှား: ${ex.rent_price || ""}`
      : `🏷️ အရောင်း: ${ex.sale_price || ""}`;
  }
  if (item.category === "hospital" && Array.isArray(ex.doctors) && ex.doctors[0]) {
    return `🩺 ${ex.doctors[0].name || ""}`;
  }
  return item.address ? `📍 ${item.address}` : item.description || "";
}


// Myanmar search helper: basic Unicode/Zawgyi dual support
function normalizeMyanmar(text) {
  if (!text) return "";
  let s = String(text)
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .normalize("NFC");
  const map = [
    [/\u103a/g, "\u1039"],
    [/\u103b/g, "\u103c"],
    [/\u1064/g, "\u1004\u103a\u1039"],
  ];
  for (const [re, rep] of map) s = s.replace(re, rep);
  return s.trim();
}

function myanmarIncludes(haystack, needle) {
  if (!needle) return true;
  const h = normalizeMyanmar(haystack);
  const n = normalizeMyanmar(needle);
  return h.includes(n) || haystack.toLowerCase().includes(needle.toLowerCase());
}

function renderCards() {
  const grid = document.getElementById("cardsGrid");
  if (!grid) return;

  const isShop = currentModule === "shop";
  const source = isShop ? allProducts : allListings;
  const q = searchQuery.trim().toLowerCase();

  const entries = Object.entries(source)
    .filter(([id, item]) => {
      if (!item || item.is_hidden) return false;
      if (!matchesCity(item)) return false;
      if (filterSavedOnly && !savedIds.includes(id)) return false;

      if (isShop) {
        if (currentCategory !== "all") {
          if (!window.productMatchesCategory(item, currentCategory)) return false;
          if (window.__activeShopSubCat && window.__activeShopSubCat !== "all") {
            const resolved = window.resolveProductMainAndSub ? window.resolveProductMainAndSub(item) : { sub: "" };
            const itemCats = Array.isArray(item.categories) ? item.categories : [];
            if (resolved.sub !== window.__activeShopSubCat && !itemCats.includes(window.__activeShopSubCat)) return false;
          }
        }
        const price = Number(item.price) || 0;
        if (currentSubFilter === "under_10k" && price >= 10000) return false;
        if (currentSubFilter === "10k_50k" && (price < 10000 || price > 50000)) return false;
        if (currentSubFilter === "over_50k" && price <= 50000) return false;
      } else {
        if (filterOpenNow && !isItemOpenNow(item)) return false;

        if (currentCategory !== "all") {
          if (item.category !== currentCategory) return false;
        } else if (currentModule !== "directory" && (item.module || "directory") !== currentModule) {
          return false;
        }

        if (currentCategory !== "all" && currentSubFilter !== "all") {
          const ex = item.extra || {};
          const rawSubs = [
            ...(Array.isArray(ex.sub_types) ? ex.sub_types : []),
            ...(Array.isArray(ex.hosp_tags) ? ex.hosp_tags : []),
            ex.main_sub_category || "",
            ex.sub_sub_category || ""
          ].filter(Boolean);

          // Expand target to include all sub-categories under the selected Main Category (if it's a main node in __DIR_SHOP_TREE)
          const _nk = window.normalizeAppDirKey ? window.normalizeAppDirKey(currentCategory) : currentCategory;
          const tree = window.__DIR_TREES?.[_nk] || {};
          const relatedLabels = new Set([currentSubFilter]);
          if (Array.isArray(tree[currentSubFilter])) {
            tree[currentSubFilter].forEach((child) => relatedLabels.add(child));
          }
          const cleanTargets = [...relatedLabels]
            .map((lbl) => splitIconAndText(lbl).text.toLowerCase())
            .filter(Boolean);

          const matchedSub = rawSubs.some((s) => {
            const cleanSub = splitIconAndText(s).text.toLowerCase();
            return relatedLabels.has(s) || cleanTargets.some((ct) => cleanSub === ct || cleanSub.includes(ct) || ct.includes(cleanSub));
          });

          // Smart fallback: also check shop name, shop_type, items, and keywords so existing shops never disappear
          const hayText = `${item.name_mm || ""} ${item.name_en || ""} ${item.keywords || ""} ${ex.shop_type || ""} ${(ex.items || []).join(" ")}`.toLowerCase();
          const keywordAlias = {
            "အဝတ်အထည်": ["အဝတ်", "ပိုးထည်", "ချည်ထည်", "အင်္ကျီ", "လုံချည်", "ဖက်ရှင်", "fashion", "cloth"],
            "ကလေးပစ္စည်း": ["ကလေး", "baby", "kids"],
            "phone": ["phone", "ဖုန်း", "mobile"],
            "အလှကုန်": ["အလှကုန်", "မိတ်ကပ်", "နှုတ်ခမ်းနီ", "cosmetic", "beauty"],
            "ဆေးဆိုင်": ["ဆေး", "pharmacy", "drug"]
          };

          const matchedText = cleanTargets.some((ct) => {
            if (hayText.includes(ct)) return true;
            const aliases = keywordAlias[ct] || [];
            return aliases.some((al) => hayText.includes(al));
          });

          if (!matchedSub && !matchedText) return false;

          // If user clicked a 2nd-tier Sub-Category pill (e.g. ပိုးထည်ချည်ထည်), filter specifically to that sub-category
          const activeChild = window.__activeDirShopChild || "all";
          if (activeChild !== "all") {
            const cleanChild = splitIconAndText(activeChild).text.toLowerCase();
            const matchChildTag = rawSubs.some((s) => {
              const cs = splitIconAndText(s).text.toLowerCase();
              return s === activeChild || cs === cleanChild || cs.includes(cleanChild);
            });
            if (!matchChildTag && !hayText.includes(cleanChild)) return false;
          }
        }
      }

      if (q) {
        const hay = `${item.name_mm || ""} ${item.name_en || ""} ${item.keywords || ""} ${item.address || ""} ${item.description || ""} ${item.shop_name || ""} ${item.sku || ""} ${item.city || ""}`;
        if (!myanmarIncludes(hay, q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b[1].created_at || 0) - (a[1].created_at || 0));

  if (entries.length === 0) {
    grid.innerHTML = `<div class="empty-state">ရွေးချယ်ထားသော အခြေအနေနှင့် ကိုက်ညီသော အချက်အလက် မရှိသေးပါ။</div>`;
    return;
  }

  grid.innerHTML = entries
    .map(([id, item]) => {
      const locked = isItemLocked(id, item);
      const imgUrl = item.image_url || "/assets/logo.png";
      const displayName = item.name_mm || item.name_en || item.shop_name || "Unnamed";
      const ratingInfo = getRatingSummary(id);
      const phones = parsePhones(item.phone);
      const itemCity = item.city || "ဟင်္သာတ";
      const isSaved = savedIds.includes(id);

      // E-commerce Product Card
      if (isShop) {
        const st = item.stock_status || "in_stock";
        const stockBadge =
          st === "out_of_stock"
            ? `<span class="badge-stock stock-out">ကုန်ပြီ</span>`
            : st === "low_stock"
            ? `<span class="badge-stock stock-low">လက်ကျန်နည်း</span>`
            : `<span class="badge-stock stock-in">• Stock ရှိ</span>`;

        const origPriceHtml =
          Number(item.original_price) > Number(item.price)
            ? `<del>${Number(item.original_price).toLocaleString()}</del>`
            : "";

        return `
          <article class="card" data-open-detail="${id}" data-type="product" style="cursor:pointer;">
            <div class="card-img-wrap">
              <img src="${imgUrl}" alt="${escapeHtml(displayName)}" loading="lazy" />
              ${item.sku ? `<span class="badge-cat">${escapeHtml(item.sku)}</span>` : ""}
              ${stockBadge}
              <span class="badge-city">🏙️ ${escapeHtml(itemCity)}</span>
              <button type="button" class="save-heart-btn" data-save-id="${id}" title="သိမ်းထားရန်">${isSaved ? "❤️" : "🤍"}</button>
            </div>
            <div class="card-body">
              <div class="card-title">${escapeHtml(displayName)}</div>
              <div class="card-price">${Number(item.price || 0).toLocaleString()} MMK ${origPriceHtml}</div>
              <div class="card-meta-row">
                <span class="rating-mini">⭐ ${ratingInfo.avg} (${ratingInfo.count})</span>
                <button type="button" class="rate-mini-btn" data-rate-id="${id}" data-rate-name="${encodeURIComponent(displayName)}">⭐ Rate</button>
              </div>
              <div class="card-actions">
                <button
                  type="button"
                  class="act-btn act-cart"
                  data-add-cart="${id}"
                  ${st === "out_of_stock" ? "disabled style='opacity:0.5;'" : ""}
                >
                  🛒 ခြင်းထဲထည့်
                </button>
                <button type="button" class="act-btn act-share" data-share="${id}" data-title="${escapeHtml(displayName)}">🔗</button>
              </div>
            </div>
          </article>
        `;
      }

      // Directory / Community / Guide Card
      const isFreeAmb = item.category === "ambulance" && isEmergencyAmbulanceFree();
      const quickLine = getQuickSummaryLine(item);

      let phoneBtnHtml = "";
      if (phones.length === 1) {
        phoneBtnHtml = `<a class="act-btn act-call" href="tel:${phones[0].replace(/[^+\d]/g, "")}">📞 ဖုန်းခေါ်</a>`;
      } else if (phones.length > 1) {
        phoneBtnHtml = `<button type="button" class="act-btn act-call" data-phones="${encodeURIComponent(item.phone)}" data-pname="${encodeURIComponent(displayName)}">📞 ခေါ်ရန် (${phones.length})</button>`;
      } else {
        phoneBtnHtml = `<button type="button" class="act-btn act-map" data-view-btn="${id}">👁️ အသေးစိတ်</button>`;
      }

      return `
        <article class="card" data-open-detail="${id}" data-type="listing" style="cursor:pointer;">
          <div class="card-img-wrap">
            <img src="${imgUrl}" alt="${escapeHtml(displayName)}" loading="lazy" />
            <span class="badge-cat">${escapeHtml(getCategoryLabel(item.category))}</span>
            ${isFreeAmb ? `<span class="badge-free">FREE</span>` : ""}
            <span class="badge-city">🏙️ ${escapeHtml(itemCity)}</span>
            <button type="button" class="save-heart-btn" data-save-id="${id}" title="သိမ်းထားရန်">${isSaved ? "❤️" : "🤍"}</button>
          </div>
          <div class="card-body">
            <div class="card-title">${escapeHtml(displayName)}</div>
            ${quickLine ? `<div class="card-sub">${escapeHtml(quickLine)}</div>` : ""}
            <div class="card-meta-row">
              <span class="rating-mini">⭐ ${ratingInfo.avg} (${ratingInfo.count})</span>
              <button type="button" class="rate-mini-btn" data-rate-id="${id}" data-rate-name="${encodeURIComponent(displayName)}">⭐ Rate</button>
            </div>
            ${
              locked
                ? `<div class="card-actions"><button type="button" class="act-btn act-lock" data-unlock="${id}">🔒 Code ဖြင့်ကြည့်ရန်</button></div>`
                : `<div class="card-actions">
                    ${phoneBtnHtml}
                    <button type="button" class="act-btn act-share" data-share="${id}" data-title="${escapeHtml(displayName)}">🔗</button>
                   </div>`
            }
          </div>
        </article>
      `;
    })
    .join("");

  // Event Bindings
  grid.querySelectorAll("[data-open-detail]").forEach((cardEl) => {
    cardEl.addEventListener("click", (e) => {
      if (e.target.closest("a, button")) return;
      const cid = cardEl.dataset.openDetail;
      const isProd = cardEl.dataset.type === "product";
      openFullDetailModal(cid, isProd ? allProducts[cid] : allListings[cid], isProd);
    });
  });

  grid.querySelectorAll("[data-save-id]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      toggleSavedItem(btn.dataset.saveId);
    };
  });

  grid.querySelectorAll("[data-view-btn]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const cid = btn.dataset.viewBtn;
      openFullDetailModal(cid, allListings[cid], false);
    };
  });

  grid.querySelectorAll("[data-add-cart]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      addToCart(btn.dataset.addCart);
    };
  });

  grid.querySelectorAll("[data-share]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      shareItem(btn.dataset.share, btn.dataset.title);
    };
  });

  grid.querySelectorAll("[data-unlock]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      openUnlockFlow(btn.dataset.unlock);
    };
  });

  grid.querySelectorAll("[data-rate-id]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      openRatingModal(btn.dataset.rateId, decodeURIComponent(btn.dataset.rateName));
    };
  });

  grid.querySelectorAll("[data-phones]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      openPhoneChooserModal(decodeURIComponent(btn.dataset.pname), decodeURIComponent(btn.dataset.phones));
    };
  });
}

// ==========================================
// FULL DETAIL MODAL (ALL 12+ CATEGORIES + AUTO-FILL CHAT)
// ==========================================
function buildCategoryExtraHTML(catId, ex = {}) {
  if (!ex || typeof ex !== "object") return "";
  const sections = [];

  if (catId === "ambulance" && ex.service_type) {
    sections.push(`<div class="info-box">🚑 <b>ဝန်ဆောင်မှု:</b> ${escapeHtml(ex.service_type)}</div>`);
  }

  if (catId === "hospital") {
    const tags = [];
    if (Array.isArray(ex.hosp_tags)) {
      ex.hosp_tags.forEach((t) => tags.push(escapeHtml(t)));
    } else {
      if (ex.emergency_24h) tags.push("🚨 ၂၄ နာရီ အရေးပေါ် လက်ခံသည်");
      if (ex.has_lab) tags.push("🧪 ဓာတ်ခွဲခန်း / X-Ray / Ultrasound ရှိသည်");
    }
    if (Array.isArray(ex.extra_notes) && ex.extra_notes.length) {
      ex.extra_notes.forEach((n) => tags.push(`✨ ${escapeHtml(n)}`));
    }
    if (tags.length) sections.push(`<div class="info-box">${tags.join("<br>")}</div>`);

    if (Array.isArray(ex.doctors) && ex.doctors.length) {
      const docCards = ex.doctors
        .map(
          (d) => `
          <div class="info-box" style="margin-bottom:6px;">
            <b>🩺 ${escapeHtml(d.name)}</b><br>
            ${d.morning ? `☀️ မနက်ပိုင်း: ${escapeHtml(d.morning)}<br>` : ""}
            ${d.evening ? `🌙 ညနေပိုင်း: ${escapeHtml(d.evening)}<br>` : ""}
            ${d.off_days ? `<span style="color:#DC2626;">🚫 ပိတ်ရက်: ${escapeHtml(d.off_days)}</span>` : ""}
          </div>
        `
        )
        .join("");
      sections.push(`<div style="margin:8px 0;"><b>📋 ဆရာဝန် / ဆရာမ အချိန်ဇယားများ</b><div style="margin-top:6px;">${docCards}</div></div>`);
    }
  }

  if (catId === "bus") {
    const meta = [];
    if (ex.bus_type) meta.push(`🚌 <b>ကားအမျိုးအစား:</b> ${escapeHtml(ex.bus_type)}`);
    if (ex.has_parcel) meta.push(`📦 ပါဆယ်/ကုန်ပစ္စည်း တင်ပို့ပေးသည်`);
    if (Array.isArray(ex.extra_notes) && ex.extra_notes.length) {
      ex.extra_notes.forEach((n) => meta.push(`✨ ${escapeHtml(n)}`));
    }
    if (meta.length) sections.push(`<div class="info-box">${meta.join("<br>")}</div>`);

    if (Array.isArray(ex.routes) && ex.routes.length) {
      const rHtml = ex.routes
        .map(
          (r) => `
          <div class="info-box" style="margin-bottom:6px; border-color:#93C5FD;">
            <b>🛣️ ${escapeHtml(r.route)}</b> — <b style="color:var(--primary);">${escapeHtml(r.price)}</b><br>
            ${r.bus_type ? `🚌 ကားအမျိုးအစား: <b>${escapeHtml(r.bus_type)}</b><br>` : ""}
            ${r.times ? `🕒 ထွက်ချိန်: ${escapeHtml(r.times)}<br>` : ""}
            ${r.daily_count ? `🚐 တစ်နေ့ အစီးရေ: ${escapeHtml(r.daily_count)}<br>` : ""}
            ${r.has_parcel ? `📦 <b>ပါဆယ်တင်ပို့ပေးသည်</b>` : ""}
          </div>
        `
        )
        .join("");
      sections.push(`<div style="margin:8px 0;"><b>🎫 ခရီးစဉ်နှင့် ကားထွက်ချိန်များ</b><div style="margin-top:6px;">${rHtml}</div></div>`);
    }
  }

  if (catId === "restaurant" || catId === "cafe_drink") {
    const badges = [];
    if (Array.isArray(ex.sub_types) && ex.sub_types.length) badges.push(`🏷️ ${ex.sub_types.join(", ")}`);
    if (ex.hours) badges.push(`🕒 ဖွင့်ချိန်: ${escapeHtml(ex.hours)}`);
    if (ex.has_bar) badges.push("🍸 Bar ပါသည်");
    if (ex.has_unplugged) badges.push(`🎸 Unplugged ပါသည် ${ex.unplugged_schedule ? `(${escapeHtml(ex.unplugged_schedule)})` : ""}`);
    if (ex.has_private_room) badges.push("🚪 VIP သီးသန့်ခန်း ပါသည်");
    if (ex.has_delivery) badges.push("🛵 Delivery ပို့ပေးသည်");
    if (badges.length) sections.push(`<div class="info-box">${badges.join("<br>")}</div>`);

    if (Array.isArray(ex.foods) && ex.foods.length) {
      sections.push(
        `<div class="info-box"><b>🍽️ စားကောင်းသည့် အစားအစာများ</b><ul style="margin:4px 0 0 16px;">${ex.foods
          .map((f) => `<li>${escapeHtml(f.name)} ${f.price ? `— <b>${escapeHtml(f.price)}</b>` : ""}</li>`)
          .join("")}</ul></div>`
      );
    }
    if (Array.isArray(ex.drinks) && ex.drinks.length) {
      sections.push(
        `<div class="info-box"><b>🍹 သောက်ကောင်းသည့် Drinks များ</b><ul style="margin:4px 0 0 16px;">${ex.drinks
          .map((d) => `<li>${escapeHtml(d.name)} ${d.price ? `— <b>${escapeHtml(d.price)}</b>` : ""}</li>`)
          .join("")}</ul></div>`
      );
    }
  }

  if (catId === "hotel") {
    const feats = [];
    if (ex.checkin_out) feats.push(`🕒 Check-in/out: ${escapeHtml(ex.checkin_out)}`);
    if (ex.has_pool) feats.push("🏊 ရေကူးကန် ပါသည်");
    if (ex.has_bar) feats.push("🍸 Bar ပါသည်");
    if (ex.has_unplugged) feats.push(`🎸 Unplugged ပါသည် ${ex.unplugged_schedule ? `(${escapeHtml(ex.unplugged_schedule)})` : ""}`);
    if (ex.has_parking) feats.push("🅿️ Car Parking ပါသည်");
    if (ex.has_ev) feats.push("⚡ EV Charging ပါသည်");
    if (ex.has_breakfast) feats.push("🍳 မနက်စာ (Breakfast) ပါသည်");
    if (feats.length) sections.push(`<div class="info-box">${feats.join("<br>")}</div>`);

    if (Array.isArray(ex.rooms) && ex.rooms.length) {
      const rmHtml = ex.rooms
        .map(
          (rm) => `
          <div class="info-box" style="margin-bottom:6px; border-color:#FCD34D;">
            <b>🛏️ ${escapeHtml(rm.type)}</b><br>
            ${rm.price_no_pool ? `• ရေကူးကန် မပါ: <b>${escapeHtml(rm.price_no_pool)}</b><br>` : ""}
            ${rm.price_with_pool ? `• 🏊 ရေကူးကန် အပါ: <b>${escapeHtml(rm.price_with_pool)}</b>` : ""}
          </div>
        `
        )
        .join("");
      sections.push(`<div style="margin:8px 0;"><b>🏨 အခန်းခ ဈေးနှုန်းများ</b><div style="margin-top:6px;">${rmHtml}</div></div>`);
    }
    if (Array.isArray(ex.foods) && ex.foods.length) {
      sections.push(
        `<div class="info-box"><b>🍽️ အစားအစာ မီနူး</b><ul style="margin:4px 0 0 16px;">${ex.foods
          .map((f) => `<li>${escapeHtml(f.name)} ${f.price ? `— <b>${escapeHtml(f.price)}</b>` : ""}</li>`)
          .join("")}</ul></div>`
      );
    }
    if (Array.isArray(ex.drinks) && ex.drinks.length) {
      sections.push(
        `<div class="info-box"><b>🍹 Drinks မီနူး</b><ul style="margin:4px 0 0 16px;">${ex.drinks
          .map((d) => `<li>${escapeHtml(d.name)} ${d.price ? `— <b>${escapeHtml(d.price)}</b>` : ""}</li>`)
          .join("")}</ul></div>`
      );
    }
  }

  if (catId === "jobs") {
    const info = [];
    if (ex.job_type) info.push(`📌 <b>အမျိုးအစား:</b> ${escapeHtml(ex.job_type)}`);
    if (ex.work_hours) info.push(`🕒 <b>အလုပ်ချိန်:</b> ${escapeHtml(ex.work_hours)}`);
    if (info.length) sections.push(`<div class="info-box">${info.join("<br>")}</div>`);

    if (Array.isArray(ex.positions) && ex.positions.length) {
      sections.push(
        `<div class="info-box"><b>💼 ခေါ်ယူသည့် ရာထူးနှင့် လစာ</b><ul style="margin:4px 0 0 16px;">${ex.positions
          .map((p) => `<li>${escapeHtml(p.role)} — <b>${escapeHtml(p.salary)}</b></li>`)
          .join("")}</ul></div>`
      );
    }
    if (Array.isArray(ex.skills) && ex.skills.length) {
      sections.push(
        `<div class="info-box"><b>🎯 ကျွမ်းကျင်ရမည့် Skills များ</b><ul style="margin:4px 0 0 16px;">${ex.skills
          .map((s) => `<li>${escapeHtml(s)}</li>`)
          .join("")}</ul></div>`
      );
    }
  }

  if (catId === "realestate") {
    if (ex.re_mode === "rent") {
      sections.push(`
        <div class="info-box">
          <b>🔑 အိမ် / အခန်း အငှား</b><br>
          ${ex.rent_price ? `💰 တစ်လငှားရမ်းခ: <b>${escapeHtml(ex.rent_price)}</b><br>` : ""}
          ${ex.rent_size ? `📐 အကျယ်အဝန်း: ${escapeHtml(ex.rent_size)}<br>` : ""}
          ${ex.max_family ? `👨‍👩‍👧‍👦 မိသားစုဦးရေ: ${escapeHtml(ex.max_family)}<br>` : ""}
          ${ex.bath_type ? `🚿 ရေချိုးခန်း/အိမ်သာ: <b>${escapeHtml(ex.bath_type)}</b>` : ""}
        </div>
      `);
    } else {
      sections.push(`
        <div class="info-box">
          <b>🏷️ အိမ်ခြံမြေ အရောင်း</b><br>
          ${ex.sale_price ? `💰 ရောင်းဈေး: <b>${escapeHtml(ex.sale_price)}</b><br>` : ""}
          ${ex.sale_size ? `📐 အကျယ်အဝန်း: ${escapeHtml(ex.sale_size)}<br>` : ""}
          ${ex.house_type ? `🏡 အိမ်အမျိုးအစား: ${escapeHtml(ex.house_type)}<br>` : ""}
          ${ex.land_doc ? `📄 မြေအမျိုးအစား: ${escapeHtml(ex.land_doc)}<br>` : ""}
          🚰 ရေ: ${ex.has_water ? "ပါသည်" : "မပါ"} | ⚡ မီး: ${ex.has_electric ? "ပါသည်" : "မပါ"}
        </div>
      `);
    }
    if (Array.isArray(ex.extra_notes) && ex.extra_notes.length) {
      sections.push(`<div class="info-box">✨ ${ex.extra_notes.map(escapeHtml).join(" • ")}</div>`);
    }
  }

  if (catId === "owai") {
    const top = [];
    if (ex.waiting_fee) top.push(`⏱️ <b>စောင့်ဆိုင်းခ:</b> ${escapeHtml(ex.waiting_fee)}`);
    if (ex.night_available) top.push(`🌙 ညဘက် / အရေးပေါ် ခေါ်ဆိုနိုင်သည်`);
    if (top.length) sections.push(`<div class="info-box">${top.join("<br>")}</div>`);

    if (Array.isArray(ex.rates) && ex.rates.length) {
      sections.push(
        `<div class="info-box"><b>🛺 ခရီးအကွာအဝေးအလိုက် ဈေးနှုန်းများ</b><ul style="margin:4px 0 0 16px;">${ex.rates
          .map((r) => `<li>${escapeHtml(r.distance)} — <b>${escapeHtml(r.price)}</b></li>`)
          .join("")}</ul></div>`
      );
    }
  }

  if (STORY_CATS.has(catId) && Array.isArray(ex.story_blocks) && ex.story_blocks.length) {
    const storyHtml = ex.story_blocks
      .map(
        (blk) => `
        <div style="margin-bottom:14px;">
          ${blk.text ? `<p style="font-size:0.9rem; line-height:1.7; margin-bottom:8px; white-space:pre-line;">${escapeHtml(blk.text)}</p>` : ""}
          ${blk.image_url ? `<img src="${escapeHtml(blk.image_url)}" alt="Story" style="width:100%; border-radius:12px; object-fit:cover; max-height:260px;" loading="lazy" />` : ""}
        </div>
      `
      )
      .join("");
    sections.push(`<div style="margin:10px 0;">${storyHtml}</div>`);
  }

  if (catId === "shop_dir") {
    const sMeta = [];
    if (Array.isArray(ex.sub_types) && ex.sub_types.length) {
      sMeta.push(`🏷️ <b>အမျိုးအစား:</b> ${ex.sub_types.map(escapeHtml).join(" • ")}`);
    }
    if (ex.shop_type) sMeta.push(`📌 <b>မှတ်ချက်:</b> ${escapeHtml(ex.shop_type)}`);
    if (ex.hours) sMeta.push(`🕒 <b>ဖွင့်ချိန်:</b> ${escapeHtml(ex.hours)}`);
    if (ex.off_days) sMeta.push(`🚫 <b>ပိတ်ရက်:</b> ${escapeHtml(ex.off_days)}`);
    if (sMeta.length) sections.push(`<div class="info-box">${sMeta.join("<br>")}</div>`);

    if (Array.isArray(ex.items) && ex.items.length) {
      sections.push(`<div class="info-box"><b>🛍️ ရောင်းချသည့် ပစ္စည်းများ:</b> ${ex.items.map(escapeHtml).join("၊ ")}</div>`);
    }
  }

  if (!["ambulance", "hospital", "bus", "restaurant", "hotel", "cafe_drink", "jobs", "realestate", "owai", "shop_dir"].includes(catId) && !STORY_CATS.has(catId)) {
    const oMeta = [];
    if (ex.hours) oMeta.push(`🕒 <b>ဖွင့်ချိန်:</b> ${escapeHtml(ex.hours)}`);
    if (ex.off_days) oMeta.push(`🚫 <b>ပိတ်ရက်:</b> ${escapeHtml(ex.off_days)}`);
    if (ex.has_atm) oMeta.push(`💳 ၂၄ နာရီ ATM ရှိသည်`);
    if (oMeta.length) sections.push(`<div class="info-box">${oMeta.join("<br>")}</div>`);

    if (Array.isArray(ex.services) && ex.services.length) {
      sections.push(
        `<div class="info-box"><b>📋 ဝန်ဆောင်မှုများ</b><ul style="margin:4px 0 0 16px;">${ex.services
          .map((s) => `<li>${escapeHtml(s)}</li>`)
          .join("")}</ul></div>`
      );
    }
  }

  return sections.join("");
}

function openAutoFillChat(itemName) {
  const box = document.getElementById("chatBox");
  const input = document.getElementById("chatInput");
  if (box) box.classList.add("open");
  if (input) {
    input.value = `"${itemName}" အကြောင်း သိလိုပါသည် - `;
    input.focus();
  }
}

function openFullDetailModal(id, item, isProduct = false) {
  if (!item) return;
  const modal = document.getElementById("detailModal");
  const body = document.getElementById("detailModalBody");
  if (!modal || !body) return;

  const displayName = item.name_mm || item.name_en || item.shop_name || "အသေးစိတ်";
  recordRecentlyViewed(id, displayName, isProduct);

  const ratingInfo = getRatingSummary(id);
  const phones = parsePhones(item.phone);
  const itemCity = item.city || "ဟင်္သာတ";

  if (isProduct) {
    const gallery = Array.isArray(item.gallery) ? item.gallery : [];
    const galleryHtml = gallery.length
      ? `<div style="display:flex; gap:6px; overflow-x:auto; margin-bottom:10px;">
           ${gallery.map((u) => `<img src="${escapeHtml(u)}" style="width:68px; height:68px; object-fit:cover; border-radius:8px; border:1px solid var(--border);" />`).join("")}
         </div>`
      : "";

    body.innerHTML = `
      <div style="font-size:0.78rem; color:var(--primary); font-weight:700; margin-bottom:4px;">
        🏙️ ${escapeHtml(itemCity)} ${item.sku ? `• SKU: ${escapeHtml(item.sku)}` : ""}
      </div>
      <h2 style="margin:0 0 8px; font-size:1.1rem;">${escapeHtml(displayName)}</h2>
      <img src="${item.image_url || "/assets/logo.png"}" style="width:100%; max-height:230px; object-fit:cover; border-radius:12px; margin-bottom:8px;" />
      ${galleryHtml}
      <div style="font-size:1.05rem; font-weight:700; color:var(--primary); margin-bottom:8px;">
        💰 ${Number(item.price || 0).toLocaleString()} MMK
        ${Number(item.original_price) > Number(item.price) ? `<del style="color:var(--muted); font-size:0.84rem;">${Number(item.original_price).toLocaleString()} MMK</del>` : ""}
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <span style="font-size:0.84rem; font-weight:700; color:#D97706;">⭐ ${ratingInfo.avg} (${ratingInfo.count} ခု)</span>
        <button type="button" id="dmRateBtn" class="rate-mini-btn" style="padding:5px 10px; font-size:0.8rem;">⭐ Rating ပေး / ကြည့်ရန်</button>
      </div>
      ${item.shop_name ? `<div class="info-box">🏪 <b>ဆိုင်အမည်:</b> ${escapeHtml(item.shop_name)}</div>` : ""}
      ${item.description ? `<div class="info-box" style="white-space:pre-line;">${escapeHtml(item.description)}</div>` : ""}
      <div class="card-actions" style="margin-top:10px;">
        <button type="button" class="act-btn act-cart" id="dmAddCartBtn" style="padding:9px; font-size:0.86rem;">🛒 ခြင်းထဲထည့်</button>
        <button type="button" class="act-btn act-map" id="dmAskChatBtn" style="padding:9px; font-size:0.86rem;">💬 မေးမြန်းမည်</button>
        ${phones.length ? `<a class="act-btn act-call" href="tel:${phones[0].replace(/[^+\d]/g, "")}" style="padding:9px; font-size:0.86rem;">📞 ခေါ်ရန်</a>` : ""}
      </div>
    `;

    modal.classList.add("open");
  pushModalState("detailModal");
    document.getElementById("dmAddCartBtn").onclick = () => {
      addToCart(id);
      modal.classList.remove("open");
    };
    document.getElementById("dmAskChatBtn").onclick = () => {
      modal.classList.remove("open");
      openAutoFillChat(displayName);
    };
    document.getElementById("dmRateBtn").onclick = () => {
      modal.classList.remove("open");
      openRatingModal(id, displayName);
    };
    return;
  }

  // Listing Detail
  const locked = isItemLocked(id, item);
  const extraHtml = buildCategoryExtraHTML(item.category, item.extra || {});

  body.innerHTML = `
    <div style="font-size:0.78rem; color:var(--primary); font-weight:700; margin-bottom:4px;">
      🏙️ ${escapeHtml(itemCity)} • ${escapeHtml(getCategoryLabel(item.category))}
    </div>
    <h2 style="margin:0 0 4px; font-size:1.1rem;">${escapeHtml(displayName)}</h2>
    ${item.name_en ? `<div style="font-size:0.82rem; color:var(--muted); margin-bottom:8px;">${escapeHtml(item.name_en)}</div>` : ""}

    <img src="${item.image_url || "/assets/logo.png"}" style="width:100%; max-height:220px; object-fit:cover; border-radius:12px; margin-bottom:10px;" />

    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <span style="font-size:0.84rem; font-weight:700; color:#D97706;">⭐ ${ratingInfo.avg} (${ratingInfo.count} ခု)</span>
      <button type="button" id="dmRateBtn" class="rate-mini-btn" style="padding:5px 10px; font-size:0.8rem;">⭐ Rating ပေး / ကြည့်ရန်</button>
    </div>

    ${extraHtml}

    ${!locked && item.address ? `<div class="info-box">📍 <b>လိပ်စာ:</b> ${escapeHtml(item.address)}</div>` : ""}
    ${!locked && item.phone ? `<div class="info-box">📞 <b>ဖုန်းနံပါတ်:</b> ${escapeHtml(item.phone)}</div>` : ""}
    ${item.description ? `<div class="info-box" style="white-space:pre-line;">${escapeHtml(item.description)}</div>` : ""}

    ${
      locked
        ? `<button type="button" class="act-btn act-lock" id="dmUnlockBtn" style="width:100%; padding:10px; font-size:0.9rem;">🔒 ဖုန်းနှင့် လိပ်စာကြည့်ရန် (Access Code)</button>`
        : `
          <div class="card-actions" style="margin-top:10px;">
            ${
              phones.length === 1
                ? `<a class="act-btn act-call" href="tel:${phones[0].replace(/[^+\d]/g, "")}" style="padding:9px; font-size:0.84rem;">📞 ဖုန်းခေါ်</a>`
                : phones.length > 1
                ? `<button type="button" class="act-btn act-call" id="dmMultiPhoneBtn" style="padding:9px; font-size:0.84rem;">📞 ဖုန်းခေါ် (${phones.length})</button>`
                : ""
            }
            <button type="button" class="act-btn act-map" id="dmAskChatBtn" style="padding:9px; font-size:0.84rem;">💬 မေးမည်</button>
            ${item.map_url ? `<a class="act-btn act-map" href="${item.map_url}" target="_blank" rel="noopener" style="padding:9px; font-size:0.84rem;">🗺️ Maps</a>` : ""}
            <button type="button" class="act-btn act-share" id="dmShareBtn" style="padding:9px 10px;">🔗</button>
          </div>
          ${
            item.messenger || item.viber || item.telegram
              ? `<div class="social-row" style="margin-top:8px;">
                   ${item.messenger ? `<a class="social-chip soc-msgr" href="${item.messenger}" target="_blank">Messenger</a>` : ""}
                   ${item.viber ? `<a class="social-chip soc-viber" href="${item.viber}" target="_blank">Viber</a>` : ""}
                   ${item.telegram ? `<a class="social-chip soc-tg" href="${item.telegram}" target="_blank">Telegram</a>` : ""}
                 </div>`
              : ""
          }
        `
    }
  `;

  modal.classList.add("open");
  pushModalState("detailModal");
  document.getElementById("dmRateBtn").onclick = () => {
    modal.classList.remove("open");
    openRatingModal(id, displayName);
  };
  document.getElementById("dmAskChatBtn")?.addEventListener("click", () => {
    modal.classList.remove("open");
    openAutoFillChat(displayName);
  });
  document.getElementById("dmShareBtn")?.addEventListener("click", () => shareItem(id, displayName));
  document.getElementById("dmMultiPhoneBtn")?.addEventListener("click", () => openPhoneChooserModal(displayName, item.phone));
  document.getElementById("dmUnlockBtn")?.addEventListener("click", () => {
    modal.classList.remove("open");
    openUnlockFlow(id);
  });
}

document.getElementById("closeDetailModal")?.addEventListener("click", () => {
  popModalState("detailModal");
});

// ==========================================
// E-COMMERCE SHOPPING CART & CHECKOUT
// ==========================================
function addToCart(productId) {
  const prod = allProducts[productId];
  if (!prod) return;
  const existing = cart.find((c) => c.id === productId);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({
      id: productId,
      name: prod.name_mm || "Product",
      price: Number(prod.price) || 0,
      qty: 1
    });
  }
  saveCart();
  showToast(`🛒 "${prod.name_mm}" ကို ခြင်းထဲထည့်ပြီးပါပြီ`);
}

function renderCartModal() {
  const listEl = document.getElementById("cartItemsList");
  const totalEl = document.getElementById("cartTotalAmount");
  if (!listEl || !totalEl) return;

  if (!cart.length) {
    listEl.innerHTML = `<p style="text-align:center; color:var(--muted); padding:16px 0; font-size:0.86rem;">ဈေးဝယ်ခြင်းထဲတွင် ပစ္စည်းမရှိသေးပါ။</p>`;
    totalEl.textContent = "0 ကျပ်";
    return;
  }

  let total = 0;
  listEl.innerHTML = cart
    .map((item, idx) => {
      const sub = item.price * item.qty;
      total += sub;
      return `
        <div class="cart-row">
          <div style="flex:1; min-width:0;">
            <b>${escapeHtml(item.name)}</b><br>
            <small style="color:var(--muted);">${item.price.toLocaleString()} × ${item.qty} = <b>${sub.toLocaleString()} ကျပ်</b></small>
          </div>
          <div class="cart-qty-btns">
            <button type="button" data-cart-dec="${idx}">−</button>
            <b>${item.qty}</b>
            <button type="button" data-cart-inc="${idx}">+</button>
            <button type="button" data-cart-del="${idx}" style="color:#DC2626;">✕</button>
          </div>
        </div>
      `;
    })
    .join("");

  totalEl.textContent = `${total.toLocaleString()} ကျပ်`;

  listEl.querySelectorAll("[data-cart-dec]").forEach((b) => {
    b.onclick = () => {
      const i = Number(b.dataset.cartDec);
      if (cart[i].qty > 1) cart[i].qty -= 1;
      else cart.splice(i, 1);
      saveCart();
      renderCartModal();
    };
  });
  listEl.querySelectorAll("[data-cart-inc]").forEach((b) => {
    b.onclick = () => {
      const i = Number(b.dataset.cartInc);
      cart[i].qty += 1;
      saveCart();
      renderCartModal();
    };
  });
  listEl.querySelectorAll("[data-cart-del]").forEach((b) => {
    b.onclick = () => {
      cart.splice(Number(b.dataset.cartDel), 1);
      saveCart();
      renderCartModal();
    };
  });
}

document.getElementById("cartOpenBtn")?.addEventListener("click", () => {
  const cCity = document.getElementById("cCity");
  if (cCity && !cCity.value && selectedCity !== "all") cCity.value = selectedCity;
  renderCartModal();
  document.getElementById("cartModal")?.classList.add("open");
  pushModalState("cartModal");
  pushModalState("cartModal");
});

document.getElementById("closeCartModal")?.addEventListener("click", () => {
  popModalState("cartModal");
});


// City-based delivery fee (falls back to flat fee from settings)
function getDeliveryFee(city) {
  const fees = settings.city_delivery_fees || {};
  const c = String(city || "").trim();
  if (fees[c] !== undefined) return Number(fees[c]) || 0;
  return Number(settings.flat_delivery_fee || 0);
}


function savedOrders() {
  try {
    return JSON.parse(localStorage.getItem("htd_orders") || "[]");
  } catch (_) {
    return [];
  }
}

function rememberOrder(entry) {
  const list = savedOrders().filter((o) => o.id !== entry.id);
  list.unshift(entry);
  localStorage.setItem("htd_orders", JSON.stringify(list.slice(0, 20)));
}

const STATUS_LABEL = {
  pending: "🟡 အသစ်",
  collecting: "🛍️ စုစည်းနေ",
  delivered: "🟢 ပို့ပြီး",
  cancelled: "🔴 ပယ်ဖျက်"
};

async function checkMyOrders() {
  const box = document.getElementById("orderTrackResult");
  const phone = document.getElementById("cPhone")?.value.trim();
  const local = savedOrders();
  if (!local.length && !phone) {
    showToast("ဖုန်းနံပါတ် ထည့်ပါ၊ သို့မဟုတ် အော်ဒါ အရင်တင်ပါ။");
    return;
  }
  const lines = [];
  for (const item of local) {
    let status = item.status || "pending";
    let total = item.total || 0;
    try {
      const snap = await get(ref(db, `orders/${item.id}`));
      const live = snap.val();
      if (live) {
        status = live.status || status;
        total = live.grandTotal || live.total || total;
      }
    } catch (_) {}
    lines.push(`#${String(item.id).slice(-6).toUpperCase()} — ${STATUS_LABEL[status] || status} — ${Number(total).toLocaleString()} ကျပ်`);
  }
  if (!lines.length && phone) {
    try {
      const snap = await get(ref(db, "orders"));
      const all = snap.val() || {};
      Object.entries(all).forEach(([id, o]) => {
        if (o.phone === phone || o.guestId === guestId) {
          lines.push(`#${id.slice(-6).toUpperCase()} — ${STATUS_LABEL[o.status] || o.status || "pending"} — ${Number(o.grandTotal || o.total || 0).toLocaleString()} ကျပ်`);
        }
      });
    } catch (_) {}
  }
  if (!lines.length) {
    showToast("မှာယူထားသော အော်ဒါ မတွေ့ပါ");
    if (box) box.textContent = "";
    return;
  }
  if (box) box.innerHTML = lines.map((line) => `<div>${escapeHtml(line)}</div>`).join("");
  else alert(lines.join("\n"));
}

document.getElementById("trackOrderBtn")?.addEventListener("click", () => {
  const cartModal = document.getElementById("cartModal");
  cartModal?.classList.add("open");
  checkMyOrders();
});

document.getElementById("checkoutForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!cart.length) {
    showToast("ဈေးဝယ်ခြင်းထဲတွင် ပစ္စည်းအရင်ထည့်ပါ။");
    return;
  }

  const btn = document.getElementById("submitOrderBtn");
  const lastOrderAt = Number(localStorage.getItem("htd_last_order") || 0);
  if (Date.now() - lastOrderAt < 45000) {
    showToast("အော်ဒါတင်ပြီးပါပြီ။ စက္ကန့် ၄၅ စောင့်ပြီးမှ ထပ်တင်ပါ။");
    return;
  }
  btn.disabled = true;
  btn.textContent = "အော်ဒါတင်နေပါသည်...";

  const customerName = document.getElementById("cName").value.trim();
  const phone = document.getElementById("cPhone").value.trim();
  const city = document.getElementById("cCity").value.trim();
  const address = document.getElementById("cAddress").value.trim();
  const paymentMethod = document.getElementById("cPayment").value;
  const total = cart.reduce((sum, it) => sum + it.price * it.qty, 0);

  try {
    const deliveryFee = getDeliveryFee(city);
    const grandTotal = total + deliveryFee;
    const orderRef = await push(ref(db, "orders"), {
      guestId,
      customerName,
      phone,
      city,
      address,
      paymentMethod,
      items: cart,
      total,
      deliveryFee,
      grandTotal,
      status: "pending",
      ts: Date.now()
    });
    localStorage.setItem("htd_last_order", String(Date.now()));
    rememberOrder({ id: orderRef.key, phone, total: grandTotal, status: "pending", ts: Date.now() });

    const summaryLines = cart.map((i) => `• ${i.name} x${i.qty} (${(i.price * i.qty).toLocaleString()} ကျပ်)`).join("\n");
    const tgText = `🛒 အော်ဒါအသစ်ဝင်ပါသည်!\n👤 ဝယ်သူ: ${customerName}\n📞 ဖုန်း: ${phone}\n🏙️ မြို့: ${city}\n📍 လိပ်စာ: ${address}\n💳 ငွေချေမှု: ${paymentMethod}\n${summaryLines}\n💰 စုစုပေါင်း: ${total.toLocaleString()} ကျပ်`;

    fetch("/api/telegram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guestId, text: tgText })
    }).catch(() => {});

    cart = [];
    saveCart();
    document.getElementById("checkoutForm").reset();
    popModalState("cartModal");
    showToast(`✅ အော်ဒါတင်ပြီးပါပြီ။ နံပါတ် #${String(orderRef.key).slice(-6).toUpperCase()}`);
  } catch (_) {
    showToast("အော်ဒါတင်ရာတွင် အမှားဖြစ်နေပါသည်။");
  } finally {
    btn.disabled = false;
    btn.textContent = "✅ အော်ဒါတင်မည်";
  }
});

// ==========================================
// MULTI-PHONE CHOOSER MODAL
// ==========================================
function openPhoneChooserModal(placeName, rawPhone) {
  const phones = parsePhones(rawPhone);
  if (!phones.length) return;
  if (phones.length === 1) {
    window.location.href = `tel:${phones[0].replace(/[^+\d]/g, "")}`;
    return;
  }

  const existing = document.getElementById("phoneChooserModal");
  if (existing) existing.remove();

  const modal = document.createElement("div");
  modal.id = "phoneChooserModal";
  modal.style.cssText =
    "position:fixed; inset:0; background:rgba(0,0,0,0.62); z-index:1000; display:flex; align-items:center; justify-content:center; padding:16px;";
  pushModalState("phoneChooserModal");

  const buttonsHtml = phones
    .map((num) => {
      const cleanTel = num.replace(/[^+\d]/g, "");
      return `
        <a
          href="tel:${cleanTel}"
          style="display:flex; align-items:center; justify-content:space-between; padding:12px 14px; background:#F0FDF4; border:1px solid #16A34A; color:#15803D; border-radius:10px; text-decoration:none; font-weight:700; font-size:0.95rem;"
        >
          <span>📞 ${escapeHtml(num)}</span>
          <span style="font-size:0.82rem;">ခေါ်မည် →</span>
        </a>
      `;
    })
    .join("");

  modal.innerHTML = `
    <div style="background:var(--card-solid); color:var(--text); border-radius:16px; max-width:360px; width:100%; padding:18px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <h3 style="margin:0; color:var(--primary); font-size:1rem;">📞 ဖုန်းနံပါတ် ရွေးချယ်ခေါ်ဆိုရန်</h3>
        <button type="button" id="closePhoneModalBtn" class="vivid-close-btn" style="position:static; float:none;">✕</button>
      </div>
      <p style="margin:0 0 12px; font-size:0.84rem; color:var(--muted);">${escapeHtml(placeName || "")}</p>
      <div style="display:flex; flex-direction:column; gap:8px;">${buttonsHtml}</div>
    </div>
  `;

  document.body.appendChild(modal);
  document.getElementById("closePhoneModalBtn").onclick = () => modal.remove();
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.remove();
  });
}

// ==========================================
// VERIFIED RATING MODAL (PUBLIC: NAME, STARS, COMMENT ONLY)
// ==========================================
function openRatingModal(placeId, placeName) {
  const existing = document.getElementById("ratingModal");
  if (existing) existing.remove();

  const modal = document.createElement("div");
  modal.id = "ratingModal";
  pushModalState("ratingModal");
  modal.style.cssText =
    "position:fixed; inset:0; background:rgba(0,0,0,0.62); z-index:999; display:flex; align-items:center; justify-content:center; padding:16px;";

  modal.innerHTML = `
    <div style="background:var(--card-solid); color:var(--text); border-radius:16px; max-width:440px; width:100%; padding:20px; max-height:90vh; overflow-y:auto;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <h3 style="margin:0; color:var(--primary); font-size:1.05rem;">⭐ ${escapeHtml(placeName)}</h3>
        <button type="button" id="closeRatingModalBtn" class="vivid-close-btn" style="position:static; float:none;">✕</button>
      </div>

      <div id="publicReviewsList" class="info-box" style="margin-bottom:14px; max-height:175px; overflow-y:auto;"></div>

      <h4 style="margin:0 0 6px; color:var(--primary); font-size:0.95rem;">Rating ပေးရန် (သက်သေပြည့်စုံရပါမည်)</h4>
      <p style="font-size:0.78rem; color:#DC2626; margin:0 0 10px;">
        * မမှန်ကန်သော Rating များကို တားဆီးရန် နာမည်၊ ဖုန်းနံပါတ်၊ လိပ်စာ၊ မှတ်ချက်နှင့် သက်သေပုံ အားလုံး ဖြည့်သွင်းမှသာ တင်နိုင်ပါမည်။ (ဖုန်း၊ လိပ်စာနှင့် သက်သေပုံကို Public တွင် မပြသပါ။)
      </p>

      <form id="verifiedRatingForm" style="display:flex; flex-direction:column; gap:8px;">
        <select id="rStars" class="form-input" required style="margin:0;">
          <option value="">ကြယ်ပွင့် (Rating) ရွေးပါ *</option>
          <option value="5">⭐⭐⭐⭐⭐ (5 - အလွန်ကောင်း)</option>
          <option value="4">⭐⭐⭐⭐ (4 - ကောင်း)</option>
          <option value="3">⭐⭐⭐ (3 - သင့်တင့်)</option>
          <option value="2">⭐⭐ (2 - ညံ့)</option>
          <option value="1">⭐ (1 - အလွန်ညံ့)</option>
        </select>
        <input id="rName" type="text" class="form-input" placeholder="သင့်နာမည်အပြည့်အစုံ *" required style="margin:0;" />
        <input id="rPhone" type="tel" class="form-input" placeholder="သင့်ဖုန်းနံပါတ် *" required style="margin:0;" />
        <input id="rAddress" type="text" class="form-input" placeholder="သင့်နေရပ်လိပ်စာ *" required style="margin:0;" />
        <textarea id="rComment" rows="2" class="form-input" placeholder="ဝန်ဆောင်မှုအပေါ် မှတ်ချက် *" required style="margin:0;"></textarea>
        <label style="font-size:0.82rem; font-weight:600; color:var(--primary);">သက်သေပုံ (ဘောက်ချာ / ဝန်ဆောင်မှုဓာတ်ပုံ) *</label>
        <input id="rProofFile" type="file" accept="image/*" class="form-input" required style="margin:0;" />
        <button type="submit" id="rSubmitBtn" class="primary-full-btn" style="margin-top:4px;">Rating တင်မည်</button>
      </form>
    </div>
  `;
  document.body.appendChild(modal);

  document.getElementById("closeRatingModalBtn").onclick = () => modal.remove();
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.remove();
  });

  const reviewsBox = document.getElementById("publicReviewsList");
  const placeReviews = allRatings[placeId] ? Object.values(allRatings[placeId]) : [];
  if (!placeReviews.length) {
    reviewsBox.innerHTML = `<p style="font-size:0.82rem; color:var(--muted); margin:0;">Rating ပေးထားသူ မရှိသေးပါ။</p>`;
  } else {
    reviewsBox.innerHTML = placeReviews
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .map(
        (r) => `
        <div style="border-bottom:1px solid var(--border); padding:6px 0;">
          <div style="display:flex; justify-content:space-between; font-size:0.84rem;">
            <b>${escapeHtml(r.name || "အသုံးပြုသူ")}</b>
            <span>${"⭐".repeat(Number(r.stars) || 0)}</span>
          </div>
          <p style="margin:3px 0 0; font-size:0.84rem;">${escapeHtml(r.comment || "")}</p>
        </div>
      `
      )
      .join("");
  }

  document.getElementById("verifiedRatingForm").onsubmit = async (e) => {
    e.preventDefault();
    const stars = Number(document.getElementById("rStars").value);
    const name = document.getElementById("rName").value.trim();
    const phone = document.getElementById("rPhone").value.trim();
    const address = document.getElementById("rAddress").value.trim();
    const comment = document.getElementById("rComment").value.trim();
    const proofFile = document.getElementById("rProofFile").files[0];

    if (!stars || !name || !phone || !address || !comment || !proofFile) {
      showToast("နာမည်၊ ဖုန်း၊ လိပ်စာ၊ မှတ်ချက်နှင့် သက်သေပုံ အပြည့်အစုံ ဖြည့်ပါ။");
      return;
    }

    const btn = document.getElementById("rSubmitBtn");
    btn.disabled = true;
    btn.textContent = "သက်သေပုံ တင်နေသည်...";

    try {
      const fd = new FormData();
      fd.append("image", proofFile);
      const imgRes = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, { method: "POST", body: fd });
      const imgData = await imgRes.json();
      if (!imgData.success) throw new Error("Upload failed");

      await push(ref(db, `ratings/${placeId}`), {
        placeName,
        stars,
        name,
        phone,
        address,
        comment,
        proofUrl: imgData.data.url,
        ts: Date.now()
      });

      showToast("Rating ပေးပို့ပြီးပါပြီ!");
      modal.remove();
    } catch (_) {
      showToast("Rating တင်ရာတွင် အမှားဖြစ်နေပါသည်။");
      btn.disabled = false;
      btn.textContent = "Rating တင်မည်";
    }
  };
}

// ==========================================
// SHARE, DEEP LINK, VOUCHER, NAV & CHAT
// ==========================================
async function shareItem(id, title) {
  const shareUrl = `${window.location.origin}/place/${id}`;
  const shareText = `${title} - Hinthada Portal`;
  if (navigator.share) {
    try {
      await navigator.share({ title: shareText, text: shareText, url: shareUrl });
      return;
    } catch (_) {}
  }
  // Fallback share options
  const choice = prompt("မျှဝေရန် ရွေးချယ်ပါ:\n1 = Facebook\n2 = Telegram\n3 = Viber\n4 = Copy Link", "4");
  const encoded = encodeURIComponent(shareUrl);
  const text = encodeURIComponent(shareText);
  if (choice === "1") window.open(`https://www.facebook.com/sharer/sharer.php?u=${encoded}`, "_blank");
  else if (choice === "2") window.open(`https://t.me/share/url?url=${encoded}&text=${text}`, "_blank");
  else if (choice === "3") window.open(`viber://forward?text=${text}%20${encoded}`, "_blank");
  else {
    await navigator.clipboard.writeText(shareUrl);
    showToast("လင့်ခ်ကို Copy ကူးပြီးပါပြီ!");
  }
}

let deepLinkHandled = false;
function checkDeepLink() {
  if (deepLinkHandled) return;
  const hash = window.location.hash;
  if (!hash.startsWith("#item=")) return;
  const id = hash.replace("#item=", "");
  const isProd = !!allProducts[id];
  const item = allListings[id] || allProducts[id];
  if (!item || item.is_hidden) return;
  deepLinkHandled = true;
  openFullDetailModal(id, item, isProd);
}

async function openUnlockFlow(itemId) {
  pendingUnlockId = itemId;
  const savedCode = localStorage.getItem("htd_voucher_code");
  if (savedCode) {
    const ok = await consumeVoucherCredit(savedCode, itemId, true);
    if (ok) return;
  }
  const msgEl = document.getElementById("voucherMsg");
  if (msgEl) msgEl.textContent = "";
  document.getElementById("voucherModal")?.classList.add("open");
  pushModalState("voucherModal");
}

async function consumeVoucherCredit(code, itemId, silent = false) {
  const clean = code.trim().toUpperCase();
  const vRef = ref(db, `vouchers/${clean}`);
  const snap = await get(vRef);
  const msgEl = document.getElementById("voucherMsg");
  if (!snap.exists()) {
    if (!silent && msgEl) msgEl.textContent = "Access Code မမှန်ကန်ပါ။";
    return false;
  }
  const v = snap.val();
  const now = Date.now();
  const activatedAt = v.activated_at || now;
  const expiresAt = activatedAt + (v.duration_hours || 48) * 3600 * 1000;

  if (now > expiresAt) {
    if (!silent && msgEl) msgEl.textContent = "ဤ Code သည် သက်တမ်းကုန်ဆုံးသွားပါပြီ။";
    return false;
  }
  if (v.max_views > 0 && (v.used_views || 0) >= v.max_views) {
    if (!silent && msgEl) msgEl.textContent = "ဤ Code ၏ ကြည့်ရှုခွင့် ပြည့်သွားပါပြီ။";
    return false;
  }

  await update(vRef, { activated_at: activatedAt, used_views: (v.used_views || 0) + 1 });
  localStorage.setItem("htd_voucher_code", clean);
  if (v.max_views === 0) {
    localStorage.setItem("htd_active_pass", JSON.stringify({ code: clean, expiresAt, unlimitedTime: true }));
  }
  if (itemId) addUnlockedItem(itemId);
  popModalState("voucherModal");
  showToast("အောင်မြင်စွာ ဖွင့်လိုက်ပါပြီ!");
  renderCards();
  return true;
}

document.getElementById("activateVoucherBtn")?.addEventListener("click", () => {
  const code = document.getElementById("voucherCodeInput")?.value || "";
  if (code.trim()) consumeVoucherCredit(code, pendingUnlockId, false);
});
document.getElementById("voucherStatusBtn")?.addEventListener("click", () => {
  pendingUnlockId = null;
  document.getElementById("voucherModal")?.classList.add("open");
  pushModalState("voucherModal");
});
document.getElementById("closeVoucherModal")?.addEventListener("click", () => {
  popModalState("voucherModal");
});

function switchModule(mod, cat = "all") {
  currentModule = mod;
  currentCategory = cat;
  currentSubFilter = "all";
  showAllCategories = false;
  document.querySelectorAll(".nav-item").forEach((n) => {
    n.classList.toggle("active", n.dataset.module === mod);
  });
  renderCategoryGrid();
  renderCards();
}
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.onclick = () => switchModule(btn.dataset.module);
});
let searchTimer = null;
document.getElementById("searchInput")?.addEventListener("input", (e) => {
  const value = e.target.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    searchQuery = value;
    renderCards();
  }, 250);
});

// Luxury Harmonic Notification Chime (Web Audio API - Loud, Warm & Crystal Clear)
let sharedAudioCtx = null;
function unlockLuxuryAudio() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === "suspended") sharedAudioCtx.resume();
  } catch (_) {}
}
["pointerdown", "touchstart", "keydown"].forEach((evt) => {
  window.addEventListener(evt, unlockLuxuryAudio, { passive: true });
});

function playLuxuryNotificationSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === "suspended") sharedAudioCtx.resume();

    const ctx = sharedAudioCtx;
    const now = ctx.currentTime;

    // DynamicsCompressor boosts clarity & loudness cleanly without distortion
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-18, now);
    compressor.knee.setValueAtTime(12, now);
    compressor.ratio.setValueAtTime(6, now);
    compressor.attack.setValueAtTime(0.003, now);
    compressor.release.setValueAtTime(0.25, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.95, now);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Luxury Concierge Crystal Arpeggio (Fmaj9 shimmer: F4 -> A4 -> C5 -> E5 -> G5)
    const notes = [
      { freq: 349.23, delay: 0.00, dur: 1.15, vol: 0.42 },
      { freq: 440.00, delay: 0.08, dur: 1.10, vol: 0.40 },
      { freq: 523.25, delay: 0.16, dur: 1.15, vol: 0.45 },
      { freq: 659.25, delay: 0.24, dur: 1.25, vol: 0.48 },
      { freq: 783.99, delay: 0.34, dur: 1.45, vol: 0.52 }
    ];

    notes.forEach((n) => {
      const start = now + n.delay;

      // Fundamental warm crystal tone
      const oscMain = ctx.createOscillator();
      oscMain.type = "sine";
      oscMain.frequency.setValueAtTime(n.freq, start);

      // Soft harmonic overtone (octave shimmer)
      const oscHarm = ctx.createOscillator();
      oscHarm.type = "triangle";
      oscHarm.frequency.setValueAtTime(n.freq * 2, start);

      const envMain = ctx.createGain();
      envMain.gain.setValueAtTime(0.0001, start);
      envMain.gain.linearRampToValueAtTime(n.vol, start + 0.018);
      envMain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);

      const envHarm = ctx.createGain();
      envHarm.gain.setValueAtTime(0.0001, start);
      envHarm.gain.linearRampToValueAtTime(n.vol * 0.22, start + 0.012);
      envHarm.gain.exponentialRampToValueAtTime(0.0001, start + n.dur * 0.65);

      oscMain.connect(envMain);
      oscHarm.connect(envHarm);
      envMain.connect(compressor);
      envHarm.connect(compressor);

      oscMain.start(start);
      oscHarm.start(start);
      oscMain.stop(start + n.dur + 0.05);
      oscHarm.stop(start + n.dur + 0.05);
    });
  } catch (_) {}
}

// Live Chat & Unread Notification Counter
const chatBox = document.getElementById("chatBox");
const chatUnreadBadge = document.getElementById("chatUnreadBadge");
let lastSeenAdminTs = Number(localStorage.getItem("htd_last_seen_admin_ts") || "0");
let knownAdminMsgKeys = new Set();
let initialChatLoaded = false;

function updateChatUnreadBadge(count) {
  if (!chatUnreadBadge) return;
  if (count > 0) {
    chatUnreadBadge.textContent = count > 99 ? "99+" : String(count);
    chatUnreadBadge.classList.add("show");
  } else {
    chatUnreadBadge.textContent = "0";
    chatUnreadBadge.classList.remove("show");
  }
}

function markAdminMessagesRead() {
  lastSeenAdminTs = Date.now();
  localStorage.setItem("htd_last_seen_admin_ts", String(lastSeenAdminTs));
  updateChatUnreadBadge(0);
}

document.getElementById("chatFab")?.addEventListener("click", () => {
  unlockLuxuryAudio();
  const isNowOpen = chatBox?.classList.toggle("open");
  if (isNowOpen) {
    markAdminMessagesRead();
    const msgsEl = document.getElementById("chatMessages");
    if (msgsEl) msgsEl.scrollTop = msgsEl.scrollHeight;
  }
});
document.getElementById("closeChatBtn")?.addEventListener("click", () => chatBox?.classList.remove("open"));

const chatMessagesEl = document.getElementById("chatMessages");
onValue(ref(db, `chats/${guestId}/messages`), (snap) => {
  const msgs = snap.val();
  if (!msgs || !chatMessagesEl) return;

  chatMessagesEl.innerHTML = `<div class="msg admin">မင်္ဂလာပါ 🙏 ဟင်္သာတ Portal Admin ပါ။ သိလိုတာရှိရင် မေးမြန်းနိုင်ပါတယ်။</div>`;

  let unreadCount = 0;
  let hasNewAdminArrival = false;
  const isChatOpen = chatBox?.classList.contains("open");

  Object.entries(msgs).forEach(([key, m]) => {
    const div = document.createElement("div");
    div.className = `msg ${m.sender === "admin" ? "admin" : "user"}`;
    div.textContent = m.text;
    chatMessagesEl.appendChild(div);

    if (m.sender === "admin") {
      if (!knownAdminMsgKeys.has(key)) {
        knownAdminMsgKeys.add(key);
        if (initialChatLoaded) {
          hasNewAdminArrival = true;
        }
      }
      if (!isChatOpen && (Number(m.ts) || 0) > lastSeenAdminTs) {
        unreadCount += 1;
      }
    }
  });

  initialChatLoaded = true;
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;

  if (isChatOpen) {
    markAdminMessagesRead();
    if (hasNewAdminArrival) playLuxuryNotificationSound();
  } else {
    updateChatUnreadBadge(unreadCount);
    if (hasNewAdminArrival) {
      playLuxuryNotificationSound();
      showToast(`💬 Admin ထံမှ စာအသစ် (${unreadCount || 1}) စောင် ရောက်နေပါသည်`);
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        const body = "Admin ထံမှ စာအသစ် ရောက်ပါသည်";
        navigator.serviceWorker?.ready
          .then((reg) => reg.showNotification("Hinthada", { body, icon: "/icons/icon-192.png" }))
          .catch(() => { try { new Notification("Hinthada", { body }); } catch (_) {} });
      }
    }
  }
});

document.getElementById("chatForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("chatInput");
  const text = input?.value.trim();
  if (!text) return;
  const now = Date.now();
  const recent = (() => {
    try { return JSON.parse(localStorage.getItem("htd_chat_times") || "[]"); }
    catch (_) { return []; }
  })().filter((ts) => now - ts < 60000);
  if (recent.length >= 8) {
    showToast("စာပို့တာ ခဏစောင့်ပါ။ တစ်မိနစ်အတွင်း အကြိမ်ရေ ပြည့်သွားပါပြီ။");
    return;
  }
  recent.push(now);
  localStorage.setItem("htd_chat_times", JSON.stringify(recent));
  input.value = "";

  try {
    await push(ref(db, `chats/${guestId}/messages`), { sender: "user", text, ts: Date.now() });
    await update(ref(db, `chats/${guestId}`), { lastUpdated: Date.now() });
  } catch (err) {
    console.error("Chat save failed:", err);
    showToast("Website မှာ စာမပေါ်သေးပါ။ Telegram သို့ ပို့နေပါသည်။");
  }

  fetch("/api/telegram", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ guestId, text })
  }).catch(() => {
    showToast("Telegram ပို့မရပါ။");
  });
});

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

async function enableWebPush() {
  if (!VAPID_PUBLIC_KEY || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
      });
    }
    await fetch("/api/push-subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...sub.toJSON(), guestId, role: "guest" })
    });
  } catch (_) {}
}

// Init
updateCartBadge();
renderCitySelector();
enableWebPush();
renderCategoryGrid();
renderSmartFilterBar();
renderRecentStrip();
renderCards();

// Logo 3-Tap Admin Shortcut & Watermark
(() => {
  const headerLogo = document.querySelector("#brandLogoArea img, header img");
  if (!headerLogo) return;
  document.documentElement.style.setProperty("--bg-logo", `url("${headerLogo.src}")`);

  const tapArea = document.getElementById("brandLogoArea") || headerLogo.parentElement;
  if (!tapArea) return;
  tapArea.style.cursor = "pointer";
  tapArea.style.userSelect = "none";

  let logoTapCount = 0;
  let logoTapTimer = null;

  tapArea.addEventListener("click", (e) => {
    e.preventDefault();
    logoTapCount++;
    clearTimeout(logoTapTimer);
    if (logoTapCount >= 3) {
      logoTapCount = 0;
      window.location.href = "/admin.html";
    } else {
      logoTapTimer = setTimeout(() => {
        logoTapCount = 0;
      }, 1500);
    }
  });
})();
// Always-Visible App Install Button & Guide Modal
function openInstallGuideModal() {
  const existing = document.getElementById("installGuideModal");
  if (existing) existing.remove();

  const modal = document.createElement("div");
  modal.id = "installGuideModal";
  pushModalState("installGuideModal");
  modal.style.cssText =
    "position:fixed; inset:0; background:rgba(15,23,42,0.65); z-index:1000; display:flex; align-items:center; justify-content:center; padding:16px;";

  modal.innerHTML = `
    <div style="background:var(--card-solid); color:var(--text); border:1px solid var(--border); border-radius:18px; max-width:390px; width:100%; padding:20px; box-shadow:0 14px 34px rgba(0,0,0,0.28);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <h3 style="margin:0; color:var(--primary); font-size:1.05rem;">📲 ဖုန်းထဲ App အဖြစ် ထည့်သွင်းနည်း</h3>
        <button type="button" id="closeInstallGuideBtn" class="vivid-close-btn" style="position:static; float:none;">✕</button>
      </div>
      <div class="info-box" style="margin-bottom:8px;">
        <b>🤖 Android ဖုန်း (Chrome Browser):</b><br>
        1. ညာဘက်အပေါ်ထောင့်ရှိ <b>အစက် ၃ စက် (⋮)</b> ကို နှိပ်ပါ။<br>
        2. <b>"Install app"</b> သို့မဟုတ် <b>"Add to Home screen"</b> ကို ရွေးပါ။
      </div>
      <div class="info-box" style="margin-bottom:10px;">
        <b>🍎 iPhone / iPad (Safari Browser):</b><br>
        1. အောက်ခြေအလယ်ရှိ <b>Share ခလုတ် (⬆️)</b> ကို နှိပ်ပါ။<br>
        2. <b>"Add to Home Screen"</b> ကို နှိပ်ပြီး Add လုပ်ပါ။
      </div>
      <p style="font-size:0.78rem; color:var(--muted); margin:0 0 12px;">
        * Messenger / Facebook ထဲမှ ဖွင့်ထားပါက Chrome သို့မဟုတ် Safari ဖြင့် အရင်ဖွင့်ပြီး ထည့်သွင်းပါ။
      </p>
      <button type="button" id="okInstallGuideBtn" class="primary-full-btn">နားလည်ပါပြီ</button>
    </div>
  `;
  document.body.appendChild(modal);
  document.getElementById("closeInstallGuideBtn").onclick = () => modal.remove();
  document.getElementById("okInstallGuideBtn").onclick = () => modal.remove();
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.remove();
  });
}

(function initAppInstallUI() {
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const strip = document.getElementById("appInstallStrip");
  /* Keep visible on mobile */
  document.getElementById("installAppMainBtn")?.addEventListener("click", async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      if (choice.outcome === "accepted" && strip) strip.style.display = "none";
    } else {
      openInstallGuideModal();
    }
  });
})();


// ==========================================
// STOREFRONT 14 EXTENDED PRODUCT FEATURES
// ==========================================
window.getEffectiveProductPrice = function(p, qty = 1) {
  let base = Number(p.price || 0);
  if (p.promo_end) {
    const endTs = Date.parse(p.promo_end);
    if (!Number.isNaN(endTs) && Date.now() > endTs && Number(p.original_price || 0) > base) {
      base = Number(p.original_price);
    }
  }
  const wMin = Number(p.wholesale_min_qty || 0);
  const wPrice = Number(p.wholesale_price || 0);
  if (wMin > 0 && wPrice > 0 && qty >= wMin) {
    return wPrice;
  }
  return base;
};

window.renderExtendedProductSpecsHTML = function(p) {
  if (!p) return "";
  const badges = [];
  if (p.stock_type === "preorder") {
    badges.push(`<span style="background:#FEF3C7; color:#B45309; padding:3px 8px; border-radius:999px; font-size:0.75rem; font-weight:700;">⏳ Pre-order${p.lead_time ? " (" + p.lead_time + ")" : ""}</span>`);
  } else {
    badges.push(`<span style="background:#DCFCE7; color:#15803D; padding:3px 8px; border-radius:999px; font-size:0.75rem; font-weight:700;">✅ Ready Stock</span>`);
  }
  badges.push(
    p.delivery_scope === "nationwide"
      ? `<span style="background:#DBEAFE; color:#1D4ED8; padding:3px 8px; border-radius:999px; font-size:0.75rem; font-weight:700;">🇲🇲 တစ်နိုင်ငံလုံးပို့နိုင်</span>`
      : `<span style="background:#F1F5F9; color:#334155; padding:3px 8px; border-radius:999px; font-size:0.75rem; font-weight:700;">🏙️ ဟင်္သာတမြို့တွင်းသာ</span>`
  );
  if (Array.isArray(p.handling_tags)) {
    p.handling_tags.forEach((t) => {
      badges.push(`<span style="background:#FEE2E2; color:#B91C1C; padding:3px 8px; border-radius:999px; font-size:0.75rem; font-weight:700;">${t}</span>`);
    });
  }

  let promoHtml = "";
  if (p.promo_end) {
    const endTs = Date.parse(p.promo_end);
    if (!Number.isNaN(endTs) && endTs > Date.now()) {
      const hrs = Math.max(1, Math.round((endTs - Date.now()) / 3600000));
      promoHtml = `<div style="background:#FFF1F2; border:1px solid #FECDD3; color:#BE123C; padding:6px 10px; border-radius:8px; font-size:0.8rem; font-weight:800; margin:6px 0;">⏰ Flash Sale လျှော့ဈေး ပြီးဆုံးရန် ${hrs} နာရီသာ လိုပါတော့သည်!</div>`;
    }
  }

  let highlightsHtml = "";
  if (Array.isArray(p.highlights) && p.highlights.length) {
    highlightsHtml = `<div style="background:#F0FDF4; border:1px solid #BBF7D0; border-radius:8px; padding:8px 10px; margin:8px 0; font-size:0.82rem; color:#166534;">` +
      p.highlights.map((h) => `<div>✔ ${h}</div>`).join("") + `</div>`;
  }

  const rows = [];
  if (p.brand) rows.push(`<div><b>🏷️ Brand:</b> ${p.brand}</div>`);
  if (p.origin) rows.push(`<div><b>🌍 မူရင်းဒေသ:</b> ${p.origin}</div>`);
  if (p.unit) rows.push(`<div><b>⚖️ ယူနစ်/အလေးချိန်:</b> ${p.unit}</div>`);
  if (p.wholesale_min_qty > 0 && p.wholesale_price > 0) {
    rows.push(`<div><b>📦 လက်ကားဈေး:</b> ${p.wholesale_min_qty} ခုနှင့်အထက် ဝယ်ယူပါက ၁ ခုလျှင် <span style="color:#15803D; font-weight:800;">${Number(p.wholesale_price).toLocaleString()} ကျပ်</span></div>`);
  }
  if (p.min_qty > 1 || p.max_qty > 0) {
    rows.push(`<div><b>🔢 မှာယူနိုင်မှု:</b> အနည်းဆုံး ${p.min_qty || 1} ခု${p.max_qty > 0 ? " / အများဆုံး " + p.max_qty + " ခု" : ""}</div>`);
  }
  if (p.warranty) rows.push(`<div><b>🛡️ အာမခံ/လဲလှယ်ခွင့်:</b> ${p.warranty}</div>`);
  if (p.storage_info) rows.push(`<div><b>ℹ️ ထိန်းသိမ်းပုံ/ပါဝင်ပစ္စည်း:</b> ${p.storage_info}</div>`);

  let addonsHtml = "";
  if (Array.isArray(p.addons) && p.addons.length) {
    addonsHtml = `<div style="margin-top:8px; padding:8px 10px; background:#EFF6FF; border-radius:8px;">
      <div style="font-size:0.8rem; font-weight:800; color:#1E3A8A; margin-bottom:4px;">➕ အပိုထည့်စရာများ ရွေးချယ်ရန် (Paid Add-ons):</div>
      ${p.addons.map((a, idx) => `
        <label style="display:flex; align-items:center; gap:6px; font-size:0.82rem; margin:4px 0; cursor:pointer;">
          <input type="checkbox" class="pd-addon-chk" data-addon-name="${a.name}" data-addon-price="${a.price}" />
          <span>${a.name} <b>(+${Number(a.price).toLocaleString()} ကျပ်)</b></span>
        </label>
      `).join("")}
    </div>`;
  }

  let videoHtml = "";
  if (p.video_url) {
    videoHtml = `<div style="margin-top:8px;"><a href="${p.video_url}" target="_blank" rel="noopener" style="display:inline-flex; align-items:center; gap:6px; background:#0F172A; color:#fff; padding:6px 12px; border-radius:8px; font-size:0.8rem; font-weight:700; text-decoration:none;">🎬 ပစ္စည်းအစစ် Video ကြည့်ရန်</a></div>`;
  }

  return `
    <div style="margin:8px 0;">
      <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:6px;">${badges.join("")}</div>
      ${promoHtml}
      ${highlightsHtml}
      ${rows.length ? `<div style="font-size:0.82rem; color:#334155; display:grid; gap:4px; background:#F8FAFC; padding:8px 10px; border-radius:8px; border:1px solid #E2E8F0;">${rows.join("")}</div>` : ""}
      ${addonsHtml}
      ${videoHtml}
    </div>
  `;
};


// ==========================================
// UNIFIED REAL-TIME CATEGORY SYNC (STOREFRONT)
// ==========================================
let storefrontDynamicCats = window.storefrontDynamicCats;

function getSmartCategoryIcon(catName) {
  const c = String(catName || "");
  if (c.includes("အစား") || c.includes("မုန့်") || c.includes("သောက်")) return "🍱";
  if (c.includes("ဒေသ") || c.includes("ဆန်") || c.includes("ငါးပိ")) return "🌾";
  if (c.includes("အဝတ်") || c.includes("အလှ") || c.includes("ဖက်ရှင်")) return "👗";
  if (c.includes("လျှပ်စစ်") || c.includes("ဖုန်း") || c.includes("နာရီ")) return "📱";
  if (c.includes("ဆေး") || c.includes("ကျန်းမာ")) return "💊";
  if (c.includes("ကလေး") || c.includes("အရုပ်")) return "🧸";
  if (c.includes("အိမ်") || c.includes("မီးဖို")) return "🏠";
  if (c.includes("Delivery") || c.includes("ပို့ဆောင်")) return "🛵";
  return "🛍️";
}

function productMatchesCategory(product, selectedCat) {
  if (!selectedCat || selectedCat === "all" || selectedCat === "အားလုံး") return true;
  const target = String(selectedCat).trim();
  const rawList = Array.isArray(product.categories)
    ? product.categories
    : product.category
    ? [product.category]
    : [];
  const targetParts = target.split("/").map((s) => s.trim()).filter(Boolean);
  return rawList.some((c) => {
    const val = String(c || "").trim();
    if (!val) return false;
    if (val === target || val.includes(target) || target.includes(val)) return true;
    const valParts = val.split("/").map((s) => s.trim()).filter(Boolean);
    return targetParts.some((tp) => valParts.includes(tp));
  });
}

window.renderUnifiedStorefrontCategories = function() {
  const grid = document.getElementById("ecomCategoryGrid") || document.querySelector(".ecom-cat-grid, .cat-grid");
  if (!grid) return;

  const list = Array.isArray(window.allProductsList) ? window.allProductsList : [];
  const activeCat = window.currentEcomCategory || "all";

  const allCard = `
    <div class="ecom-cat-card cat-card ${activeCat === "all" ? "active" : ""}" data-cat="all" style="cursor:pointer;">
      <span class="cat-badge">${list.length}</span>
      <div class="cat-icon">✨</div>
      <div class="cat-label">အားလုံး</div>
    </div>
  `;

  const catCards = storefrontDynamicCats.map((cat) => {
    const count = list.filter((p) => productMatchesCategory(p, cat)).length;
    const isActive = activeCat === cat;
    return `
      <div class="ecom-cat-card cat-card ${isActive ? "active" : ""}" data-cat="${esc(cat)}" style="cursor:pointer;">
        <span class="cat-badge">${count}</span>
        <div class="cat-icon">${getSmartCategoryIcon(cat)}</div>
        <div class="cat-label">${esc(cat)}</div>
      </div>
    `;
  }).join("");

  grid.innerHTML = allCard + catCards;

  grid.querySelectorAll("[data-cat]").forEach((card) => {
    card.addEventListener("click", () => {
      window.currentEcomCategory = card.dataset.cat;
      window.renderUnifiedStorefrontCategories();
      if (typeof window.renderEcomProducts === "function") window.renderEcomProducts();
      else if (typeof renderProducts === "function") renderProducts();
    });
  });
};

if (typeof onValue === "function" && typeof ref === "function" && typeof db !== "undefined") {
  onValue(ref(db, "settings/ecom_categories"), (snap) => {
    const val = snap.val();
    if (Array.isArray(val) && val.length) {
      storefrontDynamicCats = val.filter(Boolean);
    } else if (val && typeof val === "object") {
      storefrontDynamicCats = Object.values(val).filter(Boolean);
    }
    window.renderUnifiedStorefrontCategories();
  });
}


// ==========================================

// ==========================================

// =========================================================
// CLEAN TWO-TIER STOREFRONT ENGINE (MAIN + SUB-CATEGORIES)
// =========================================================
window.__STORE_CATEGORY_TREE = {
  "အစားအသောက်": ["ကိတ်မုန့်", "အအေး/ကော်ဖီ", "ထမင်း/ဟင်း", "အကြော်/အကင်", "မုန့်မျိုးစုံ"],
  "ဒေသထွက်ကုန်": ["ငါးပိ/ငါးခြောက်", "ဆန်/ဆီ/ပဲ", "ဟင်္သာတဒေသထွက်မုန့်"],
  "အဝတ်အထည်": ["အမျိုးသမီးဝတ်", "အမျိုးသားဝတ်", "ကလေးဝတ်", "ဖိနပ်/အိတ်"],
  "လျှပ်စစ်/ဖုန်း": ["ဖုန်းနှင့်ဆက်စပ်ပစ္စည်း", "အိမ်သုံးလျှပ်စစ်ပစ္စည်း", "နာရီ/Gadget"],
  "အထွေထွေပစ္စည်း": ["အလှကုန်/တစ်ကိုယ်ရည်သုံး", "အိမ်သုံးပစ္စည်း", "လက်ဆောင်ပစ္စည်း"],
  "Delivery": ["မြို့တွင်းအမြန်ပို့", "အဝေးပြေးကားဂိတ်ပို့"]
};
window.__activeShopSubCat = "all";

window.normalizeCatLabel = function(c) {
  const s = String(c || "").trim();
  if (s === "အဝတ်အထည်/အလှအပ") return "အဝတ်အထည်";
  return s;
};

window.resolveProductMainAndSub = function(p) {
  const tree = window.__STORE_CATEGORY_TREE || {};
  const raw = Array.isArray(p?.categories) ? p.categories : p?.category ? [p.category] : [];
  let main = p?.main_category || "";
  let sub = p?.sub_category || "";

  if (!main) {
    for (const c of raw) {
      const norm = window.normalizeCatLabel(c);
      if (tree[norm]) { main = norm; break; }
    }
    for (const c of raw) {
      const norm = window.normalizeCatLabel(c);
      if (!tree[norm]) {
        for (const [mKey, subList] of Object.entries(tree)) {
          if (Array.isArray(subList) && subList.includes(norm)) {
            if (!main) main = mKey;
            if (!sub) sub = norm;
            break;
          }
        }
      }
    }
  }
  return { main, sub };
};

window.productMatchesCategory = function(product, catIdOrObj) {
  const rawTarget = typeof catIdOrObj === "object" && catIdOrObj !== null
    ? (catIdOrObj.id || catIdOrObj.label || "")
    : String(catIdOrObj || "");
  const cleanTarget = rawTarget.replace(/^[^\w\u1000-\u109F]+/, "").trim();
  if (!cleanTarget || cleanTarget === "all" || cleanTarget === "အားလုံး") return true;

  const idToMain = {
    food: "အစားအသောက်",
    local_product: "ဒေသထွက်ကုန်",
    fashion: "အဝတ်အထည်",
    electronics: "လျှပ်စစ်/ဖုန်း",
    general: "အထွေထွေပစ္စည်း",
    delivery: "Delivery"
  };
  const targetMain = idToMain[cleanTarget] || window.normalizeCatLabel(cleanTarget);
  const { main, sub } = window.resolveProductMainAndSub(product);
  const allProdCats = [
    main,
    sub,
    ...(Array.isArray(product?.categories) ? product.categories : product?.category ? [product.category] : [])
  ].map((x) => window.normalizeCatLabel(x)).filter(Boolean);

  return allProdCats.includes(targetMain);
};

window.renderDirShopChildPills = function() {
  const bar = document.getElementById("smartFilterBar");
  if (!bar) return;
  let dirSubRow = document.getElementById("dirShopChildPillRow");

  if (currentModule === "shop" || currentCategory === "all" || currentSubFilter === "all") {
    if (dirSubRow) dirSubRow.remove();
    window.__activeDirShopChild = "all";
    return;
  }

  const normKey = window.normalizeAppDirKey ? window.normalizeAppDirKey(currentCategory) : currentCategory;
  const tree = window.__DIR_TREES?.[normKey] || {};
  const cleanSelected = splitIconAndText(currentSubFilter).text.toLowerCase();
  let matchedSubs = Array.isArray(tree[currentSubFilter]) ? tree[currentSubFilter] : null;
  if (!matchedSubs) {
    for (const [k, arr] of Object.entries(tree)) {
      if (splitIconAndText(k).text.toLowerCase() === cleanSelected && Array.isArray(arr)) {
        matchedSubs = arr;
        break;
      }
    }
  }

  const dynamicSubsFromListings = [];
  Object.values(allListings || {}).forEach((item) => {
    if (!item || item.is_hidden || item.category !== currentCategory) return;
    const ex = item.extra || {};
    const mName = splitIconAndText(ex.main_sub_category || "").text.toLowerCase();
    if (mName === cleanSelected && ex.sub_sub_category) {
      dynamicSubsFromListings.push(ex.sub_sub_category.trim());
    }
  });

  const subs = [...new Set([...(matchedSubs || []), ...dynamicSubsFromListings])].filter((x) => x && x !== "_empty");
  if (!subs.length) {
    if (dirSubRow) dirSubRow.remove();
    window.__activeDirShopChild = "all";
    return;
  }

  if (!dirSubRow) {
    dirSubRow = document.createElement("div");
    dirSubRow.id = "dirShopChildPillRow";
    dirSubRow.style.cssText = "display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin:8px 0 10px; padding:8px 10px; background:rgba(15,61,110,0.06); border:1px solid rgba(15,61,110,0.18); border-radius:12px;";
    bar.insertAdjacentElement("afterend", dirSubRow);
  }

  const activeChild = window.__activeDirShopChild || "all";
  const allPills = ["all", ...subs];
  dirSubRow.innerHTML = `<span style="font-size:0.75rem; font-weight:800; color:#0F3D6E; margin-right:2px;">📂 ကဏ္ဍခွဲ:</span>` +
    allPills.map((c) => {
      const isAll = c === "all";
      const isAct = activeChild === c;
      return `<button type="button" class="sub-chip ${isAct ? "active" : ""}" data-dir-child="${escapeHtml(c)}">${isAll ? "✨ အားလုံး" : escapeHtml(c)}</button>`;
    }).join("");

  dirSubRow.querySelectorAll("[data-dir-child]").forEach((btn) => {
    btn.onclick = () => {
      window.__activeDirShopChild = btn.dataset.dirChild;
      window.renderDirShopChildPills();
      renderCards();
    };
  });
};

window.renderShopSubCategoryPills = function() {
  if (typeof window.renderDirShopChildPills === "function") window.renderDirShopChildPills();
  const bar = document.getElementById("smartFilterBar");
  if (!bar) return;

  let pillRow = document.getElementById("shopSubCatPillRow");
  if (currentModule !== "shop" || currentCategory === "all") {
    if (pillRow) pillRow.remove();
    window.__activeShopSubCat = "all";
    return;
  }

  const idToMain = {
    food: "အစားအသောက်",
    local_product: "ဒေသထွက်ကုန်",
    fashion: "အဝတ်အထည်",
    electronics: "လျှပ်စစ်/ဖုန်း",
    general: "အထွေထွေပစ္စည်း",
    delivery: "Delivery"
  };
  const activeMain = idToMain[currentCategory] || currentCategory;
  const subs = (window.__STORE_CATEGORY_TREE?.[activeMain] || []).filter((x) => x !== "_empty");
  if (!subs.length) {
    if (pillRow) pillRow.remove();
    return;
  }

  if (!pillRow) {
    pillRow = document.createElement("div");
    pillRow.id = "shopSubCatPillRow";
    pillRow.style.cssText = "display:flex; flex-wrap:wrap; gap:6px; width:100%; margin-top:8px; padding-top:8px; border-top:1px dashed #CBD5E1;";
    bar.parentElement?.insertBefore(pillRow, bar.nextSibling);
  }

  const prods = Object.values(allProducts || {}).filter((p) => p && !p.is_hidden && matchesCity(p));
  const mainProds = prods.filter((p) => window.resolveProductMainAndSub(p).main === activeMain);

  const items = ["all", ...subs];
  pillRow.innerHTML = items.map((s) => {
    const isAll = s === "all";
    const active = window.__activeShopSubCat === s;
    const cnt = isAll
      ? mainProds.length
      : mainProds.filter((p) => {
          const r = window.resolveProductMainAndSub(p);
          return r.sub === s || (Array.isArray(p.categories) && p.categories.includes(s));
        }).length;
    return `
      <button type="button" class="sub-chip ${active ? "active" : ""}" data-shop-sub="${escapeHtml(s)}">
        ${isAll ? `✨ အားလုံး (${cnt})` : `${escapeHtml(s)} (${cnt})`}
      </button>
    `;
  }).join("");

  pillRow.querySelectorAll("[data-shop-sub]").forEach((btn) => {
    btn.onclick = () => {
      window.__activeShopSubCat = btn.dataset.shopSub;
      window.renderShopSubCategoryPills();
      renderCards();
    };
  });
};

// Hook into renderSmartFilterBar & renderCards so sub-category pills always stay synced
const _origRenderSmartFilterBar = renderSmartFilterBar;
renderSmartFilterBar = function(...args) {
  if (window.__prevCatForShopSub !== currentCategory) {
    window.__prevCatForShopSub = currentCategory;
    window.__activeShopSubCat = "all";
  }
  const r = _origRenderSmartFilterBar.apply(this, args);
  window.renderShopSubCategoryPills();
  return r;
};

// Listen to Firebase category tree & auto-migrate existing products
onValue(ref(db, "settings/ecom_category_tree"), (snap) => {
  const val = snap.val();
  if (val && typeof val === "object") {
    window.__STORE_CATEGORY_TREE = val;
  }
  if (currentModule === "shop") {
    renderCategoryGrid();
    renderCards();
  }
});

onValue(ref(db, "products"), (snap) => {
  const obj = snap.val() || {};
  Object.entries(obj).forEach(([pid, p]) => {
    if (!p || typeof p !== "object") return;
    const { main, sub } = window.resolveProductMainAndSub(p);
    if (main && (!p.main_category || !(p.categories || []).includes(main))) {
      const merged = [...new Set([main, sub, ...(Array.isArray(p.categories) ? p.categories : [])].filter(Boolean))];
      update(ref(db, `products/${pid}`), {
        main_category: main,
        sub_category: sub || p.sub_category || "",
        category: main,
        categories: merged
      }).catch(() => {});
    }
  });
});


// Sync Directory Two-Tier Trees for ALL Categories into Buyer Storefront
window.__DIR_TREES = {
  ambulance: {
    "🚑 ၂၄ နာရီ အရေးပေါ်": ["အခမဲ့ လူနာတင်ယာဉ်", "အောက်ဆီဂျင် အကူအညီ"],
    "🏥 နယ်ဝေးပို့ဆောင်ရေး": ["ရန်ကုန်/ပုသိမ် လူနာပို့"]
  },
  hospital: {
    "🚨 ၂၄ နာရီ အရေးပေါ်": ["အရေးပေါ်ကုသမှု", "လူနာတင်ယာဉ်ချိတ်ဆက်"],
    "🩺 ပြင်ပလူနာ (OPD)": ["အထွေထွေရောဂါကု", "အထူးကုပြင်ပလူနာ", "ကလေးအထူးကု"],
    "🧪 ဓာတ်ခွဲခန်း / X-Ray": ["သွေးစစ်ဓာတ်ခွဲခန်း", "X-Ray / Ultrasound"],
    "🛏️ အတွင်းလူနာ (IPD)": ["အထူးခန်း", "သာမန်လူနာဆောင်"],
    "💊 ၂၄ နာရီ ဆေးဆိုင်": ["ဆေးဝါးအစုံ"]
  },
  bus: {
    "🚌 ဟင်္သာတ ⇄ ရန်ကုန်": ["မနက်ပိုင်းကား", "ညပိုင်း VIP ကား"],
    "🚐 မြို့နယ်ချင်းဆက်": ["ပုသိမ် / မြန်အောင် / ကြံခင်း", "ဇလွန် / လေးမျက်နှာ"],
    "📦 ကုန်စည်နှင့်ပါဆယ်": ["အမြန်ချောပို့ / ပါဆယ်"]
  },
  restaurant: {
    "�� မြန်မာထမင်းဟင်း": ["ထမင်းဆိုင်", "ဟင်းမျိုးစုံ"],
    "🍜 တရုတ် / ရှမ်း / အကင်": ["ခေါက်ဆွဲ / ကြေးအိုး", "အကင် / ဟော့ပေါ့"],
    "🥗 မနက်စာ / လက်ဖက်ရည်": ["မုန့်ဟင်းခါး / နန်းကြီးသုပ်", "လက်ဖက်ရည်ဆိုင်"]
  },
  hotel: {
    "🏨 Hotel": ["Standard / Deluxe Room", "VIP / Suite Room"],
    "🛏️ တည်းခိုခန်း / Guest House": ["ရိုးရိုးခန်း", "Aircon ခန်း"]
  },
  cafe_drink: {
    "☕ Coffee": ["Hot Coffee", "Iced Coffee", "Espresso / Latte"],
    "🧋 Drink": ["Bubble Tea", "Fresh Juice", "Smoothie"],
    "🍿 Snack": ["ကိတ်မုန့် / ပေါင်မုန့်", "အကြော်အလှော်", "အချိုပွဲ"]
  },
  owai: {
    "🛺 မြို့တွင်းပြေးဆွဲ": ["ဂိတ်ထိုးအိုးဝေ", "ဖုန်းဆက်ခေါ်အိုးဝေ"],
    "🌙 ညပိုင်း / အရေးပေါ်": ["၂၄ နာရီ ခေါ်ဆိုနိုင်"]
  },
  shop_dir: {
    "💄 အလှကုန်": ["နှုတ်ခမ်းနီ/မိတ်ကပ်", "အသားအရေထိန်းသိမ်းမှု", "ရေမွှေး"],
    "🧴 လူသုံးကုန်": ["ဆပ်ပြာ/ခေါင်းလျှော်ရည်", "အိမ်သုံးပစ္စည်း"],
    "📱 Phone": ["ဖုန်းအရောင်းဆိုင်", "ဖုန်းပြုပြင်ရေး", "ဖုန်းအပိုပစ္စည်း"],
    "👗 အဝတ်အထည်": ["ပိုးထည်ချည်ထည်", "အမျိုးသမီးဝတ်", "အမျိုးသားဝတ်", "ကလေးဝတ်"],
    "💊 ဆေးဆိုင်": ["အနောက်တိုင်းဆေး", "တိုင်းရင်းဆေး"],
    "🎁 လက်ဆောင်/မုန့်": ["လက်ဆောင်ပစ္စည်း", "မုန့်မျိုးစုံ"]
  },
  bank_gov: {
    "🏦 ပုဂ္ဂလိကဘဏ်": ["KBZ / AYA / CB / UAB", "ATM ၂၄ နာရီ"],
    "🏛️ အစိုးရရုံး / ဌာနဆိုင်ရာ": ["အုပ်ချုပ်ရေးရုံး", "လျှပ်စစ် / စည်ပင် / ကျန်းမာရေး"]
  },
  jobs: {
    "�� အရောင်းနှင့်ဝန်ဆောင်မှု": ["အရောင်းဝန်ထမ်း", "စားပွဲထိုး / မီးဖိုချောင်"],
    "🖥️ ရုံးပိုင်းနှင့်ကျွမ်းကျင်": ["စာရင်းကိုင် / ကွန်ပျူတာ", "ယာဉ်မောင်း / စက်ပြင်"]
  },
  real_estate: {
    "🏷️ အရောင်း": ["မြေကွက်အရောင်း", "လုံးချင်းအိမ်အရောင်း"],
    "🔑 အငှား": ["အိမ်အငှား", "ဆိုင်ခန်း / အဆောင်အငှား"]
  },
  news: {
    "📢 မြို့တွင်းသတင်း": ["အထွေထွေသတင်း", "အသိပေးကြေညာချက်"]
  },
  events: {
    "🎉 ပွဲလမ်းသဘင်": ["ဘုရားပွဲ / ပျော်ပွဲရွှင်ပွဲ", "အလှူ / အခမ်းအနား"]
  },
  pagoda: {
    "🛕 ဘုရားစေတီ": ["သမိုင်းဝင်ဘုရားစေတီ", "ဘုန်းတော်ကြီးကျောင်း"]
  },
  attraction: {
    "🌳 လည်ပတ်စရာ": ["ပန်းခြံ / အပန်းဖြေနေရာ", "ရှုခင်းသာနေရာ"]
  },
  history: {
    "📖 သမိုင်းကြောင်း": ["မြို့သမိုင်း", "ထင်ရှားသောနေရာများ"]
  }
};
window.__DIR_SHOP_TREE = window.__DIR_TREES.shop_dir;

window.normalizeAppDirKey = function(catId) {
  const raw = String(catId || "").trim().toLowerCase();
  if (raw === "bank" || raw === "gov_office") return "bank_gov";
  if (raw === "realestate") return "real_estate";
  return raw;
};

function parseTreeSnap(val) {
  if (!val || typeof val !== "object") return null;
  const cleanTree = {};
  for (const [k, arr] of Object.entries(val)) {
    const list = Array.isArray(arr) ? arr : (arr && typeof arr === "object" ? Object.values(arr) : []);
    cleanTree[k] = list.map((x) => String(x || "").trim()).filter((x) => x && x !== "_empty");
  }
  return Object.keys(cleanTree).length ? cleanTree : null;
}

[
  ["shop_dir", "settings/dir_shop_category_tree"],
  ["cafe_drink", "settings/dir_cafe_category_tree"],
  ["hospital", "settings/dir_hospital_category_tree"]
].forEach(([catKey, fbPath]) => {
  onValue(ref(db, fbPath), (snap) => {
    const parsed = parseTreeSnap(snap.val());
    if (parsed) {
      window.__DIR_TREES[catKey] = parsed;
      if (catKey === "shop_dir") window.__DIR_SHOP_TREE = parsed;
    }
    if (window.normalizeAppDirKey(currentCategory) === catKey) {
      renderSmartFilterBar();
      renderCards();
    }
  });
});

onValue(ref(db, "settings/dir_category_trees"), (snap) => {
  const allTrees = snap.val();
  if (allTrees && typeof allTrees === "object") {
    Object.entries(allTrees).forEach(([k, treeObj]) => {
      const parsed = parseTreeSnap(treeObj);
      if (parsed) window.__DIR_TREES[k] = parsed;
    });
    if (currentCategory !== "all" && currentModule !== "shop") {
      renderSmartFilterBar();
      renderCards();
    }
  }
});
