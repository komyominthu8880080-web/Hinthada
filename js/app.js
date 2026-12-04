import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, onValue, get, set, push, update } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig, PAYMENT_INFO } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// Categories per module
const CATEGORIES = {
  directory: [
    { id: "all", label: "အားလုံး" },
    { id: "ambulance", label: "🚑 Ambulance" },
    { id: "hospital", label: "🏥 ဆေးရုံ/ဆေးခန်း" },
    { id: "bus", label: "🚌 ကားဂိတ်" },
    { id: "restaurant", label: "🍜 စားသောက်ဆိုင်" },
    { id: "hotel", label: "🏨 ဟိုတယ်" },
    { id: "shop_dir", label: "🏪 ဆိုင်များ" }
  ],
  shop: [
    { id: "all", label: "အားလုံး" },
    { id: "food", label: "🍱 အစားအသောက်" },
    { id: "local_product", label: "🌾 ဒေသထွက်ကုန်" },
    { id: "general", label: "📦 အထွေထွေပစ္စည်း" },
    { id: "delivery", label: "🛵 Delivery" }
  ],
  community: [
    { id: "all", label: "အားလုံး" },
    { id: "news", label: "📢 မြို့တွင်းသတင်း" },
    { id: "jobs", label: "💼 အလုပ်အကိုင်" },
    { id: "realestate", label: "🏠 အိမ်ခြံမြေ" },
    { id: "events", label: "🎉 ပွဲလမ်းသဘင်" }
  ],
  guide: [
    { id: "all", label: "အားလုံး" },
    { id: "pagoda", label: "🛕 ဘုရားစေတီ" },
    { id: "attraction", label: "🌳 လည်ပတ်စရာ" },
    { id: "history", label: "📖 သမိုင်းကြောင်း" }
  ]
};

let currentModule = "directory";
let currentCategory = "all";
let searchQuery = "";
let allListings = {};
let allProducts = {};
let settings = { banner: {}, paywall: { enabled: false, emergencyFreeAmbulanceUntil: 0 } };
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
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2600);
}

