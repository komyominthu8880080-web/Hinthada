import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, onValue, get, set, push, update } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig, PAYMENT_INFO, IMGBB_API_KEY } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// All Categories (Admin မှ ထပ်တိုးလိုက်သည်များပါ အလိုလို ပေါင်းထည့်မည်)
const BASE_CATEGORIES = [
  { id: "all", label: "✨ အားလုံး" },
  { id: "ambulance", label: "🚑 Ambulance" },
  { id: "hospital", label: "🏥 ဆေးရုံ/ဆေးခန်း" },
  { id: "bus", label: "🚌 ကားဂိတ်" },
  { id: "restaurant", label: "🍜 စားသောက်ဆိုင်" },
  { id: "hotel", label: "🏨 ဟိုတယ်" },
  { id: "shop_dir", label: "🏪 ဆိုင်များ" },
  { id: "news", label: "📢 မြို့တွင်းသတင်း" },
  { id: "jobs", label: "💼 အလုပ်အကိုင်" },
  { id: "realestate", label: "🏠 အိမ်ခြံမြေ" },
  { id: "events", label: "🎉 ပွဲလမ်းသဘင်" },
  { id: "pagoda", label: "🛕 ဘုရားစေတီ" },
  { id: "attraction", label: "🌳 လည်ပတ်စရာ" },
  { id: "history", label: "📖 သမိုင်းကြောင်း" },
  { id: "food", label: "🍱 အစားအသောက်" },
  { id: "local_product", label: "🌾 ဒေသထွက်ကုန်" },
  { id: "general", label: "📦 အထွေထွေပစ္စည်း" },
  { id: "delivery", label: "🛵 Delivery" }
];

let allCategoriesList = [...BASE_CATEGORIES];
let currentModule = "directory";
let currentCategory = "all";
let searchQuery = "";
let allListings = JSON.parse(localStorage.getItem("htd_cache_listings") || "{}");
let allProducts = JSON.parse(localStorage.getItem("htd_cache_products") || "{}");
let allRatings = JSON.parse(localStorage.getItem("htd_cache_ratings") || "{}");
let settings = JSON.parse(localStorage.getItem("htd_cache_settings") || '{"banner":{},"paywall":{"enabled":false,"emergencyFreeAmbulanceUntil":0}}');
let pendingUnlockId = null;

// Guest ID (No account needed)
let guestId = localStorage.getItem("htd_guest_id");
if (!guestId) {
  guestId = "guest_" + Math.random().toString(36).substring(2, 10);
  localStorage.setItem("htd_guest_id", guestId);
}

// Unlocked items cache in localStorage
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

// Toast helper
function showToast(msg) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2600);
}

// HTML Escape helper
function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Phone list parser helper
function parsePhones(rawPhone) {
  return String(rawPhone || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
}

// PWA Install Prompt
let deferredPrompt;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const btn = document.getElementById("installPwaBtn");
  if (btn) btn.style.display = "inline-block";
});
document.getElementById("installPwaBtn")?.addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  document.getElementById("installPwaBtn").style.display = "none";
});
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

// Payment Info in Voucher Modal
const paymentBox = document.getElementById("paymentInfoBox");
if (paymentBox) {
  paymentBox.innerHTML = `
    <b>ဝန်ဆောင်ခ:</b> ${escapeHtml(PAYMENT_INFO.priceText)}<br>
    <b>KBZPay:</b> ${escapeHtml(PAYMENT_INFO.kpay)}<br>
    <b>WavePay:</b> ${escapeHtml(PAYMENT_INFO.wave)}<br>
    <small>ငွေလွှဲပြီးပါက အောက်ညာဘက် Chat မှတစ်ဆင့် ပြေစာပို့ပြီး Code တောင်းယူပါ။</small>
  `;
}

// Listen to Settings (Banner & Paywall) with Local Cache Fallback
onValue(ref(db, "settings"), (snap) => {
  if (snap.exists()) {
    settings = snap.val() || { banner: {}, paywall: {} };
    localStorage.setItem("htd_cache_settings", JSON.stringify(settings));
  }
  renderBanner();
  renderFreeAmbulanceNotice();
  const vBtn = document.getElementById("voucherStatusBtn");
  if (vBtn) vBtn.style.display = settings.paywall?.enabled ? "inline-block" : "none";
  renderCards();
});

// Listen to Custom Categories from Admin (Auto-sync)
onValue(ref(db, "categories"), (snap) => {
  const customCats = snap.val() || {};
  const existingIds = new Set(BASE_CATEGORIES.map((c) => c.id));
  const extraItems = Object.entries(customCats)
    .filter(([id]) => !existingIds.has(id))
    .map(([id, label]) => ({ id, label }));

  allCategoriesList = [...BASE_CATEGORIES, ...extraItems];
  renderCategoryPills();
  renderCards();
});

// Listen to Listings (Directory, Community, Guide)
onValue(ref(db, "listings"), (snap) => {
  if (snap.exists()) {
    allListings = snap.val() || {};
    localStorage.setItem("htd_cache_listings", JSON.stringify(allListings));
  }
  renderCards();
  checkDeepLink();
});

// Listen to Products (Shop)
onValue(ref(db, "products"), (snap) => {
  if (snap.exists()) {
    allProducts = snap.val() || {};
    localStorage.setItem("htd_cache_products", JSON.stringify(allProducts));
  }
  if (currentModule === "shop") renderCards();
});

// Listen to Ratings (Public shows average + name/stars/comment only)
onValue(ref(db, "ratings"), (snap) => {
  if (snap.exists()) {
    allRatings = snap.val() || {};
    localStorage.setItem("htd_cache_ratings", JSON.stringify(allRatings));
  }
  renderCards();
});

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
  if (isEmergencyAmbulanceFree()) {
    el.classList.add("show");
  } else {
    el.classList.remove("show");
  }
}

function countMatchingItemsForCat(catId) {
  const source = currentModule === "shop" ? allProducts : allListings;
  const items = Object.values(source).filter((item) => !item.is_hidden);
  if (catId === "all") {
    if (currentModule === "shop") return items.length;
    return items.filter((i) => (i.module || "directory") === currentModule).length;
  }
  return items.filter((item) => {
    if (Array.isArray(item.categories) && item.categories.includes(catId)) return true;
    return item.category === catId;
  }).length;
}

function renderCategoryPills() {
  const wrap = document.getElementById("categoryPills");
  if (!wrap) return;
  wrap.className = "category-pills modern-pills-shell";

  const pillsHtml = allCategoriesList
    .map((c) => {
      const isActive = currentCategory === c.id;
      const cnt = isActive ? ` <span class="pill-count">${countMatchingItemsForCat(c.id)}</span>` : "";
      return `
        <button
          type="button"
          class="htd-cat-pill ${isActive ? "is-active" : ""}"
          data-cat="${escapeHtml(c.id)}"
        >
          ${escapeHtml(c.label)}${cnt}
        </button>
      `;
    })
    .join("");

  wrap.innerHTML = `
    <div class="modern-pills-track" id="categoryPillsTrack">${pillsHtml}</div>
    <button type="button" class="pill-scroll-next" id="scrollPillsRightBtn" title="ဘေးသို့ ရွှေ့ကြည့်ရန်">›</button>
  `;

  const track = document.getElementById("categoryPillsTrack");
  track.querySelectorAll(".htd-cat-pill").forEach((btn) => {
    btn.onclick = () => {
      currentCategory = btn.dataset.cat;
      renderCategoryPills();
      renderCards();
      const activeBtn = track.querySelector(`.htd-cat-pill[data-cat="${CSS.escape(currentCategory)}"]`);
      activeBtn?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    };
  });

  document.getElementById("scrollPillsRightBtn")?.addEventListener("click", () => {
    track.scrollBy({ left: 180, behavior: "smooth" });
  });
}