// PWA Install Prompt
let deferredPrompt;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  document.getElementById("installPwaBtn").style.display = "inline-block";
});
document.getElementById("installPwaBtn").addEventListener("click", async () => {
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
document.getElementById("paymentInfoBox").innerHTML = `
  <b>ဝန်ဆောင်ခ:</b> ${PAYMENT_INFO.priceText}<br>
  <b>KBZPay:</b> ${PAYMENT_INFO.kpay}<br>
  <b>WavePay:</b> ${PAYMENT_INFO.wave}<br>
  <small>ငွေလွှဲပြီးပါက အောက်ညာဘက် Chat မှတစ်ဆင့် ပြေစာပို့ပြီး Code တောင်းယူပါ။</small>
`;

// Listen to Settings (Banner & Paywall)
onValue(ref(db, "settings"), (snap) => {
  settings = snap.val() || { banner: {}, paywall: {} };
  renderBanner();
  renderFreeAmbulanceNotice();
  document.getElementById("voucherStatusBtn").style.display = settings.paywall?.enabled ? "inline-block" : "none";
  renderCards();
});

// Listen to Listings (Directory, Community, Guide)
onValue(ref(db, "listings"), (snap) => {
  allListings = snap.val() || {};
  renderCards();
  checkDeepLink();
});

// Listen to Products (Shop)
onValue(ref(db, "products"), (snap) => {
  allProducts = snap.val() || {};
  if (currentModule === "shop") renderCards();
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

  // Check active time-based voucher
  const activePass = JSON.parse(localStorage.getItem("htd_active_pass") || "null");
  if (activePass && activePass.expiresAt && Date.now() < activePass.expiresAt && activePass.unlimitedTime) {
    return false;
  }
  return true;
}

function renderBanner() {
  const el = document.getElementById("announcementBanner");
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
  if (isEmergencyAmbulanceFree()) {
    el.classList.add("show");
  } else {
    el.classList.remove("show");
  }
}

function renderCategoryPills() {
  const wrap = document.getElementById("categoryPills");
  const list = CATEGORIES[currentModule] || [];
  wrap.innerHTML = list.map((c) => `
    <button class="pill ${currentCategory === c.id ? "active" : ""}" data-cat="${c.id}">${c.label}</button>
  `).join("");
  wrap.querySelectorAll(".pill").forEach((btn) => {
    btn.onclick = () => {
      currentCategory = btn.dataset.cat;
      renderCategoryPills();
      renderCards();
    };
  });
}

function getCategoryLabel(mod, catId) {
  const found = (CATEGORIES[mod] || []).find((c) => c.id === catId);
  return found ? found.label : catId;
}

function renderCards() {
  const grid = document.getElementById("cardsGrid");
  const source = currentModule === "shop" ? allProducts : allListings;
  const q = searchQuery.trim().toLowerCase();

  const entries = Object.entries(source).filter(([id, item]) => {
    if (currentModule !== "shop" && (item.module || "directory") !== currentModule) return false;
    if (currentCategory !== "all" && item.category !== currentCategory) return false;
    if (q) {
      const hay = `${item.name_mm || ""} ${item.name_en || ""} ${item.keywords || ""} ${item.address || ""} ${item.description || ""} ${item.shop_name || ""}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  }).sort((a, b) => (b[1].created_at || 0) - (a[1].created_at || 0));

  if (entries.length === 0) {
    grid.innerHTML = `<div class="empty-state">ရှာဖွေမှုနှင့် ကိုက်ညီသော အချက်အလက် မရှိသေးပါ။</div>`;
    return;
  }

  grid.innerHTML = entries.map(([id, item]) => {
    const locked = isItemLocked(id, item);
    const imgUrl = item.image_url || "/assets/logo.png";
    const isFreeAmb = item.category === "ambulance" && isEmergencyAmbulanceFree();

    return `
      <article class="card">
        <div class="card-img-wrap">
          <img src="${imgUrl}" alt="${item.name_mm || ""}" loading="lazy" />
          <span class="badge-cat">${getCategoryLabel(currentModule, item.category)}</span>
          ${isFreeAmb ? `<span class="badge-free">အရေးပေါ် FREE</span>` : ""}
        </div>
        <div class="card-body">
          <div class="card-title">${item.name_mm || item.name_en || "Unnamed"}</div>
          ${item.name_en ? `<div class="card-sub">${item.name_en}</div>` : ""}
          ${item.price ? `<div class="card-price">${Number(item.price).toLocaleString()} ကျပ်</div>` : ""}
          ${item.address ? `<div class="card-sub">📍 ${item.address}</div>` : ""}
          ${item.description ? `<div class="card-desc">${item.description}</div>` : ""}

          ${locked ? `
            <div class="card-actions">
              <button class="act-btn act-lock" data-unlock="${id}">🔒 ဖုန်းနှင့် လိပ်စာကြည့်ရန် (Access Code)</button>
            </div>
          ` : `
            <div class="card-actions">
              ${item.phone ? `<a class="act-btn act-call" href="tel:${item.phone}">📞 ဖုန်းခေါ်</a>` : ""}
              ${item.map_url ? `<a class="act-btn act-map" href="${item.map_url}" target="_blank" rel="noopener">🗺️ Maps</a>` : ""}
              <button class="act-btn act-share" data-share="${id}" data-title="${item.name_mm || ""}">🔗 Share</button>
            </div>
            ${(item.messenger || item.viber || item.telegram) ? `
              <div class="social-row">
                ${item.messenger ? `<a class="social-chip soc-msgr" href="${item.messenger}" target="_blank">Messenger</a>` : ""}
                ${item.viber ? `<a class="social-chip soc-viber" href="${item.viber}" target="_blank">Viber</a>` : ""}
                ${item.telegram ? `<a class="social-chip soc-tg" href="${item.telegram}" target="_blank">Telegram</a>` : ""}
              </div>
            ` : ""}
          `}
        </div>
      </article>
    `;
  }).join("");

  // Bind Share & Unlock buttons
  grid.querySelectorAll("[data-share]").forEach((btn) => {
    btn.onclick = () => shareItem(btn.dataset.share, btn.dataset.title);
  });
  grid.querySelectorAll("[data-unlock]").forEach((btn) => {
    btn.onclick = () => openUnlockFlow(btn.dataset.unlock);
  });
}

// Share / Copy Link (uses Cloudflare Function /place/{id} for OG Image + Title!)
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

// Deep Link Handler (when opened via /place/{id} redirect -> /#item={id})
let deepLinkHandled = false;
function checkDeepLink() {
  if (deepLinkHandled) return;
  const hash = window.location.hash;
  if (!hash.startsWith("#item=")) return;
  const id = hash.replace("#item=", "");
  const item = allListings[id] || allProducts[id];
  if (!item) return;
  deepLinkHandled = true;
  const locked = isItemLocked(id, item);
  const body = document.getElementById("detailModalBody");
  body.innerHTML = `
    <img src="${item.image_url || "/assets/logo.png"}" style="width:100%; max-height:220px; object-fit:cover; border-radius:12px; margin-bottom:12px;" />
    <h2 style="color:var(--primary); margin-bottom:6px;">${item.name_mm || ""}</h2>
    ${item.name_en ? `<p style="color:var(--muted); font-size:0.86rem; margin-bottom:6px;">${item.name_en}</p>` : ""}
    ${item.address ? `<p style="font-size:0.9rem; margin-bottom:8px;">📍 ${item.address}</p>` : ""}
    ${item.description ? `<p style="font-size:0.9rem; margin-bottom:14px;">${item.description}</p>` : ""}
    ${locked ? `<button class="act-btn act-lock" id="modalUnlockBtn">🔒 Access Code ဖြင့် ကြည့်ရန်</button>` : `
      <div class="card-actions">
        ${item.phone ? `<a class="act-btn act-call" href="tel:${item.phone}">📞 ${item.phone}</a>` : ""}
        ${item.map_url ? `<a class="act-btn act-map" href="${item.map_url}" target="_blank">🗺️ Google Maps</a>` : ""}
      </div>
    `}
  `;
  document.getElementById("detailModal").classList.add("open");
  const ub = document.getElementById("modalUnlockBtn");
  if (ub) ub.onclick = () => {
    document.getElementById("detailModal").classList.remove("open");
    openUnlockFlow(id);
  };
}
document.getElementById("closeDetailModal").onclick = () => {
  document.getElementById("detailModal").classList.remove("open");
};

// Voucher / Paywall Flow
async function openUnlockFlow(itemId) {
  pendingUnlockId = itemId;
  // Check if user already has a valid voucher with remaining credits
  const savedCode = localStorage.getItem("htd_voucher_code");
  if (savedCode) {
    const ok = await consumeVoucherCredit(savedCode, itemId, true);
    if (ok) return;
  }
  document.getElementById("voucherMsg").textContent = "";
  document.getElementById("voucherModal").classList.add("open");
}

async function consumeVoucherCredit(code, itemId, silent = false) {
  const clean = code.trim().toUpperCase();
  const vRef = ref(db, `vouchers/${clean}`);
  const snap = await get(vRef);
  if (!snap.exists()) {
    if (!silent) document.getElementById("voucherMsg").textContent = "Access Code မမှန်ကန်ပါ။";
    return false;
  }
  const v = snap.val();
  const now = Date.now();
  const activatedAt = v.activated_at || now;
  const expiresAt = activatedAt + (v.duration_hours || 48) * 3600 * 1000;

  if (now > expiresAt) {
    if (!silent) document.getElementById("voucherMsg").textContent = "ဤ Code သည် သက်တမ်းကုန်ဆုံးသွားပါပြီ။";
    return false;
  }
  if (v.max_views > 0 && (v.used_views || 0) >= v.max_views) {
    if (!silent) document.getElementById("voucherMsg").textContent = "ဤ Code ၏ ကြည့်ရှုခွင့် အကြိမ်အရေအတွက် ပြည့်သွားပါပြီ။";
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
  document.getElementById("voucherModal").classList.remove("open");
  showToast("အောင်မြင်စွာ ဖွင့်လိုက်ပါပြီ!");
  renderCards();
  return true;
}

document.getElementById("activateVoucherBtn").onclick = () => {
  const code = document.getElementById("voucherCodeInput").value;
  if (!code.trim()) return;
  consumeVoucherCredit(code, pendingUnlockId, false);
};
document.getElementById("voucherStatusBtn").onclick = () => {
  pendingUnlockId = null;
  document.getElementById("voucherModal").classList.add("open");
};
document.getElementById("closeVoucherModal").onclick = () => {
  document.getElementById("voucherModal").classList.remove("open");
};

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
document.getElementById("searchInput").addEventListener("input", (e) => {
  searchQuery = e.target.value;
  renderCards();
});

// Live Chat (Firebase + Telegram Group Forward)
const chatBox = document.getElementById("chatBox");
document.getElementById("chatFab").onclick = () => chatBox.classList.toggle("open");
document.getElementById("closeChatBtn").onclick = () => chatBox.classList.remove("open");

const chatMessagesEl = document.getElementById("chatMessages");
onValue(ref(db, `chats/${guestId}/messages`), (snap) => {
  const msgs = snap.val();
  if (!msgs) return;
  chatMessagesEl.innerHTML = `<div class="msg admin">မင်္ဂလာပါ 🙏 ဟင်္သာတ Portal Admin ပါ။ သိလိုတာရှိရင် မေးမြန်းနိုင်ပါတယ်။</div>`;
  Object.values(msgs).forEach((m) => {
    const div = document.createElement("div");
    div.className = `msg ${m.sender === "admin" ? "admin" : "user"}`;
    div.textContent = m.text;
    chatMessagesEl.appendChild(div);
  });
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
});

document.getElementById("chatForm").onsubmit = async (e) => {
  e.preventDefault();
  const input = document.getElementById("chatInput");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";

  // 1. Save to Firebase
  await push(ref(db, `chats/${guestId}/messages`), {
    sender: "user",
    text,
    ts: Date.now()
  });
  await update(ref(db, `chats/${guestId}`), { lastUpdated: Date.now() });

  // 2. Forward to Telegram Group via Cloudflare Pages Function
  fetch("/api/telegram", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ guestId, text })
  }).catch(() => {});
};

// Init
renderCategoryPills();
// Logo သို့မဟုတ် Hinthada နာမည်ကို ၃ ချက်နှိပ်လျှင် Admin Dashboard ဝင်ရန်
(() => {
  const headerLogo = document.querySelector(
    "header img, .header img, .topbar img, .brand img, img[src*='logo'], img[src*='icon']"
  );
  if (!headerLogo) return;

  // Body နောက်ခံ Watermark ချိတ်ရန်
  document.documentElement.style.setProperty("--bg-logo", `url("${headerLogo.src}")`);

  // Logo ပုံနှင့် ဘေးက Hinthada စာသားတစ်ခုလုံးကို နှိပ်လို့ရအောင် ချိတ်မည်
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