function getCategoryLabel(_mod, catId) {
  const found = allCategoriesList.find((c) => c.id === catId);
  return found ? found.label : catId;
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

// Multiple Phone Chooser Modal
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
    "position:fixed; inset:0; background:rgba(0,0,0,0.6); z-index:1000; display:flex; align-items:center; justify-content:center; padding:16px;";

  const buttonsHtml = phones
    .map((num) => {
      const cleanTel = num.replace(/[^+\d]/g, "");
      return `
        <a
          href="tel:${cleanTel}"
          style="display:flex; align-items:center; justify-content:space-between; padding:12px 14px; background:#F0FDF4; border:1px solid #16A34A; color:#15803D; border-radius:10px; text-decoration:none; font-weight:700; font-size:0.98rem;"
        >
          <span>📞 ${escapeHtml(num)}</span>
          <span style="font-size:0.82rem;">ခေါ်မည် →</span>
        </a>
      `;
    })
    .join("");

  modal.innerHTML = `
    <div style="background:#fff; border-radius:16px; max-width:360px; width:100%; padding:18px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <h3 style="margin:0; color:#0F3D6E; font-size:1rem;">📞 ဖုန်းနံပါတ် ရွေးချယ်ခေါ်ဆိုရန်</h3>
        <button type="button" id="closePhoneModalBtn" style="background:none; border:none; font-size:1.2rem; cursor:pointer;">✕</button>
      </div>
      <p style="margin:0 0 12px; font-size:0.84rem; color:#475569;">${escapeHtml(placeName || "")}</p>
      <div style="display:flex; flex-direction:column; gap:8px;">
        ${buttonsHtml}
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  document.getElementById("closePhoneModalBtn").onclick = () => modal.remove();
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.remove();
  });
}

// Full Detail Modal (Preserves Call, Share, Rating + Shows Bus/Hotel Prices, Highlights & Full Info)
function openFullDetailModal(id, item) {
  if (!item) return;
  const existing = document.getElementById("fullDetailModal");
  if (existing) existing.remove();

  const locked = isItemLocked(id, item);
  const displayName = item.name_mm || item.name_en || item.shop_name || "အသေးစိတ်";
  const ratingInfo = getRatingSummary(id);
  const phones = parsePhones(item.phone);
  const highlights = Array.isArray(item.highlights) ? item.highlights.filter(Boolean) : [];
  const catLabels = Array.isArray(item.categories) && item.categories.length
    ? item.categories.map((c) => getCategoryLabel(currentModule, c))
    : [getCategoryLabel(currentModule, item.category)];

  const modal = document.createElement("div");
  modal.id = "fullDetailModal";
  modal.style.cssText =
    "position:fixed; inset:0; background:rgba(0,0,0,0.65); z-index:998; display:flex; align-items:center; justify-content:center; padding:16px;";

  const pricingRows = [];
  if (item.bus_price) {
    pricingRows.push(`<div style="padding:8px 10px; background:#F0F9FF; border-radius:8px; font-size:0.88rem;"><b>🚌 ကားဂိတ် (၁ ဦး ဈေးနှုန်း):</b> ${escapeHtml(item.bus_price)}</div>`);
  }
  if (item.hotel_single_price) {
    pricingRows.push(`<div style="padding:8px 10px; background:#FEFCE8; border-radius:8px; font-size:0.88rem;"><b>🛏️ တည်းခိုခန်း / Hotel (၁ ဦး ဈေးနှုန်း):</b> ${escapeHtml(item.hotel_single_price)}</div>`);
  }
  if (item.hotel_double_price) {
    pricingRows.push(`<div style="padding:8px 10px; background:#FEFCE8; border-radius:8px; font-size:0.88rem;"><b>🛏️🛏️ တည်းခိုခန်း / Hotel (၂ ဦး ဈေးနှုန်း):</b> ${escapeHtml(item.hotel_double_price)}</div>`);
  }
  if (item.price) {
    pricingRows.push(`<div style="padding:8px 10px; background:#F0FDF4; border-radius:8px; font-size:0.88rem;"><b>💰 ဈေးနှုန်း:</b> ${Number(item.price).toLocaleString()} ကျပ်</div>`);
  }

  const highlightsHtml = highlights.length
    ? `<div style="display:flex; flex-wrap:wrap; gap:6px; margin:10px 0;">
         ${highlights.map((h) => `<span style="background:#EFF6FF; color:#0F3D6E; border:1px solid #BFDBFE; padding:4px 10px; border-radius:999px; font-size:0.8rem; font-weight:600;">${escapeHtml(h)}</span>`).join("")}
       </div>`
    : "";

  const contactBlock = locked
    ? `<button type="button" class="act-btn act-lock" id="detailModalUnlockBtn" style="width:100%;">🔒 ဖုန်းနှင့် လိပ်စာကြည့်ရန် (Access Code)</button>`
    : `
      <div class="card-actions" style="margin-top:10px;">
        ${
          phones.length === 1
            ? `<a class="act-btn act-call" href="tel:${phones[0].replace(/[^+\d]/g, "")}">📞 ဖုန်းခေါ်</a>`
            : phones.length > 1
            ? `<button type="button" class="act-btn act-call" id="detailModalMultiPhoneBtn">📞 ဖုန်းခေါ် (${phones.length})</button>`
            : ""
        }
        ${item.map_url ? `<a class="act-btn act-map" href="${item.map_url}" target="_blank" rel="noopener">🗺️ Maps</a>` : ""}
        <button type="button" class="act-btn act-share" id="detailModalShareBtn">🔗 Share</button>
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
    `;

  modal.innerHTML = `
    <div style="background:#fff; border-radius:16px; max-width:480px; width:100%; padding:20px; max-height:90vh; overflow-y:auto;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:10px;">
        <div>
          <div style="font-size:0.78rem; color:#0F3D6E; font-weight:700; margin-bottom:4px;">${catLabels.map(escapeHtml).join(" • ")}</div>
          <h2 style="margin:0; color:#0F172A; font-size:1.15rem;">${escapeHtml(displayName)}</h2>
          ${item.name_en ? `<div style="font-size:0.85rem; color:#64748B;">${escapeHtml(item.name_en)}</div>` : ""}
        </div>
        <button type="button" id="closeFullDetailBtn" style="background:#F1F5F9; border:none; border-radius:8px; padding:4px 10px; font-size:1.1rem; cursor:pointer;">✕</button>
      </div>

      <img src="${item.image_url || "/assets/logo.png"}" alt="${escapeHtml(displayName)}" style="width:100%; max-height:230px; object-fit:cover; border-radius:12px; margin-bottom:12px;" />

      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
        <span style="font-size:0.88rem; font-weight:700; color:#B45309;">⭐ ${ratingInfo.avg} (${ratingInfo.count} ခု)</span>
        <button type="button" id="detailModalRateBtn" style="padding:5px 12px; font-size:0.82rem; border-radius:8px; border:1px solid #0F3D6E; background:#EFF6FF; color:#0F3D6E; cursor:pointer; font-weight:600;">
          ⭐ Rating ပေး / ကြည့်ရန်
        </button>
      </div>

      ${pricingRows.length ? `<div style="display:flex; flex-direction:column; gap:6px; margin-bottom:10px;">${pricingRows.join("")}</div>` : ""}

      ${highlightsHtml}

      <div style="font-size:0.88rem; color:#334155; display:flex; flex-direction:column; gap:6px; margin-bottom:10px;">
        ${item.shop_name ? `<div>🏪 <b>ဆိုင်:</b> ${escapeHtml(item.shop_name)}</div>` : ""}
        ${item.opening_hours ? `<div>🕒 <b>ဝန်ဆောင်ချိန်:</b> ${escapeHtml(item.opening_hours)}</div>` : ""}
        ${!locked && item.address ? `<div>📍 <b>လိပ်စာ:</b> ${escapeHtml(item.address)}</div>` : ""}
        ${!locked && item.phone ? `<div>📞 <b>ဖုန်းနံပါတ်:</b> ${escapeHtml(item.phone)}</div>` : ""}
      </div>

      ${item.description ? `<div style="font-size:0.9rem; line-height:1.6; color:#1E293B; background:#F8FAFC; padding:12px; border-radius:10px; border:1px solid #E2E8F0; white-space:pre-line;">${escapeHtml(item.description)}</div>` : ""}

      ${contactBlock}
    </div>
  `;

  document.body.appendChild(modal);
  document.getElementById("closeFullDetailBtn").onclick = () => modal.remove();
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.remove();
  });
  document.getElementById("detailModalRateBtn")?.addEventListener("click", () => {
    modal.remove();
    openRatingModal(id, displayName);
  });
  document.getElementById("detailModalShareBtn")?.addEventListener("click", () => shareItem(id, displayName));
  document.getElementById("detailModalMultiPhoneBtn")?.addEventListener("click", () => openPhoneChooserModal(displayName, item.phone));
  document.getElementById("detailModalUnlockBtn")?.addEventListener("click", () => {
    modal.remove();
    openUnlockFlow(id);
  });
}

function renderCards() {
  const grid = document.getElementById("cardsGrid");
  if (!grid) return;

  const source = currentModule === "shop" ? allProducts : allListings;
  const q = searchQuery.trim().toLowerCase();

  const entries = Object.entries(source)
    .filter(([_id, item]) => {
      if (!item || item.is_hidden) return false;

      if (currentCategory !== "all") {
        const matchesMulti = Array.isArray(item.categories) && item.categories.includes(currentCategory);
        if (!matchesMulti && item.category !== currentCategory) return false;
      } else if (currentModule !== "shop" && (item.module || "directory") !== currentModule) {
        return false;
      }

      if (q) {
        const hay = `${item.name_mm || ""} ${item.name_en || ""} ${item.keywords || ""} ${item.address || ""} ${item.description || ""} ${item.shop_name || ""} ${item.bus_price || ""} ${item.hotel_single_price || ""} ${item.hotel_double_price || ""}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    })
    .sort((a, b) => (b[1].created_at || 0) - (a[1].created_at || 0));

  if (entries.length === 0) {
    grid.innerHTML = `<div class="empty-state">ရှာဖွေမှုနှင့် ကိုက်ညီသော အချက်အလက် မရှိသေးပါ။</div>`;
    return;
  }

  grid.innerHTML = entries
    .map(([id, item]) => {
      const locked = isItemLocked(id, item);
      const imgUrl = item.image_url || "/assets/logo.png";
      const isFreeAmb = item.category === "ambulance" && isEmergencyAmbulanceFree();
      const displayName = item.name_mm || item.name_en || item.shop_name || "Unnamed";
      const ratingInfo = getRatingSummary(id);
      const phones = parsePhones(item.phone);

      let phoneBtnHtml = "";
      if (phones.length === 1) {
        phoneBtnHtml = `<a class="act-btn act-call" href="tel:${phones[0].replace(/[^+\d]/g, "")}">📞 ဖုန်းခေါ်</a>`;
      } else if (phones.length > 1) {
        phoneBtnHtml = `
          <button
            type="button"
            class="act-btn act-call"
            data-phones="${encodeURIComponent(item.phone)}"
            data-pname="${encodeURIComponent(displayName)}"
          >
            📞 ဖုန်းခေါ် (${phones.length})
          </button>
        `;
      }

      const quickPriceLine = item.bus_price
        ? `<div class="card-sub">🚌 ၁ ဦး: ${escapeHtml(item.bus_price)}</div>`
        : item.hotel_single_price || item.hotel_double_price
        ? `<div class="card-sub">🏨 ၁ ဦး: ${escapeHtml(item.hotel_single_price || "-")} | ၂ ဦး: ${escapeHtml(item.hotel_double_price || "-")}</div>`
        : "";

      return `
        <article class="card" data-open-detail="${id}" style="cursor:pointer;">
          <div class="card-img-wrap">
            <img src="${imgUrl}" alt="${escapeHtml(displayName)}" loading="lazy" />
            <span class="badge-cat">${escapeHtml(getCategoryLabel(currentModule, item.category))}</span>
            ${isFreeAmb ? `<span class="badge-free">အရေးပေါ် FREE</span>` : ""}
          </div>
          <div class="card-body">
            <div class="card-title">${escapeHtml(displayName)}</div>
            ${item.name_en ? `<div class="card-sub">${escapeHtml(item.name_en)}</div>` : ""}
            ${item.price ? `<div class="card-price">${Number(item.price).toLocaleString()} ကျပ်</div>` : ""}
            ${quickPriceLine}
            ${item.address ? `<div class="card-sub">📍 ${escapeHtml(item.address)}</div>` : ""}
            ${item.description ? `<div class="card-desc">${escapeHtml(item.description)}</div>` : ""}

            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin:8px 0 4px; flex-wrap:wrap;">
              <span style="font-size:0.84rem; font-weight:700; color:#B45309;">
                ⭐ ${ratingInfo.avg} (${ratingInfo.count} ခု)
              </span>
              <button
                type="button"
                data-rate-id="${id}"
                data-rate-name="${encodeURIComponent(displayName)}"
                style="padding:4px 10px; font-size:0.78rem; border-radius:8px; border:1px solid #0F3D6E; background:#EFF6FF; color:#0F3D6E; cursor:pointer; font-weight:600;"
              >
                ⭐ Rating ပေး / ကြည့်ရန်
              </button>
            </div>

            ${
              locked
                ? `
              <div class="card-actions">
                <button class="act-btn act-lock" data-unlock="${id}">🔒 ဖုန်းနှင့် လိပ်စာကြည့်ရန် (Access Code)</button>
              </div>
            `
                : `
              <div class="card-actions">
                ${phoneBtnHtml}
                ${item.map_url ? `<a class="act-btn act-map" href="${item.map_url}" target="_blank" rel="noopener">🗺️ Maps</a>` : ""}
                <button class="act-btn act-share" data-share="${id}" data-title="${escapeHtml(displayName)}">🔗 Share</button>
              </div>
              ${
                item.messenger || item.viber || item.telegram
                  ? `
                <div class="social-row">
                  ${item.messenger ? `<a class="social-chip soc-msgr" href="${item.messenger}" target="_blank">Messenger</a>` : ""}
                  ${item.viber ? `<a class="social-chip soc-viber" href="${item.viber}" target="_blank">Viber</a>` : ""}
                  ${item.telegram ? `<a class="social-chip soc-tg" href="${item.telegram}" target="_blank">Telegram</a>` : ""}
                </div>
              `
                  : ""
              }
            `
            }
          </div>
        </article>
      `;
    })
    .join("");

  // Card ကို နှိပ်ရင် အသေးစိတ် Modal ဖွင့်မည် (အတွင်းခလုတ်များကို နှိပ်လျှင် သီးသန့်အလုပ်လုပ်မည်)
  grid.querySelectorAll("[data-open-detail]").forEach((cardEl) => {
    cardEl.addEventListener("click", (e) => {
      if (e.target.closest("a, button")) return;
      const cid = cardEl.dataset.openDetail;
      const itemData = allListings[cid] || allProducts[cid];
      openFullDetailModal(cid, itemData);
    });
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
// VERIFIED RATING MODAL (PUBLIC: NAME, STARS, COMMENT ONLY)
// ==========================================
function openRatingModal(placeId, placeName) {
  const existing = document.getElementById("ratingModal");
  if (existing) existing.remove();

  const modal = document.createElement("div");
  modal.id = "ratingModal";
  modal.style.cssText =
    "position:fixed; inset:0; background:rgba(0,0,0,0.6); z-index:999; display:flex; align-items:center; justify-content:center; padding:16px;";

  modal.innerHTML = `
    <div style="background:#fff; border-radius:16px; max-width:440px; width:100%; padding:20px; max-height:90vh; overflow-y:auto;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <h3 style="margin:0; color:#0F3D6E; font-size:1.05rem;">⭐ ${escapeHtml(placeName)}</h3>
        <button type="button" id="closeRatingModalBtn" style="background:none; border:none; font-size:1.25rem; cursor:pointer;">✕</button>
      </div>

      <div id="publicReviewsList" style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:12px; padding:10px; margin-bottom:14px; max-height:175px; overflow-y:auto;"></div>

      <h4 style="margin:0 0 6px; color:#0F3D6E; font-size:0.95rem;">Rating ပေးရန် (သက်သေပြည့်စုံရပါမည်)</h4>
      <p style="font-size:0.78rem; color:#B91C1C; margin:0 0 10px;">
        * မမှန်ကန်သော Rating များကို တားဆီးရန် နာမည်၊ ဖုန်းနံပါတ်၊ လိပ်စာ၊ မှတ်ချက်နှင့် သက်သေပုံ အားလုံး ဖြည့်သွင်းမှသာ တင်နိုင်ပါမည်။ (ဖုန်း၊ လိပ်စာနှင့် သက်သေပုံကို Public တွင် မပြသပါ။)
      </p>

      <form id="verifiedRatingForm" style="display:flex; flex-direction:column; gap:8px;">
        <select id="rStars" required style="padding:9px 12px; border:1px solid #CBD5E1; border-radius:10px; font-family:inherit;">
          <option value="">ကြယ်ပွင့် (Rating) ရွေးပါ *</option>
          <option value="5">⭐⭐⭐⭐⭐ (5 - အလွန်ကောင်း)</option>
          <option value="4">⭐⭐⭐⭐ (4 - ကောင်း)</option>
          <option value="3">⭐⭐⭐ (3 - သင့်တင့်)</option>
          <option value="2">⭐⭐ (2 - ညံ့)</option>
          <option value="1">⭐ (1 - အလွန်ညံ့)</option>
        </select>
        <input id="rName" type="text" placeholder="သင့်နာမည်အပြည့်အစုံ *" required style="padding:9px 12px; border:1px solid #CBD5E1; border-radius:10px; font-family:inherit;" />
        <input id="rPhone" type="tel" placeholder="သင့်ဖုန်းနံပါတ် *" required style="padding:9px 12px; border:1px solid #CBD5E1; border-radius:10px; font-family:inherit;" />
        <input id="rAddress" type="text" placeholder="သင့်နေရပ်လိပ်စာ *" required style="padding:9px 12px; border:1px solid #CBD5E1; border-radius:10px; font-family:inherit;" />
        <textarea id="rComment" rows="2" placeholder="ဝန်ဆောင်မှုအပေါ် မှတ်ချက် *" required style="padding:9px 12px; border:1px solid #CBD5E1; border-radius:10px; font-family:inherit;"></textarea>
        <label style="font-size:0.82rem; font-weight:600; color:#0F3D6E;">သက်သေပုံ (ဘောက်ချာ / ဝန်ဆောင်မှုဓာတ်ပုံ) *</label>
        <input id="rProofFile" type="file" accept="image/*" required style="padding:7px; border:1px solid #CBD5E1; border-radius:10px; font-family:inherit;" />
        <button type="submit" id="rSubmitBtn" style="margin-top:4px; padding:10px; background:#0F3D6E; color:#fff; border:none; border-radius:10px; font-weight:700; cursor:pointer;">
          Rating တင်မည်
        </button>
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
    reviewsBox.innerHTML = `<p style="font-size:0.82rem; color:#64748B; margin:0;">Rating ပေးထားသူ မရှိသေးပါ။</p>`;
  } else {
    reviewsBox.innerHTML = placeReviews
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .map(
        (r) => `
        <div style="border-bottom:1px solid #E2E8F0; padding:6px 0;">
          <div style="display:flex; justify-content:space-between; font-size:0.84rem;">
            <b>${escapeHtml(r.name || "အသုံးပြုသူ")}</b>
            <span>${"⭐".repeat(Number(r.stars) || 0)}</span>
          </div>
          <p style="margin:3px 0 0; font-size:0.84rem; color:#334155;">${escapeHtml(r.comment || "")}</p>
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

    if (!IMGBB_API_KEY || IMGBB_API_KEY === "YOUR_IMGBB_API_KEY") {
      showToast("သက်သေပုံတင်ရန် IMGBB_API_KEY လိုအပ်ပါသည်။");
      return;
    }

    const btn = document.getElementById("rSubmitBtn");
    btn.disabled = true;
    btn.textContent = "သက်သေပုံ တင်နေသည်...";

    try {
      const fd = new FormData();
      fd.append("image", proofFile);
      const imgRes = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
        method: "POST",
        body: fd
      });
      const imgData = await imgRes.json();
      if (!imgData.success) throw new Error("Proof image upload failed");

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

// Share / Copy Link
async function shareItem(id, title) {
  const shareUrl = `${window.location.origin}/place/${id}`;
  const shareText = `${title} - Hinthada ဟင်္သာတမြို့ Portal`;
  if (navigator.share) {
    try {
      await navigator.share({ title: shareText, text: shareText, url: shareUrl });
      return;
    } catch (_) {}
  }
  await navigator.clipboard.writeText(shareUrl);
  showToast("လင့်ခ်ကို Copy ကူးပြီးပါပြီ! Social မှာ Share နိုင်ပါပြီ။");
}

// Deep Link Handler
let deepLinkHandled = false;
function checkDeepLink() {
  if (deepLinkHandled) return;
  const hash = window.location.hash;
  if (!hash.startsWith("#item=")) return;
  const id = hash.replace("#item=", "");
  const item = allListings[id] || allProducts[id];
  if (!item || item.is_hidden) return;
  deepLinkHandled = true;
  openFullDetailModal(id, item);
}
document.getElementById("closeDetailModal")?.addEventListener("click", () => {
  document.getElementById("detailModal")?.classList.remove("open");
});

// Voucher / Paywall Flow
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
    if (!silent && msgEl) msgEl.textContent = "ဤ Code ၏ ကြည့်ရှုခွင့် အကြိမ်အရေအတွက် ပြည့်သွားပါပြီ။";
    return false;
  }

  await update(vRef, {
    activated_at: activatedAt,
    used_views: (v.used_views || 0) + 1
  });

  localStorage.setItem("htd_voucher_code", clean);
  if (v.max_views === 0) {
    localStorage.setItem("htd_active_pass", JSON.stringify({ code: clean, expiresAt, unlimitedTime: true }));
  }
  if (itemId) addUnlockedItem(itemId);
  document.getElementById("voucherModal")?.classList.remove("open");
  showToast("အောင်မြင်စွာ ဖွင့်လိုက်ပါပြီ!");
  renderCards();
  return true;
}

document.getElementById("activateVoucherBtn")?.addEventListener("click", () => {
  const code = document.getElementById("voucherCodeInput")?.value || "";
  if (!code.trim()) return;
  consumeVoucherCredit(code, pendingUnlockId, false);
});
document.getElementById("voucherStatusBtn")?.addEventListener("click", () => {
  pendingUnlockId = null;
  document.getElementById("voucherModal")?.classList.add("open");
});
document.getElementById("closeVoucherModal")?.addEventListener("click", () => {
  document.getElementById("voucherModal")?.classList.remove("open");
});

// Navigation & Search
function switchModule(mod, cat = "all") {
  currentModule = mod;
  currentCategory = cat;
  document.querySelectorAll(".nav-item").forEach((n) => {
    n.classList.toggle("active", n.dataset.module === mod);
  });
  renderCategoryPills();
  renderCards();
}
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.onclick = () => switchModule(btn.dataset.module);
});
document.getElementById("searchInput")?.addEventListener("input", (e) => {
  searchQuery = e.target.value;
  renderCards();
});

// Live Chat (Firebase + Telegram Group Forward)
const chatBox = document.getElementById("chatBox");
document.getElementById("chatFab")?.addEventListener("click", () => chatBox?.classList.toggle("open"));
document.getElementById("closeChatBtn")?.addEventListener("click", () => chatBox?.classList.remove("open"));

const chatMessagesEl = document.getElementById("chatMessages");
onValue(ref(db, `chats/${guestId}/messages`), (snap) => {
  const msgs = snap.val();
  if (!msgs || !chatMessagesEl) return;
  chatMessagesEl.innerHTML = `<div class="msg admin">မင်္ဂလာပါ 🙏 ဟင်္သာတ Portal Admin ပါ။ သိလိုတာရှိရင် မေးမြန်းနိုင်ပါတယ်။</div>`;
  Object.values(msgs).forEach((m) => {
    const div = document.createElement("div");
    div.className = `msg ${m.sender === "admin" ? "admin" : "user"}`;
    div.textContent = m.text;
    chatMessagesEl.appendChild(div);
  });
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
});

const chatForm = document.getElementById("chatForm");
if (chatForm) {
  chatForm.onsubmit = async (e) => {
    e.preventDefault();
    const input = document.getElementById("chatInput");
    const text = input?.value.trim();
    if (!text) return;
    input.value = "";

    await push(ref(db, `chats/${guestId}/messages`), {
      sender: "user",
      text,
      ts: Date.now()
    });
    await update(ref(db, `chats/${guestId}`), { lastUpdated: Date.now() });

    fetch("/api/telegram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guestId, text })
    }).catch(() => {});
  };
}

// Init
renderCategoryPills();
renderCards();

// Logo သို့မဟုတ် Hinthada နာမည်ကို ၃ ချက်နှိပ်လျှင် Admin Dashboard ဝင်ရန် & Body နောက်ခံ Logo ချိတ်ရန်
(() => {
  const headerLogo = document.querySelector(
    "header img, .header img, .topbar img, .brand img, img[src*='logo'], img[src*='icon']"
  );
  if (!headerLogo) return;

  document.documentElement.style.setProperty("--bg-logo", `url("${headerLogo.src}")`);

  const tapArea = headerLogo.parentElement || headerLogo;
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