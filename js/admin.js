import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase, ref, onValue, push, set, update, remove, get } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig, IMGBB_API_KEY, APP_CHECK_SITE_KEY, VAPID_PUBLIC_KEY } from "./firebase-config.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-check.js";
import { installErrorLogging } from "./log.js";
import { createTotpSecret, totpUri, verifyTotp, encryptTotpSecret, decryptTotpSecret } from "./totp.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
installErrorLogging();
if (APP_CHECK_SITE_KEY) {
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(APP_CHECK_SITE_KEY),
    isTokenAutoRefreshEnabled: true
  });
}

// ==========================================
// AUTH & NAVIGATION (STICKY BOTTOM NAV + DRAWERS)
// ==========================================
let activeTabId = "tab-listings";

onAuthStateChanged(auth, (user) => {
  document.getElementById("loginBox").style.display = user ? "none" : "block";
  document.getElementById("dashboard").style.display = user ? "block" : "none";
  document.getElementById("logoutBtn").style.display = user ? "inline-block" : "none";
  if (user) enableAdminPush();
});

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

async function enableAdminPush() {
  if (!VAPID_PUBLIC_KEY || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
  try {
    const reg = await navigator.serviceWorker.register("/sw.js");
    const permission = Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
    if (permission !== "granted") return;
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
      body: JSON.stringify({ ...sub.toJSON(), role: "admin" })
    });
  } catch (_) {}
}

document.getElementById("loginForm").onsubmit = async (e) => {
  e.preventDefault();
  const email = document.getElementById("adminEmail").value.trim();
  const password = document.getElementById("adminPass").value;
  const code = document.getElementById("adminTotp")?.value.trim();
  const errEl = document.getElementById("loginErr");
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const rec = (await get(ref(db, "settings/admin_totp"))).val();
    if (rec?.data) {
      const secret = await decryptTotpSecret(rec, password);
      const valid = await verifyTotp(secret, code);
      if (!valid) {
        await signOut(auth);
        const row = document.getElementById("totpRow");
        if (row) row.style.display = "block";
        errEl.textContent = "2FA ကုဒ် ၆ လုံး ထည့်ပါ။ Password မှန်ပေမဲ့ ကုဒ်မမှန်သေးပါ။";
        return;
      }
      sessionStorage.setItem("htd_2fa", cred.user.uid);
    }
    errEl.textContent = "";
  } catch (err) {
    console.error("Login Error:", err);
    errEl.textContent = `ဝင်မရပါ (${err.code || "error"}): ${err.message}`;
  }
};
document.getElementById("logoutBtn").onclick = () => {
  sessionStorage.removeItem("htd_2fa");
  signOut(auth);
};

document.getElementById("enable2faForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!auth.currentUser) return alert("Admin အရင်ဝင်ပါ။");
  const password = document.getElementById("totpPassword").value;
  const typed = document.getElementById("totpConfirm").value.trim();
  const box = document.getElementById("totpSetupText");
  let secret = sessionStorage.getItem("htd_totp_setup") || "";
  if (!secret) {
    secret = createTotpSecret();
    sessionStorage.setItem("htd_totp_setup", secret);
    const uri = totpUri(secret, auth.currentUser.email);
    box.textContent = `Authenticator app ထဲ ဒီ secret ကို ထည့်ပါ၊ ပြီးရင် ကုဒ် ၆ လုံးနဲ့ ထပ်နှိပ်ပါ။\n${secret}\n${uri}`;
    return;
  }
  if (!(await verifyTotp(secret, typed))) {
    alert("ကုဒ် မမှန်သေးပါ။ Authenticator ထဲက ကုဒ်အသစ်ကို ထည့်ပါ။");
    return;
  }
  const packed = await encryptTotpSecret(secret, password);
  await set(ref(db, "settings/admin_totp"), packed);
  sessionStorage.removeItem("htd_totp_setup");
  sessionStorage.setItem("htd_2fa", auth.currentUser.uid);
  box.textContent = "2FA ဖွင့်ပြီးပါပြီ။ နောက်တစ်ခါ ဝင်ရင် ကုဒ် ၆ လုံး လိုပါမယ်။";
});

document.getElementById("disable2faBtn")?.addEventListener("click", async () => {
  if (!auth.currentUser) return;
  if (!confirm("2FA ပိတ်မှာ သေချာပါသလား?")) return;
  await remove(ref(db, "settings/admin_totp"));
  sessionStorage.removeItem("htd_totp_setup");
  document.getElementById("totpSetupText").textContent = "2FA ပိတ်ပြီးပါပြီ။";
});

document.getElementById("downloadBackupBtn")?.addEventListener("click", async () => {
  if (!auth.currentUser) return alert("Admin အရင်ဝင်ပါ။");
  const paths = ["listings", "products", "orders", "vendor_orders", "vendors", "categories", "settings", "chats", "ratings"];
  const out = { exportedAt: new Date().toISOString() };
  for (const path of paths) out[path] = (await get(ref(db, path))).val() || {};
  const blob = new Blob([JSON.stringify(out)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `hinthada-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
});

document.getElementById("connectWebhookBtn")?.addEventListener("click", async () => {
  const res = await fetch("/api/setup-webhook", { method: "POST" });
  const data = await res.json().catch(() => ({}));
  alert(data.ok ? `Webhook ချိတ်ပြီးပါပြီ။\n${data.url}` : `မအောင်မြင်ပါ: ${data.error || data.description || res.status}`);
});

function switchAdminTab(tabId) {
  activeTabId = tabId;
  document.querySelectorAll(".admin-nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabId);
  });
  document.querySelectorAll(".panel").forEach((p) => {
    p.classList.toggle("active", p.id === tabId);
  });
  const fab = document.getElementById("adminQuickFab");
  if (fab) {
    fab.style.display = tabId === "tab-listings" || tabId === "tab-products" ? "inline-flex" : "none";
    fab.textContent = tabId === "tab-products" ? "➕ ပစ္စည်းတင်မည်" : "➕ အသစ်ထည့်မည်";
  }
}

document.querySelectorAll(".admin-nav-btn").forEach((btn) => {
  btn.onclick = () => switchAdminTab(btn.dataset.tab);
});
document.querySelectorAll("[data-jump-tab]").forEach((card) => {
  card.onclick = () => switchAdminTab(card.dataset.jumpTab);
});

// Slide-up Drawers
function openListingDrawer(isEdit = false) {
  if (!isEdit) resetListingForm();
  document.getElementById("listingDrawer")?.classList.add("open");
}
function closeListingDrawer() {
  document.getElementById("listingDrawer")?.classList.remove("open");
}

function openProductDrawer(isEdit = false) {
  if (!isEdit) resetProductForm();
  document.getElementById("productDrawer")?.classList.add("open");
}
function closeProductDrawer() {
  document.getElementById("productDrawer")?.classList.remove("open");
}

document.getElementById("openNewListingBtn")?.addEventListener("click", () => { openListingDrawer(false); const c = document.getElementById("lCategory")?.value; if (c) renderDynamicCategoryForm(c, {}); });
document.getElementById("closeListingDrawerBtn")?.addEventListener("click", closeListingDrawer);
document.getElementById("cancelEditBtn")?.addEventListener("click", () => {
  resetListingForm();
  closeListingDrawer();
});

document.getElementById("openNewProductBtn")?.addEventListener("click", () => openProductDrawer(false));
document.getElementById("closeProductDrawerBtn")?.addEventListener("click", closeProductDrawer);
document.getElementById("cancelEditProductBtn")?.addEventListener("click", () => {
  resetProductForm();
  closeProductDrawer();
});

document.getElementById("adminQuickFab")?.addEventListener("click", () => {
  if (activeTabId === "tab-products") openProductDrawer(false);
  else openListingDrawer(false);
});

var uploadToImgBB = async function(file) {
  if (!file) return null;
  if (!IMGBB_API_KEY || IMGBB_API_KEY === "YOUR_IMGBB_API_KEY") {
    alert("js/firebase-config.js ထဲတွင် IMGBB_API_KEY ကို အရင်ထည့်ပါ။");
    return null;
  }
  const fd = new FormData();
  fd.append("image", file);
  const res = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, { method: "POST", body: fd });
  const data = await res.json();
  if (data.success) return data.data.url;
  throw new Error("ImgBB Upload Failed");
}

function esc(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ==========================================
// CITIES MANAGEMENT (NATIONWIDE)
// ==========================================
const DEFAULT_CITIES = [
  "ဟင်္သာတ", "ရန်ကုန်", "မန္တလေး", "ပုသိမ်", "ဇလွန်", "လေးမျက်နှာ",
  "ကြံခင်း", "မြန်အောင်", "အင်္ဂပူ", "ကျုံပျော်", "မြောင်းမြ", "မအူပင်",
  "ဖျာပုံ", "ဘိုကလေး", "နေပြည်တော်", "ပဲခူး", "ပြည်", "တောင်ကြီး", "မော်လမြိုင်"
];

let citiesList = [...DEFAULT_CITIES];

function renderCitySelectors() {
  const lCity = document.getElementById("lCity");
  const pCity = document.getElementById("pCity");
  const filterCity = document.getElementById("adminListingCityFilter");

  const prevL = lCity?.value || "ဟင်္သာတ";
  const prevP = pCity?.value || "ဟင်္သာတ";
  const prevF = filterCity?.value || "all";

  const optionsHtml = citiesList.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");

  if (lCity) {
    lCity.innerHTML = optionsHtml;
    lCity.value = citiesList.includes(prevL) ? prevL : citiesList[0];
  }
  if (pCity) {
    pCity.innerHTML = `<option value="တစ်နိုင်ငံလုံး">🇲🇲 တစ်နိုင်ငံလုံး ပို့ဆောင်နိုင်သည်</option>` + optionsHtml;
    if (prevP) pCity.value = prevP;
  }
  if (filterCity) {
    filterCity.innerHTML = `<option value="all">🏙️ မြို့အားလုံး (${citiesList.length})</option>` + optionsHtml;
    filterCity.value = prevF;
  }

  const manageWrap = document.getElementById("citiesManageList");
  if (manageWrap) {
    manageWrap.innerHTML = citiesList
      .map(
        (c) => `
        <span style="display:inline-flex; align-items:center; gap:5px; padding:5px 10px; background:#EFF6FF; border:1px solid #BFDBFE; border-radius:999px; font-size:0.8rem; font-weight:600; color:#0F3D6E;">
          🏙️ ${esc(c)}
          ${
            c !== "ဟင်္သာတ"
              ? `<button type="button" data-del-city="${esc(c)}" style="background:none; border:none; color:#DC2626; cursor:pointer; font-weight:700;">✕</button>`
              : ""
          }
        </span>
      `
      )
      .join("");

    manageWrap.querySelectorAll("[data-del-city]").forEach((btn) => {
      btn.onclick = async () => {
        const target = btn.dataset.delCity;
        if (!confirm(`"${target}" မြို့ကို စာရင်းမှ ဖယ်ရှားမလား?`)) return;
        const next = citiesList.filter((x) => x !== target);
        await set(ref(db, "settings/cities"), next);
      };
    });
  }
}

onValue(ref(db, "settings/cities"), (snap) => {
  const saved = snap.val();
  citiesList = Array.isArray(saved) && saved.length ? saved : [...DEFAULT_CITIES];
  renderCitySelectors();
});

async function handleAddCity(cityName) {
  const clean = String(cityName || "").trim();
  if (!clean) return;
  if (citiesList.includes(clean)) {
    alert("ဤမြို့နာမည် ရှိပြီးသား ဖြစ်ပါသည်။");
    return;
  }
  const next = [...citiesList, clean];
  await set(ref(db, "settings/cities"), next);
  const lCity = document.getElementById("lCity");
  if (lCity) lCity.value = clean;
  alert(`"${clean}" မြို့ကို ထည့်သွင်းပြီးပါပြီ!`);
}

document.getElementById("addCityBtn")?.addEventListener("click", () => {
  const name = prompt("ထပ်တိုးလိုသော မြို့နာမည် ရိုက်ထည့်ပါ:");
  if (name) handleAddCity(name);
});
document.getElementById("addCityFromTabBtn")?.addEventListener("click", () => {
  const inp = document.getElementById("newCityInput");
  if (!inp || !inp.value.trim()) return;
  handleAddCity(inp.value);
  inp.value = "";
});

// ==========================================
// CATEGORIES MANAGEMENT (1-ROW COMPACT + UP/DOWN)
// ==========================================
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

let orderedCategories = [...DEFAULT_CATEGORIES_ARR];

function getCatLabel(catId) {
  const found = orderedCategories.find((c) => c.id === catId);
  return found ? found.label : catId;
}

function renderCategoryUI(selectedKey = "") {
  const sel = document.getElementById("lCategory");
  const filterCat = document.getElementById("adminListingCatFilter");
  const currentSel = selectedKey || sel?.value || "ambulance";
  const currentFilter = filterCat?.value || "all";

  if (sel) {
    sel.innerHTML = orderedCategories.map((c) => `<option value="${esc(c.id)}">${esc(c.label)}</option>`).join("");
    if (orderedCategories.some((c) => c.id === currentSel)) sel.value = currentSel;
  }

  if (filterCat) {
    filterCat.innerHTML =
      `<option value="all">📂 ကဏ္ဍအားလုံး</option>` +
      orderedCategories.map((c) => `<option value="${esc(c.id)}">${esc(c.label)}</option>`).join("");
    filterCat.value = currentFilter;
  }

  const orderWrap = document.getElementById("categoryOrderList");
  if (orderWrap) {
    orderWrap.innerHTML = orderedCategories
      .map(
        (c, idx) => `
        <div class="cat-sort-row">
          <div class="cat-sort-name">${idx + 1}. ${esc(c.label)}</div>
          <div class="cat-sort-btns">
            <button type="button" data-move-cat="${idx}" data-dir="-1" ${idx === 0 ? "disabled" : ""}>⬆️</button>
            <button type="button" data-move-cat="${idx}" data-dir="1" ${idx === orderedCategories.length - 1 ? "disabled" : ""}>⬇️</button>
            <button type="button" data-rename-cat="${esc(c.id)}" style="background:#FEF3C7;">✏️</button>
            ${String(c.id).startsWith("cat_") ? `<button type="button" data-del-cat="${esc(c.id)}" style="background:#FEE2E2; color:#DC2626;">🗑️</button>` : ""}
          </div>
        </div>
      `
      )
      .join("");

    orderWrap.querySelectorAll("[data-move-cat]").forEach((btn) => {
      btn.onclick = async () => {
        const idx = Number(btn.dataset.moveCat);
        const dir = Number(btn.dataset.dir);
        const targetIdx = idx + dir;
        if (targetIdx < 0 || targetIdx >= orderedCategories.length) return;
        const copy = [...orderedCategories];
        [copy[idx], copy[targetIdx]] = [copy[targetIdx], copy[idx]];
        await saveOrderedCategories(copy);
      };
    });

    orderWrap.querySelectorAll("[data-rename-cat]").forEach((btn) => {
      btn.onclick = async () => {
        const cid = btn.dataset.renameCat;
        const item = orderedCategories.find((x) => x.id === cid);
        if (!item) return;
        const nextName = prompt("Category နာမည် ပြင်ဆင်ရန်:", item.label);
        if (!nextName || !nextName.trim()) return;
        const copy = orderedCategories.map((x) => (x.id === cid ? { ...x, label: nextName.trim() } : x));
        await saveOrderedCategories(copy);
      };
    });

    orderWrap.querySelectorAll("[data-del-cat]").forEach((btn) => {
      btn.onclick = async () => {
        const cid = btn.dataset.delCat;
        if (!confirm("ဤ Category အပိုကို ဖျက်ပစ်မှာ သေချာပါသလား?")) return;
        const copy = orderedCategories.filter((x) => x.id !== cid);
        await saveOrderedCategories(copy);
      };
    });
  }
}

async function saveOrderedCategories(list) {
  orderedCategories = list;
  const legacyMap = {};
  list.forEach((c) => {
    legacyMap[c.id] = c.label;
  });
  await set(ref(db, "settings/category_order"), list);
  await set(ref(db, "categories"), legacyMap);
}

onValue(ref(db, "settings/category_order"), (snap) => {
  const savedOrder = snap.val();
  if (Array.isArray(savedOrder) && savedOrder.length) {
    const existingIds = new Set(savedOrder.map((c) => c.id));
    const missingDefaults = DEFAULT_CATEGORIES_ARR.filter((d) => !existingIds.has(d.id));
    orderedCategories = [...savedOrder, ...missingDefaults];
  } else {
    orderedCategories = [...DEFAULT_CATEGORIES_ARR];
  }
  renderCategoryUI();
  if (!document.getElementById("listingDrawer")?.classList.contains("open")) {
    renderDynamicCategoryForm(document.getElementById("lCategory")?.value || "ambulance");
  }
});

async function addNewCategory(rawLabel) {
  const clean = String(rawLabel || "").trim();
  if (!clean) return;
  const key = "cat_" + Date.now();
  const nextList = [...orderedCategories, { id: key, label: clean, module: "directory" }];
  await saveOrderedCategories(nextList);
  renderCategoryUI(key);
  renderDynamicCategoryForm(key, {});
  alert(`"${clean}" Category အသစ် ထပ်တိုးပြီးပါပြီ!`);
}

document.getElementById("addCatBtn")?.addEventListener("click", () => {
  const name = prompt("ကဏ္ဍခွဲ (Category) အသစ်နာမည် ရိုက်ထည့်ပါ:");
  if (name) addNewCategory(name);
});
document.getElementById("addCatFromTabBtn")?.addEventListener("click", () => {
  const inp = document.getElementById("newCatInput");
  if (!inp || !inp.value.trim()) return;
  addNewCategory(inp.value);
  inp.value = "";
});
document.getElementById("editCatBtn")?.addEventListener("click", async () => {
  const sel = document.getElementById("lCategory");
  if (!sel || !sel.value) return;
  const key = sel.value;
  const updated = prompt("ကဏ္ဍခွဲနာမည် ပြင်ဆင်ရန်:", getCatLabel(key));
  if (!updated || !updated.trim()) return;
  const copy = orderedCategories.map((x) => (x.id === key ? { ...x, label: updated.trim() } : x));
  await saveOrderedCategories(copy);
  renderCategoryUI(key);
});

// ==========================================
// SUB-CATEGORIES MANAGEMENT (CAFE, SHOPS & HOSPITAL TAGS)
// ==========================================
const DEFAULT_SUBCATEGORIES = {
  cafe_drink: ["☕ Coffee", "🧋 Drink", "🍿 Snack"],
  shop_dir: ["💄 အလှကုန်", "🧴 လူသုံးကုန်", "📱 Phone", "👗 အဝတ်အထည်", "💊 ဆေးဆိုင်", "🎁 လက်ဆောင်/မုန့်"],
  hosp_tags: ["🚨 ၂၄ နာရီ အရေးပေါ်", "🧪 ဓာတ်ခွဲခန်း / X-Ray", "🩺 ပြင်ပလူနာ (OPD)", "🛏️ အတွင်းလူနာ (IPD)", "💊 ၂၄ နာရီ ဆေးဆိုင်"]
};

let subCategoriesMap = {
  cafe_drink: [...DEFAULT_SUBCATEGORIES.cafe_drink],
  shop_dir: [...DEFAULT_SUBCATEGORIES.shop_dir],
  hosp_tags: [...DEFAULT_SUBCATEGORIES.hosp_tags]
};

function renderSubCategoriesManager() {
  const targetSel = document.getElementById("subCatTargetSelect");
  const listWrap = document.getElementById("subCatManageList");
  if (!targetSel || !listWrap) return;

  const key = targetSel.value || "shop_dir";
  const items = subCategoriesMap[key] || [];

  listWrap.innerHTML = items.length
    ? items
        .map(
          (lbl, idx) => `
          <span style="display:inline-flex; align-items:center; gap:6px; padding:6px 10px; background:#F8FAFC; border:1px solid #CBD5E1; border-radius:999px; font-size:0.82rem; font-weight:600;">
            <span>${esc(lbl)}</span>
            <button type="button" data-edit-sub="${idx}" style="background:none; border:none; cursor:pointer; font-size:0.8rem;" title="ပြင်ရန်">✏️</button>
            <button type="button" data-del-sub="${idx}" style="background:none; border:none; color:#DC2626; cursor:pointer; font-weight:700;" title="ဖျက်ရန်">✕</button>
          </span>
        `
        )
        .join("")
    : `<p style="font-size:0.82rem; color:#64748B;">အမျိုးအစားခွဲ မရှိသေးပါ။</p>`;

  listWrap.querySelectorAll("[data-edit-sub]").forEach((btn) => {
    btn.onclick = async () => {
      const idx = Number(btn.dataset.editSub);
      const oldVal = items[idx];
      const nextVal = prompt("အမျိုးအစားခွဲ နာမည်ပြင်ဆင်ရန်:", oldVal);
      if (!nextVal || !nextVal.trim()) return;
      const updated = [...items];
      updated[idx] = nextVal.trim();
      await set(ref(db, `settings/subcategories/${key}`), updated);
    };
  });

  listWrap.querySelectorAll("[data-del-sub]").forEach((btn) => {
    btn.onclick = async () => {
      const idx = Number(btn.dataset.delSub);
      if (!confirm(`"${items[idx]}" ကို ဖျက်ပစ်မှာ သေချာပါသလား?`)) return;
      const updated = items.filter((_, i) => i !== idx);
      await set(ref(db, `settings/subcategories/${key}`), updated);
    };
  });
}

onValue(ref(db, "settings/subcategories"), (snap) => {
  const val = snap.val() || {};
  subCategoriesMap = {
    cafe_drink: Array.isArray(val.cafe_drink) && val.cafe_drink.length ? val.cafe_drink : [...DEFAULT_SUBCATEGORIES.cafe_drink],
    shop_dir: Array.isArray(val.shop_dir) && val.shop_dir.length ? val.shop_dir : [...DEFAULT_SUBCATEGORIES.shop_dir],
    hosp_tags: Array.isArray(val.hosp_tags) && val.hosp_tags.length ? val.hosp_tags : [...DEFAULT_SUBCATEGORIES.hosp_tags]
  };
  renderSubCategoriesManager();
});

document.getElementById("subCatTargetSelect")?.addEventListener("change", renderSubCategoriesManager);

async function addSubCategoryItem(targetKey, rawLabel) {
  const clean = String(rawLabel || "").trim();
  if (!clean) return false;
  const current = subCategoriesMap[targetKey] || [];
  if (current.includes(clean)) {
    alert("ဤအမျိုးအစား ရှိပြီးသား ဖြစ်ပါသည်။");
    return false;
  }
  await set(ref(db, `settings/subcategories/${targetKey}`), [...current, clean]);
  return true;
}

document.getElementById("addSubCatManageBtn")?.addEventListener("click", async () => {
  const targetKey = document.getElementById("subCatTargetSelect")?.value || "shop_dir";
  const inp = document.getElementById("newSubCatInput");
  if (!inp || !inp.value.trim()) return;
  const ok = await addSubCategoryItem(targetKey, inp.value);
  if (ok) inp.value = "";
});

// ==========================================
// MULTIPLE PHONE NUMBERS (+ / ✕)
// ==========================================
function setPhoneRows(phonesText = "") {
  const wrap = document.getElementById("phoneList");
  if (!wrap) return;
  const parts = String(phonesText || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const list = parts.length ? parts : [""];
  wrap.innerHTML = "";
  list.forEach((phone, idx) => {
    const row = document.createElement("div");
    row.className = "phone-row";
    row.style.cssText = "display:flex; gap:6px; align-items:center;";
    row.innerHTML = `
      <input type="tel" class="phone-input" placeholder="09123456789" value="${esc(phone)}" style="margin:0; flex:1;" />
      ${idx > 0 ? `<button type="button" class="btn-del-mini remove-phone-btn">✕</button>` : ""}
    `;
    row.querySelector(".remove-phone-btn")?.addEventListener("click", () => row.remove());
    wrap.appendChild(row);
  });
}

document.getElementById("addPhoneBtn")?.addEventListener("click", () => {
  const wrap = document.getElementById("phoneList");
  if (!wrap) return;
  const row = document.createElement("div");
  row.className = "phone-row";
  row.style.cssText = "display:flex; gap:6px; align-items:center;";
  row.innerHTML = `
    <input type="tel" class="phone-input" placeholder="09xxxxxxxxx" style="margin:0; flex:1;" />
    <button type="button" class="btn-del-mini remove-phone-btn">✕</button>
  `;
  row.querySelector(".remove-phone-btn").addEventListener("click", () => row.remove());
  wrap.appendChild(row);
});

function collectPhoneNumbers() {
  const joined = [...document.querySelectorAll("#phoneList .phone-input")]
    .map((inp) => inp.value.trim())
    .filter(Boolean)
    .join(", ");
  const hidden = document.getElementById("lPhone");
  if (hidden) hidden.value = joined;
  return joined;
}

// ==========================================
// CONDITIONAL DYNAMIC FORM PER CATEGORY (ALL TYPES)
// ==========================================
function addRepeaterRow(containerId, htmlTemplate) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const div = document.createElement("div");
  div.className = "dyn-group";
  div.innerHTML = htmlTemplate;
  div.querySelectorAll("[data-remove-group]").forEach((btn) => {
    btn.onclick = () => div.remove();
  });
  container.appendChild(div);
  return div;
}

function renderModernSubCategoryPills({ containerEl, targetKey, checkboxClass, addBtnLabel, existingExtra, catId }) {
  if (!containerEl) return;
  const subTypes = Array.isArray(existingExtra.sub_types) ? existingExtra.sub_types : [];
  const options = subCategoriesMap[targetKey] || DEFAULT_SUBCATEGORIES[targetKey] || [];
  const mergedOpts = [...new Set([...options, ...subTypes])];

  containerEl.innerHTML =
    mergedOpts
      .map(
        (opt) => `
        <span class="chk-pill sub-pill-item" data-pill-val="${esc(opt)}" style="padding:4px 8px; transition:all 0.15s ease;">
          <label style="display:inline-flex; align-items:center; gap:5px; margin:0; cursor:pointer;">
            <input type="checkbox" class="${checkboxClass}" value="${esc(opt)}" ${subTypes.includes(opt) ? "checked" : ""} />
            <span class="sub-pill-text">${esc(opt)}</span>
          </label>
          <button type="button" class="sub-pill-edit-btn" style="background:none; border:none; cursor:pointer; font-size:0.78rem; padding:0 3px;" title="ပြင်ရန်">✏️</button>
          <button type="button" class="sub-pill-del-btn" style="background:none; border:none; color:#DC2626; cursor:pointer; font-weight:700; font-size:0.78rem; padding:0 3px;" title="ဖျက်ရန်">✕</button>
        </span>`
      )
      .join("") +
    `<button type="button" class="btn-mini sub-pill-add-trigger">${addBtnLabel}</button>`;

  const getCheckedList = () =>
    [...containerEl.querySelectorAll(`.${checkboxClass}:checked`)].map((c) => c.value);

  containerEl.querySelectorAll(".sub-pill-edit-btn").forEach((editBtn) => {
    editBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const pill = editBtn.closest(".sub-pill-item");
      if (!pill) return;
      const oldVal = pill.dataset.pillVal;
      const wasChecked = pill.querySelector(`.${checkboxClass}`)?.checked || false;

      pill.style.background = "#EFF6FF";
      pill.style.borderColor = "#0F3D6E";
      pill.innerHTML = `
        <input type="text" class="inline-sub-input" value="${esc(oldVal)}" style="width:130px; min-width:90px; padding:3px 7px; margin:0; font-size:0.8rem; border:1px solid #93C5FD; border-radius:6px;" />
        <button type="button" class="inline-sub-save" style="background:#16A34A; color:#fff; border:none; border-radius:6px; padding:3px 7px; font-size:0.75rem; font-weight:700; cursor:pointer;">✓</button>
        <button type="button" class="inline-sub-cancel" style="background:#E2E8F0; color:#334155; border:none; border-radius:6px; padding:3px 7px; font-size:0.75rem; font-weight:700; cursor:pointer;">✕</button>
      `;

      const inp = pill.querySelector(".inline-sub-input");
      inp.focus();
      inp.select();

      const commitEdit = async () => {
        const cleanNew = inp.value.trim();
        if (!cleanNew || cleanNew === oldVal) {
          const cur = getCheckedList();
          renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: cur, hosp_tags: catId === "hospital" ? cur : existingExtra.hosp_tags });
          return;
        }
        const curList = subCategoriesMap[targetKey] || [...(DEFAULT_SUBCATEGORIES[targetKey] || [])];
        const nextList = curList.includes(oldVal)
          ? curList.map((x) => (x === oldVal ? cleanNew : x))
          : [...curList, cleanNew];
        subCategoriesMap[targetKey] = nextList;
        await set(ref(db, `settings/subcategories/${targetKey}`), nextList);

        const nextChecked = getCheckedList();
        if (wasChecked && !nextChecked.includes(cleanNew)) nextChecked.push(cleanNew);
        renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: nextChecked, hosp_tags: catId === "hospital" ? nextChecked : existingExtra.hosp_tags });
      };

      pill.querySelector(".inline-sub-save").onclick = commitEdit;
      pill.querySelector(".inline-sub-cancel").onclick = () => {
        const restored = getCheckedList();
        if (wasChecked && !restored.includes(oldVal)) restored.push(oldVal);
        renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: restored, hosp_tags: catId === "hospital" ? restored : existingExtra.hosp_tags });
      };
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          commitEdit();
        } else if (ev.key === "Escape") {
          pill.querySelector(".inline-sub-cancel").click();
        }
      });
    });
  });

  containerEl.querySelectorAll(".sub-pill-del-btn").forEach((delBtn) => {
    delBtn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const pill = delBtn.closest(".sub-pill-item");
      const targetVal = pill?.dataset.pillVal;
      if (!targetVal) return;
      if (!confirm(`"${targetVal}" ကို ဖျက်ပစ်မှာ သေချာပါသလား?`)) return;
      const curList = subCategoriesMap[targetKey] || [...(DEFAULT_SUBCATEGORIES[targetKey] || [])];
      const nextList = curList.filter((x) => x !== targetVal);
      subCategoriesMap[targetKey] = nextList;
      await set(ref(db, `settings/subcategories/${targetKey}`), nextList);
      const nextChecked = getCheckedList().filter((v) => v !== targetVal);
      renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: nextChecked, hosp_tags: catId === "hospital" ? nextChecked : existingExtra.hosp_tags });
    });
  });

  const addTrigger = containerEl.querySelector(".sub-pill-add-trigger");
  if (addTrigger) {
    addTrigger.addEventListener("click", (e) => {
      e.preventDefault();
      const creator = document.createElement("span");
      creator.className = "chk-pill";
      creator.style.cssText = "padding:4px 8px; background:#EFF6FF; border-color:#0F3D6E;";
      creator.innerHTML = `
        <input type="text" class="inline-new-sub-inp" placeholder="ဥပမာ - 💻 Computer" style="width:140px; min-width:100px; padding:3px 7px; margin:0; font-size:0.8rem; border:1px solid #93C5FD; border-radius:6px;" />
        <button type="button" class="inline-new-sub-ok" style="background:#0F3D6E; color:#fff; border:none; border-radius:6px; padding:3px 8px; font-size:0.75rem; font-weight:700; cursor:pointer;">ထည့်</button>
        <button type="button" class="inline-new-sub-no" style="background:#E2E8F0; color:#334155; border:none; border-radius:6px; padding:3px 7px; font-size:0.75rem; font-weight:700; cursor:pointer;">✕</button>
      `;
      addTrigger.replaceWith(creator);
      const inp = creator.querySelector(".inline-new-sub-inp");
      inp.focus();

      const commitNew = async () => {
        const clean = inp.value.trim();
        if (!clean) {
          const cur = getCheckedList();
          renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: cur, hosp_tags: catId === "hospital" ? cur : existingExtra.hosp_tags });
          return;
        }
        const checkedNow = getCheckedList();
        const curList = subCategoriesMap[targetKey] || [...(DEFAULT_SUBCATEGORIES[targetKey] || [])];
        if (!curList.includes(clean)) {
          const nextList = [...curList, clean];
          subCategoriesMap[targetKey] = nextList;
          await set(ref(db, `settings/subcategories/${targetKey}`), nextList);
        }
        const mergedNow = [...new Set([...checkedNow, clean])];
        renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: mergedNow, hosp_tags: catId === "hospital" ? mergedNow : existingExtra.hosp_tags });
      };

      creator.querySelector(".inline-new-sub-ok").onclick = commitNew;
      creator.querySelector(".inline-new-sub-no").onclick = () => {
        const cur = getCheckedList();
        renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: cur, hosp_tags: catId === "hospital" ? cur : existingExtra.hosp_tags });
      };
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          commitNew();
        }
      });
    });
  }
}

function normalizeCategoryKey(catId) {
  const raw = String(catId || "").trim().toLowerCase();
  if (raw.includes("ambulance") || raw.includes("လူနာတင်")) return "ambulance";
  if (raw.includes("hospital") || raw.includes("clinic") || raw.includes("ဆေးရုံ") || raw.includes("ဆေးခန်း")) return "hospital";
  if (raw.includes("bus") || raw.includes("ကားဂိတ်")) return "bus";
  if (raw.includes("restaurant") || raw.includes("စားသောက်ဆိုင်")) return "restaurant";
  if (raw.includes("hotel") || raw.includes("ဟိုတယ်") || raw.includes("တည်းခို")) return "hotel";
  if (raw.includes("cafe") || raw.includes("drink") || raw.includes("အစားအသောက်")) return "cafe_drink";
  if (raw.includes("owai") || raw.includes("အိုးဝေ")) return "owai";
  if (raw.includes("shop") || raw.includes("ဆိုင်များ")) return "shop_dir";
  if (raw.includes("bank") || raw.includes("gov") || raw.includes("ဘဏ်") || raw.includes("အစိုးရ")) return "bank_gov";
  if (raw.includes("job") || raw.includes("အလုပ်")) return "jobs";
  if (raw.includes("estate") || raw.includes("အိမ်ခြံမြေ")) return "real_estate";
  return raw;
}

function renderDynamicCategoryForm(catId, existingExtra = {}) {
  const box = document.getElementById("dynamicCategoryFields");
  if (!box) return;

  const normCat = normalizeCategoryKey(catId);
  const scopeKey = normCat || String(catId || "general").trim();

  // Ensure a dedicated Two-Tier container always sits above category-specific fields
  let universalWrap = document.getElementById("universalDirTwoTierWrap");
  if (!universalWrap) {
    universalWrap = document.createElement("div");
    universalWrap.id = "universalDirTwoTierWrap";
    box.parentElement?.insertBefore(universalWrap, box);
  }
  if (typeof window.mountDirectoryTwoTierPicker === "function") {
    window.mountDirectoryTwoTierPicker({
      mountId: "universalDirTwoTierWrap",
      scopeKey,
      placeholderSub: "ကဏ္ဍခွဲအသစ် ထည့်ရန်...",
      existingExtra
    });
  }

  if (normCat === "shop_dir") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🏪 ဆိုင် အချက်အလက်များ</h3>
        <div style="background:#F0F9FF; border:1px solid #BAE6FD; border-radius:12px; padding:12px; margin-bottom:10px;">
          <div style="font-weight:800; color:#0F3D6E; font-size:0.88rem; margin-bottom:8px;">🗂️ ကဏ္ဍ ရွေးချယ်ရန် (ပင်မကဏ္ဍ ➔ ကဏ္ဍခွဲ)</div>
          <div class="dyn-row" style="margin-bottom:8px;">
            <div style="flex:1;">
              <label style="margin-top:0; font-size:0.8rem;">၁။ ပင်မကဏ္ဍ (Main Category) *</label>
              <div style="display:flex; gap:4px; align-items:center;">
                <select id="dirShopMainSelect" style="margin:0; flex:1;"></select>
                <button type="button" id="dirShopAddMainBtn" class="btn-mini" style="padding:7px 9px;" title="ပင်မကဏ္ဍအသစ်ထည့်">➕</button>
                <button type="button" id="dirShopEditMainBtn" class="btn-mini" style="padding:7px 9px; background:#FEF3C7;" title="ပင်မကဏ္ဍစာသားပြင်">✏️</button>
                <button type="button" id="dirShopDelMainBtn" class="btn-mini" style="padding:7px 9px; background:#FEE2E2; color:#DC2626;" title="ပင်မကဏ္ဍဖျက်">🗑️</button>
              </div>
            </div>
            <div style="flex:1;">
              <label style="margin-top:0; font-size:0.8rem;">၂။ ကဏ္ဍခွဲ (Sub-Category)</label>
              <select id="dirShopSubSelect" style="margin:0; width:100%;">
                <option value="">-- ကဏ္ဍခွဲ မရွေးပါ (ပင်မကဏ္ဍအားလုံး) --</option>
              </select>
            </div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <input type="text" id="dirShopNewSubInput" placeholder="ကဏ္ဍခွဲအသစ် ထည့်ရန် (ဥပမာ - နှုတ်ခမ်းနီ)" style="margin:0; flex:1; min-width:140px; font-size:0.82rem; padding:6px 10px;" />
            <button type="button" id="dirShopAddSubBtn" class="btn-mini" style="padding:6px 10px;">+ ကဏ္ဍခွဲထည့်</button>
            <button type="button" id="dirShopEditSubBtn" class="btn-mini" style="padding:6px 9px; background:#FEF3C7;">✏️ ပြင်</button>
            <button type="button" id="dirShopDelSubBtn" class="btn-mini" style="padding:6px 9px; background:#FEE2E2; color:#DC2626;">🗑️</button>
          </div>
        </div>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_shop_type" placeholder="အခြားမှတ်ချက် (ဥပမာ - လက်လီ/လက္ကား)" value="${esc(existingExtra.shop_type || "")}" />
          <input type="text" id="ext_shop_hours" placeholder="🕒 ဖွင့်ချိန် - ပိတ်ချိန်" value="${esc(existingExtra.hours || "")}" />
          <input type="text" id="ext_shop_off" placeholder="🚫 ပိတ်ရက်" value="${esc(existingExtra.off_days || "")}" />
        </div>
        <div id="shopItemsContainer"></div>
        <button type="button" class="btn-mini" id="addShopItemBtn">➕ ရောင်းချသည့် ပစ္စည်း ထပ်တိုးရန်</button>
      </div>
    `;
    if (typeof window.initDirShopTwoTierUI === "function") {
      window.initDirShopTwoTierUI(existingExtra);
    }
    const addItem = (txt = "") =>
      addRepeaterRow("shopItemsContainer", `<div class="dyn-row"><input type="text" class="shop-item-txt" placeholder="အဓိက ရောင်းချသည့် ပစ္စည်း" value="${esc(txt)}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    (existingExtra.items?.length ? existingExtra.items : [""]).forEach(addItem);
    document.getElementById("addShopItemBtn").onclick = () => addItem("");
    return;
  }


  if (normCat === "cafe_drink") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>☕ အစားအသောက်ဆိုင် အချက်အလက်များ</h3>
        
        <div class="dyn-row" style="margin-bottom:8px;">
          <label class="chk-pill"><input type="checkbox" id="ext_cafe_delivery" ${existingExtra.has_delivery ? "checked" : ""} /> 🛵 Delivery</label>
          <input type="text" id="ext_cafe_hours" placeholder="🕒 ဆိုင်ဖွင့်ချိန် - ပိတ်ချိန်" value="${esc(existingExtra.hours || "")}" />
        </div>
        <label><b>🍹 သောက်ကောင်းသည့် Drinks များနှင့် ဈေးနှုန်း</b></label>
        <div id="cafeDrinksContainer"></div>
        <button type="button" class="btn-mini" id="addCafeDrinkBtn" style="margin-bottom:8px;">➕ Drink ထပ်တိုးရန်</button>
        <label style="display:block;"><b>🍰 စားကောင်းသည့် အစားအစာ / မုန့် နှင့် ဈေးနှုန်း</b></label>
        <div id="cafeFoodsContainer"></div>
        <button type="button" class="btn-mini" id="addCafeFoodBtn">➕ အစားအစာ / မုန့် ထပ်တိုးရန်</button>
      </div>
    `;
    if (typeof window.mountDirectoryTwoTierPicker === "function") {
      window.mountDirectoryTwoTierPicker({
        mountId: "cafeTwoTierMount",
        scopeKey: "cafe_drink",
        placeholderSub: "ကဏ္ဍခွဲအသစ် ထည့်ရန် (ဥပမာ - Iced Latte / Bubble Tea)",
        existingExtra
      });
    }
    const addDrink = (d = {}) =>
      addRepeaterRow("cafeDrinksContainer", `<div class="dyn-row"><input type="text" class="drink-name" placeholder="Coffee / Drink အမည်" value="${esc(d.name || "")}" /><input type="text" class="drink-price" placeholder="ဈေးနှုန်း (ကျပ်)" value="${esc(d.price || "")}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    const addFood = (f = {}) =>
      addRepeaterRow("cafeFoodsContainer", `<div class="dyn-row"><input type="text" class="menu-name" placeholder="အစားအစာ / မုန့် အမည်" value="${esc(f.name || "")}" /><input type="text" class="menu-price" placeholder="ဈေးနှုန်း (ကျပ်)" value="${esc(f.price || "")}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    (existingExtra.drinks?.length ? existingExtra.drinks : [{}]).forEach(addDrink);
    (existingExtra.foods?.length ? existingExtra.foods : [{}]).forEach(addFood);
    document.getElementById("addCafeDrinkBtn").onclick = () => addDrink({});
    document.getElementById("addCafeFoodBtn").onclick = () => addFood({});
    return;
  }

  if (normCat === "hospital") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🏥 ဆေးရုံ / ဆေးခန်း အချက်အလက်များ</h3>
        
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_hosp_hours" placeholder="🕒 ဖွင့်ချိန် - ပိတ်ချိန် (ဥပမာ - ၂၄ နာရီ / 8:00 AM - 8:00 PM)" value="${esc(existingExtra.hours || "")}" />
          <input type="text" id="ext_hosp_booking" placeholder="📋 Booking / စမ်းသပ်ခ မှတ်ချက် (ဥပမာ - ဖုန်းကြိုဆက်နိုင်သည်)" value="${esc(existingExtra.booking_note || "")}" />
        </div>
        <div id="hospExtraContainer" style="margin-bottom:8px;"></div>
        <button type="button" class="btn-mini" id="addHospExtraBtn" style="margin-bottom:10px;">➕ အခြားဝန်ဆောင်မှု / အချက်အလက် ထပ်တိုးရန်</button>
        <div id="doctorsContainer"></div>
        <button type="button" class="btn-mini" id="addDoctorBtn">➕ ဆရာဝန် / ဆရာမ အချိန်ဇယား ထပ်တိုးရန်</button>
      </div>
    `;
    if (typeof window.mountDirectoryTwoTierPicker === "function") {
      window.mountDirectoryTwoTierPicker({
        mountId: "hospTwoTierMount",
        scopeKey: "hospital",
        placeholderSub: "ကဏ္ဍခွဲအသစ် ထည့်ရန် (ဥပမာ - အထူးကုပြင်ပလူနာ)",
        existingExtra: {
          ...existingExtra,
          sub_types: Array.isArray(existingExtra.hosp_tags) ? existingExtra.hosp_tags : (existingExtra.sub_types || [])
        }
      });
    }
    const addHospExtra = (txt = "") =>
      addRepeaterRow(
        "hospExtraContainer",
        `<div class="dyn-row"><input type="text" class="hosp-extra-item" placeholder="ဥပမာ - Ultrasound / ECG / မျက်စိစမ်းသပ်ခန်း ရှိသည်" value="${esc(txt)}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`
      );
    (existingExtra.extra_notes || []).forEach(addHospExtra);
    document.getElementById("addHospExtraBtn").onclick = () => addHospExtra("");

    const addDoc = (d = {}) =>
      addRepeaterRow(
        "doctorsContainer",
        `
        <div class="dyn-row">
          <input type="text" class="doc-name" placeholder="ဆရာဝန် / ဆရာမ အမည် & အထူးကု *" value="${esc(d.name || "")}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
        <div class="dyn-row">
          <input type="text" class="doc-days" placeholder="📅 ပြသသည့်နေ့ (ဥပမာ - တနင်္လာ မှ သောကြာ)" value="${esc(d.days || "")}" />
          <input type="text" class="doc-morning" placeholder="☀️ မနက်ပိုင်း ပြသချိန်" value="${esc(d.morning || "")}" />
        </div>
        <div class="dyn-row">
          <input type="text" class="doc-evening" placeholder="🌙 ညနေပိုင်း ပြသချိန်" value="${esc(d.evening || "")}" />
          <input type="text" class="doc-off" placeholder="🚫 ပိတ်ရက်" value="${esc(d.off_days || "")}" />
        </div>
      `
      );
    (existingExtra.doctors?.length ? existingExtra.doctors : [{}]).forEach(addDoc);
    document.getElementById("addDoctorBtn").onclick = () => addDoc({});
    return;
  }

  if (normCat === "ambulance") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🚑 Ambulance အရေးပေါ် အချက်အလက်</h3>
        <input type="text" id="ext_amb_service" placeholder="ဝန်ဆောင်မှု (ဥပမာ - ၂၄ နာရီ အခမဲ့ လူနာတင်ယာဉ် / အောက်ဆီဂျင်)" value="${esc(existingExtra.service_info || "")}" />
      </div>
    `;
    return;
  }

  if (normCat === "restaurant") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🍜 စားသောက်ဆိုင် အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_rest_cuisine" placeholder="အစားအစာ အမျိုးအစား (မြန်မာ/တရုတ်/ရှမ်း)" value="${esc(existingExtra.cuisine || "")}" />
          <input type="text" id="ext_rest_hours" placeholder="🕒 ဖွင့်ချိန် - ပိတ်ချိန်" value="${esc(existingExtra.hours || "")}" />
          <label class="chk-pill"><input type="checkbox" id="ext_rest_deli" ${existingExtra.delivery ? "checked" : ""} /> �� Delivery ရှိသည်</label>
        </div>
        <div id="restMenuContainer"></div>
        <button type="button" class="btn-mini" id="addRestMenuBtn">➕ ဟင်းပွဲ / မီနူး ထပ်တိုးရန်</button>
      </div>
    `;
    const addMenu = (m = {}) =>
      addRepeaterRow("restMenuContainer", `<div class="dyn-row"><input type="text" class="menu-name" placeholder="ဟင်းပွဲ / မီနူး အမည်" value="${esc(m.name || "")}" /><input type="text" class="menu-price" placeholder="ဈေးနှုန်း (ကျပ်)" value="${esc(m.price || "")}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    (existingExtra.menu?.length ? existingExtra.menu : [{}]).forEach(addMenu);
    document.getElementById("addRestMenuBtn").onclick = () => addMenu({});
    return;
  }

  if (normCat === "hotel") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🏨 Hotel / တည်းခိုခန်း အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_hotel_range" placeholder="💰 အခန်းဈေးနှုန်း (ဥပမာ - ၃၅,၀၀၀ မှ ၁၂၀,၀၀၀)" value="${esc(existingExtra.price_range || "")}" />
          <input type="text" id="ext_hotel_in" placeholder="Check-in (2:00 PM)" value="${esc(existingExtra.checkin || "")}" />
          <input type="text" id="ext_hotel_out" placeholder="Check-out (12:00 PM)" value="${esc(existingExtra.checkout || "")}" />
        </div>
        <div class="dyn-row" style="margin-bottom:8px;">
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_wifi" ${existingExtra.wifi ? "checked" : ""} /> 📶 Free Wi-Fi</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_park" ${existingExtra.parking ? "checked" : ""} /> 🅿️ ကားပါကင်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_bf" ${existingExtra.breakfast ? "checked" : ""} /> 🍳 မနက်စာပါသည်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_ac" ${existingExtra.ac ? "checked" : ""} /> ❄️ Aircon</label>
        </div>
        <div id="hotelRoomsContainer"></div>
        <button type="button" class="btn-mini" id="addHotelRoomBtn">➕ အခန်းအမျိုးအစား ထပ်တိုးရန်</button>
      </div>
    `;
    const addRoom = (rm = {}) =>
      addRepeaterRow("hotelRoomsContainer", `<div class="dyn-row"><input type="text" class="room-type" placeholder="အခန်းအမျိုးအစား (Standard / Deluxe / VIP)" value="${esc(rm.type || "")}" /><input type="text" class="room-price" placeholder="တစ်ည ဈေးနှုန်း" value="${esc(rm.price || "")}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    (existingExtra.rooms?.length ? existingExtra.rooms : [{}]).forEach(addRoom);
    document.getElementById("addHotelRoomBtn").onclick = () => addRoom({});
    return;
  }

  if (normCat === "jobs") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>💼 အလုပ်အကိုင် အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_job_pos" placeholder="ရာထူး (Position)" value="${esc(existingExtra.position || "")}" />
          <input type="text" id="ext_job_sal" placeholder="💰 လစာ (Salary)" value="${esc(existingExtra.salary || "")}" />
        </div>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_job_type" placeholder="အချိန်ပြည့် / အချိန်ပိုင်း" value="${esc(existingExtra.job_type || "")}" />
          <input type="text" id="ext_job_dead" placeholder="📅 လျှောက်ထားရန် နောက်ဆုံးရက်" value="${esc(existingExtra.deadline || "")}" />
        </div>
        <div id="jobReqContainer"></div>
        <button type="button" class="btn-mini" id="addJobReqBtn">➕ လိုအပ်ချက် (Requirement) ထပ်တိုးရန်</button>
      </div>
    `;
    const addReq = (txt = "") =>
      addRepeaterRow("jobReqContainer", `<div class="dyn-row"><input type="text" class="job-req-txt" placeholder="အသက် / ပညာအရည်အချင်း / အတွေ့အကြုံ" value="${esc(txt)}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    (existingExtra.requirements?.length ? existingExtra.requirements : [""]).forEach(addReq);
    document.getElementById("addJobReqBtn").onclick = () => addReq("");
    return;
  }

  if (normCat === "real_estate") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🏠 အိမ်ခြံမြေ အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <select id="ext_re_deal">
            <option value="ရောင်းမည်" ${existingExtra.deal_type === "ရောင်းမည်" ? "selected" : ""}>ရောင်းမည်</option>
            <option value="ငှားမည်" ${existingExtra.deal_type === "ငှားမည်" ? "selected" : ""}>ငှားမည်</option>
          </select>
          <input type="text" id="ext_re_price" placeholder="💰 ဈေးနှုန်း (သိန်း / တစ်လ)" value="${esc(existingExtra.price || "")}" />
          <input type="text" id="ext_re_area" placeholder="📐 အကျယ်အဝန်း (ပေ ၄၀ x ၆၀)" value="${esc(existingExtra.area_size || "")}" />
        </div>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_re_owner" placeholder="စာရွက်စာတမ်း (ဂရန်မြေ / ဘိုးဘွားပိုင်)" value="${esc(existingExtra.ownership || "")}" />
        </div>
        <div id="reFeatContainer"></div>
        <button type="button" class="btn-mini" id="addReFeatBtn">➕ အိမ်ပါဝင်ပစ္စည်း / ထူးခြားချက် ထပ်တိုးရန်</button>
      </div>
    `;
    const addFeat = (txt = "") =>
      addRepeaterRow("reFeatContainer", `<div class="dyn-row"><input type="text" class="re-feat-txt" placeholder="အိပ်ခန်း / ရေမီးအစုံ / လမ်းမတန်း..." value="${esc(txt)}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    (existingExtra.features?.length ? existingExtra.features : [""]).forEach(addFeat);
    document.getElementById("addReFeatBtn").onclick = () => addFeat("");
    return;
  }

  // News, Events, Pagoda, Parks, History & Custom Categories
  box.innerHTML = `
    <div class="dyn-box">
      <h3>📌 အသေးစိတ် အချက်အလက်များ</h3>
      <div class="dyn-row" style="margin-bottom:8px;">
        <input type="text" id="ext_gen_date" placeholder="📅 ရက်စွဲ / ဖွင့်လှစ်ချိန် / ပွဲတော်ရက်" value="${esc(existingExtra.event_date || "")}" />
      </div>
      <div id="genHighlightsContainer" style="margin-bottom:8px;"></div>
      <button type="button" class="btn-mini" id="addGenHighlightBtn" style="margin-bottom:8px;">➕ အဓိက အချက်အလက် ထပ်တိုးရန်</button>
      <div id="storyBlocksContainer"></div>
      <button type="button" class="btn-mini" id="addStoryBlockBtn">➕ စာပိုဒ် / ဓာတ်ပုံ ထပ်တိုးရန်</button>
    </div>
  `;
  const addHighlight = (txt = "") =>
    addRepeaterRow("genHighlightsContainer", `<div class="dyn-row"><input type="text" class="gen-hl-txt" placeholder="ထူးခြားချက် / သမိုင်းကြောင်း / သိကောင်းစရာ..." value="${esc(txt)}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
  (existingExtra.highlights?.length ? existingExtra.highlights : []).forEach(addHighlight);
  document.getElementById("addGenHighlightBtn").onclick = () => addHighlight("");

  const addStory = (sb = {}) =>
    addRepeaterRow(
      "storyBlocksContainer",
      `
      <div class="dyn-row">
        <textarea class="story-text" rows="2" placeholder="အကြောင်းအရာ စာပိုဒ်...">${esc(sb.text || "")}</textarea>
        <button type="button" class="btn-del-mini" data-remove-group>✕</button>
      </div>
      <div class="dyn-row">
        <input type="file" class="story-file" accept="image/*" />
        <input type="url" class="story-img-url" placeholder="သို့မဟုတ် ဓာတ်ပုံ URL" value="${esc(sb.image_url || "")}" />
      </div>
    `
    );
  (existingExtra.story_blocks?.length ? existingExtra.story_blocks : []).forEach(addStory);
  document.getElementById("addStoryBlockBtn").onclick = () => addStory({});
}

document.getElementById("lCategory")?.addEventListener("change", (e) => {
  renderDynamicCategoryForm(e.target.value, {});
});

async function collectDynamicExtraData(catId) {
  const normCat = normalizeCategoryKey(catId);

  if (normCat === "shop_dir") {
    const mainVal = (document.getElementById("dirShopMainSelect")?.value || "").trim();
    const subVal = (document.getElementById("dirShopSubSelect")?.value || "").trim();
    const sub_types = [mainVal, subVal].filter(Boolean);
    const items = [...document.querySelectorAll("#shopItemsContainer .shop-item-txt")].map((i) => i.value.trim()).filter(Boolean);
    return {
      main_sub_category: mainVal,
      sub_sub_category: subVal,
      sub_types,
      shop_type: document.getElementById("ext_shop_type")?.value.trim() || "",
      hours: document.getElementById("ext_shop_hours")?.value.trim() || "",
      off_days: document.getElementById("ext_shop_off")?.value.trim() || "",
      items
    };
  }


  if (normCat === "cafe_drink") {
    const mainVal = (document.getElementById("dirShopMainSelect")?.value || "").trim();
    const subVal = (document.getElementById("dirShopSubSelect")?.value || "").trim();
    const sub_types = [mainVal, subVal].filter(Boolean);
    const drinks = [...document.querySelectorAll("#cafeDrinksContainer .dyn-group")]
      .map((g) => ({
        name: g.querySelector(".drink-name")?.value.trim() || "",
        price: g.querySelector(".drink-price")?.value.trim() || ""
      }))
      .filter((d) => d.name || d.price);
    const foods = [...document.querySelectorAll("#cafeFoodsContainer .dyn-group")]
      .map((g) => ({
        name: g.querySelector(".menu-name")?.value.trim() || "",
        price: g.querySelector(".menu-price")?.value.trim() || ""
      }))
      .filter((f) => f.name || f.price);
    return {
      main_sub_category: mainVal,
      sub_sub_category: subVal,
      sub_types,
      has_delivery: !!document.getElementById("ext_cafe_delivery")?.checked,
      hours: document.getElementById("ext_cafe_hours")?.value.trim() || "",
      drinks,
      foods
    };
  }

  if (normCat === "hospital") {
    const mainVal = (document.getElementById("dirShopMainSelect")?.value || "").trim();
    const subVal = (document.getElementById("dirShopSubSelect")?.value || "").trim();
    const hosp_tags = [mainVal, subVal].filter(Boolean);
    const extra_notes = [...document.querySelectorAll("#hospExtraContainer .hosp-extra-item")].map((i) => i.value.trim()).filter(Boolean);
    const doctors = [...document.querySelectorAll("#doctorsContainer .dyn-group")]
      .map((g) => ({
        name: g.querySelector(".doc-name")?.value.trim() || "",
        days: g.querySelector(".doc-days")?.value.trim() || "",
        morning: g.querySelector(".doc-morning")?.value.trim() || "",
        evening: g.querySelector(".doc-evening")?.value.trim() || "",
        off_days: g.querySelector(".doc-off")?.value.trim() || ""
      }))
      .filter((d) => d.name || d.days || d.morning || d.evening);
    return {
      main_sub_category: mainVal,
      sub_sub_category: subVal,
      sub_types: hosp_tags,
      hosp_tags,
      hours: document.getElementById("ext_hosp_hours")?.value.trim() || "",
      booking_note: document.getElementById("ext_hosp_booking")?.value.trim() || "",
      emergency_24h: hosp_tags.some((t) => t.includes("၂၄") || t.includes("24") || t.includes("အရေးပေါ်")),
      has_lab: hosp_tags.some((t) => t.includes("ဓာတ်ခွဲ") || t.includes("X-Ray")),
      extra_notes,
      doctors
    };
  }

  if (normCat === "ambulance") {
    const _mVal = (document.getElementById("dirShopMainSelect")?.value || "").trim();
    const _sVal = (document.getElementById("dirShopSubSelect")?.value || "").trim();
    return {
      main_sub_category: _mVal,
      sub_sub_category: _sVal,
      sub_types: [_mVal, _sVal].filter(Boolean), service_info: document.getElementById("ext_amb_service")?.value.trim() || "" };
  }

  if (normCat === "bus") {
    const extra_notes = [...document.querySelectorAll("#busExtraContainer .bus-extra-item")].map((i) => i.value.trim()).filter(Boolean);
    const routes = [...document.querySelectorAll("#busRoutesContainer .dyn-group")]
      .map((g) => ({
        route: g.querySelector(".br-route")?.value.trim() || "",
        price: g.querySelector(".br-price")?.value.trim() || "",
        times: g.querySelector(".br-times")?.value.trim() || "",
        daily_count: g.querySelector(".br-count")?.value.trim() || "",
        bus_type: g.querySelector(".br-type")?.value.trim() || "",
        has_parcel: !!g.querySelector(".br-parcel")?.checked
      }))
      .filter((r) => r.route || r.price || r.times || r.bus_type);
    const _mVal = (document.getElementById("dirShopMainSelect")?.value || "").trim();
    const _sVal = (document.getElementById("dirShopSubSelect")?.value || "").trim();
    return {
      main_sub_category: _mVal,
      sub_sub_category: _sVal,
      sub_types: [_mVal, _sVal].filter(Boolean),
      has_parcel: !!document.getElementById("ext_bus_parcel")?.checked,
      extra_notes,
      routes
    };
  }

  if (normCat === "restaurant") {
    const menu = [...document.querySelectorAll("#restMenuContainer .dyn-group")]
      .map((g) => ({
        name: g.querySelector(".menu-name")?.value.trim() || "",
        price: g.querySelector(".menu-price")?.value.trim() || ""
      }))
      .filter((m) => m.name || m.price);
    const _mVal = (document.getElementById("dirShopMainSelect")?.value || "").trim();
    const _sVal = (document.getElementById("dirShopSubSelect")?.value || "").trim();
    return {
      main_sub_category: _mVal,
      sub_sub_category: _sVal,
      sub_types: [_mVal, _sVal].filter(Boolean),
      cuisine: document.getElementById("ext_rest_cuisine")?.value.trim() || "",
      hours: document.getElementById("ext_rest_hours")?.value.trim() || "",
      delivery: !!document.getElementById("ext_rest_deli")?.checked,
      menu
    };
  }

  if (normCat === "hotel") {
    const rooms = [...document.querySelectorAll("#hotelRoomsContainer .dyn-group")]
      .map((g) => ({
        type: g.querySelector(".room-type")?.value.trim() || "",
        price: g.querySelector(".room-price")?.value.trim() || ""
      }))
      .filter((r) => r.type || r.price);
    const _mVal = (document.getElementById("dirShopMainSelect")?.value || "").trim();
    const _sVal = (document.getElementById("dirShopSubSelect")?.value || "").trim();
    return {
      main_sub_category: _mVal,
      sub_sub_category: _sVal,
      sub_types: [_mVal, _sVal].filter(Boolean),
      price_range: document.getElementById("ext_hotel_range")?.value.trim() || "",
      checkin: document.getElementById("ext_hotel_in")?.value.trim() || "",
      checkout: document.getElementById("ext_hotel_out")?.value.trim() || "",
      wifi: !!document.getElementById("ext_hotel_wifi")?.checked,
      parking: !!document.getElementById("ext_hotel_park")?.checked,
      breakfast: !!document.getElementById("ext_hotel_bf")?.checked,
      ac: !!document.getElementById("ext_hotel_ac")?.checked,
      rooms
    };
  }

  if (normCat === "owai") {
    const _mVal = (document.getElementById("dirShopMainSelect")?.value || "").trim();
    const _sVal = (document.getElementById("dirShopSubSelect")?.value || "").trim();
    return {
      main_sub_category: _mVal,
      sub_sub_category: _sVal,
      sub_types: [_mVal, _sVal].filter(Boolean),
      driver_name: document.getElementById("ext_owai_driver")?.value.trim() || "",
      vehicle_no: document.getElementById("ext_owai_plate")?.value.trim() || "",
      service_area: document.getElementById("ext_owai_area")?.value.trim() || "",
      rate_info: document.getElementById("ext_owai_rate")?.value.trim() || "",
      available_24h: !!document.getElementById("ext_owai_24h")?.checked
    };
  }

  if (normCat === "bank_gov") {
    const services = [...document.querySelectorAll("#bgServicesContainer .bg-svc-txt")].map((i) => i.value.trim()).filter(Boolean);
    const _mVal = (document.getElementById("dirShopMainSelect")?.value || "").trim();
    const _sVal = (document.getElementById("dirShopSubSelect")?.value || "").trim();
    return {
      main_sub_category: _mVal,
      sub_sub_category: _sVal,
      sub_types: [_mVal, _sVal].filter(Boolean),
      branch_code: document.getElementById("ext_bg_branch")?.value.trim() || "",
      hours: document.getElementById("ext_bg_hours")?.value.trim() || "",
      off_days: document.getElementById("ext_bg_off")?.value.trim() || "",
      services
    };
  }

  if (normCat === "jobs") {
    const requirements = [...document.querySelectorAll("#jobReqContainer .job-req-txt")].map((i) => i.value.trim()).filter(Boolean);
    const _mVal = (document.getElementById("dirShopMainSelect")?.value || "").trim();
    const _sVal = (document.getElementById("dirShopSubSelect")?.value || "").trim();
    return {
      main_sub_category: _mVal,
      sub_sub_category: _sVal,
      sub_types: [_mVal, _sVal].filter(Boolean),
      position: document.getElementById("ext_job_pos")?.value.trim() || "",
      salary: document.getElementById("ext_job_sal")?.value.trim() || "",
      job_type: document.getElementById("ext_job_type")?.value.trim() || "",
      deadline: document.getElementById("ext_job_dead")?.value.trim() || "",
      requirements
    };
  }

  if (normCat === "real_estate") {
    const features = [...document.querySelectorAll("#reFeatContainer .re-feat-txt")].map((i) => i.value.trim()).filter(Boolean);
    const _mVal = (document.getElementById("dirShopMainSelect")?.value || "").trim();
    const _sVal = (document.getElementById("dirShopSubSelect")?.value || "").trim();
    return {
      main_sub_category: _mVal,
      sub_sub_category: _sVal,
      sub_types: [_mVal, _sVal].filter(Boolean),
      deal_type: document.getElementById("ext_re_deal")?.value || "ရောင်းမည်",
      price: document.getElementById("ext_re_price")?.value.trim() || "",
      area_size: document.getElementById("ext_re_area")?.value.trim() || "",
      ownership: document.getElementById("ext_re_owner")?.value.trim() || "",
      features
    };
  }

  const highlights = [...document.querySelectorAll("#genHighlightsContainer .gen-hl-txt")].map((i) => i.value.trim()).filter(Boolean);
  const story_blocks = [];
  for (const g of document.querySelectorAll("#storyBlocksContainer .dyn-group")) {
    const text = g.querySelector(".story-text")?.value.trim() || "";
    let image_url = g.querySelector(".story-img-url")?.value.trim() || "";
    const fileInp = g.querySelector(".story-file");
    if (fileInp && fileInp.files && fileInp.files[0]) {
      image_url = await uploadToImgBB(fileInp.files[0]);
    }
    if (text || image_url) story_blocks.push({ text, image_url });
  }
  const mainVal = (document.getElementById("dirShopMainSelect")?.value || "").trim();
  const subVal = (document.getElementById("dirShopSubSelect")?.value || "").trim();
  const sub_types = [mainVal, subVal].filter(Boolean);
  return {
    main_sub_category: mainVal,
    sub_sub_category: subVal,
    sub_types,
    event_date: document.getElementById("ext_gen_date")?.value.trim() || "",
    highlights,
    story_blocks
  };
}

// ==========================================
// 1. LISTINGS CRUD + DUPLICATE + QUICK HIDE
// ==========================================
let listingsCache = {};
let adminVisFilter = "all"; // all | visible | hidden
let adminGroupByCat = false;

function buildAdminListingCardHtml(id, item) {
  const isHidden = !!item.is_hidden;
  const itemCity = item.city || "ဟင်္သာတ";
  const subText = [item.phone, item.address].filter(Boolean).join(" • ");
  return `
    <div class="admin-clean-card ${isHidden ? "is-hidden-card" : ""}">
      <div class="acc-top">
        <img src="${item.image_url || "/assets/logo.png"}" class="acc-thumb" />
        <div class="acc-info">
          <div class="acc-title-row">
            <b class="acc-title">${esc(item.name_mm || "")}</b>
            ${isHidden ? `<span class="acc-hidden-tag">🙈 ဖျောက်ထား</span>` : ""}
          </div>
          <div class="acc-badges">
            <span class="acc-pill city">🏙️ ${esc(itemCity)}</span>
            <span class="acc-pill cat">${esc(getCatLabel(item.category))}</span>
          </div>
          ${subText ? `<div class="acc-sub">${esc(subText)}</div>` : ""}
        </div>
      </div>
      <div class="acc-actions">
        <button type="button" class="acc-btn ${isHidden ? "btn-unhide" : "btn-hide"}" data-toggle-hide="${id}">
          ${isHidden ? "👁️ ပြန်ပြမည်" : "🙈 ဖျောက်မည်"}
        </button>
        <button type="button" class="acc-btn btn-dup" data-dup="${id}">📋 ပွား</button>
        <button type="button" class="acc-btn btn-edit" data-edit="${id}">✏️ ပြင်</button>
        <button type="button" class="acc-btn btn-del" data-del="${id}">🗑️ ဖျက်</button>
      </div>
    </div>
  `;
}

function renderAdminListingsTable() {
  const wrap = document.getElementById("listingsTable");
  if (!wrap) return;

  const q = (document.getElementById("adminListingSearch")?.value || "").trim().toLowerCase();
  const cityFilter = document.getElementById("adminListingCityFilter")?.value || "all";
  const catFilter = document.getElementById("adminListingCatFilter")?.value || "all";

  const allArr = Object.entries(listingsCache).filter(([_id, item]) => Boolean(item));
  const totalAll = allArr.length;
  const totalHidden = allArr.filter(([_id, item]) => Boolean(item.is_hidden)).length;
  const totalVisible = totalAll - totalHidden;

  const entries = allArr
    .filter(([_id, item]) => {
      const isHidden = Boolean(item.is_hidden);
      if (adminVisFilter === "visible" && isHidden) return false;
      if (adminVisFilter === "hidden" && !isHidden) return false;

      const itemCity = item.city || "ဟင်္သာတ";
      if (cityFilter !== "all" && itemCity !== cityFilter) return false;
      if (catFilter !== "all" && item.category !== catFilter) return false;
      if (q) {
        const hay = `${item.name_mm || ""} ${item.name_en || ""} ${item.phone || ""} ${item.address || ""} ${item.keywords || ""} ${itemCity}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b[1].created_at || 0) - (a[1].created_at || 0));

  const countEl = document.getElementById("adminListingsCount");
  if (countEl) countEl.textContent = entries.length;
  const statEl = document.getElementById("statListings");
  if (statEl) statEl.textContent = totalAll;

  const filterBarHtml = `
    <div class="admin-seg-bar">
      <button type="button" class="seg-btn ${adminVisFilter === "all" ? "active" : ""}" data-vis="all">✨ အားလုံး (${totalAll})</button>
      <button type="button" class="seg-btn ${adminVisFilter === "visible" ? "active" : ""}" data-vis="visible">👁️ ပြသထား (${totalVisible})</button>
      <button type="button" class="seg-btn ${adminVisFilter === "hidden" ? "active is-red" : ""}" data-vis="hidden">🙈 ဖျောက်ထား (${totalHidden})</button>
      <button type="button" class="seg-btn ${adminGroupByCat ? "active" : ""}" id="toggleGroupCatBtn">📂 ကဏ္ဍအလိုက်စုကြည့်</button>
    </div>
  `;

  let listBodyHtml = "";
  if (!entries.length) {
    listBodyHtml = `<p style="color:#64748B; font-size:0.86rem; text-align:center; padding:18px 0;">ကိုက်ညီသော စာရင်းမရှိသေးပါ။</p>`;
  } else if (adminGroupByCat) {
    const groups = {};
    entries.forEach(([id, item]) => {
      const cat = item.category || "other";
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push([id, item]);
    });
    listBodyHtml = Object.entries(groups)
      .map(
        ([catId, items]) => `
        <div class="cat-group-box">
          <div class="cat-group-header">
            <span>${esc(getCatLabel(catId))}</span>
            <span class="cat-group-cnt">${items.length} ခု</span>
          </div>
          ${items.map(([id, item]) => buildAdminListingCardHtml(id, item)).join("")}
        </div>
      `
      )
      .join("");
  } else {
    listBodyHtml = entries.map(([id, item]) => buildAdminListingCardHtml(id, item)).join("");
  }

  wrap.innerHTML = filterBarHtml + listBodyHtml;

  wrap.querySelectorAll("[data-vis]").forEach((btn) => {
    btn.onclick = () => {
      adminVisFilter = btn.dataset.vis;
      renderAdminListingsTable();
    };
  });
  document.getElementById("toggleGroupCatBtn")?.addEventListener("click", () => {
    adminGroupByCat = !adminGroupByCat;
    renderAdminListingsTable();
  });

  wrap.querySelectorAll("[data-toggle-hide]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.toggleHide;
      await update(ref(db, `listings/${id}`), { is_hidden: !listingsCache[id]?.is_hidden });
    };
  });
  wrap.querySelectorAll("[data-dup]").forEach((b) => {
    b.onclick = () => startEditListing(b.dataset.dup, true);
  });
  wrap.querySelectorAll("[data-edit]").forEach((b) => {
    b.onclick = () => startEditListing(b.dataset.edit, false);
  });
  wrap.querySelectorAll("[data-del]").forEach((b) => {
    b.onclick = () => {
      if (confirm("ဖျက်မှာသေချာပါသလား?")) remove(ref(db, `listings/${b.dataset.del}`));
    };
  });
}

onValue(ref(db, "listings"), (snap) => {
  listingsCache = snap.val() || {};
  renderAdminListingsTable();
});

document.getElementById("adminListingSearch")?.addEventListener("input", renderAdminListingsTable);
document.getElementById("adminListingCityFilter")?.addEventListener("change", renderAdminListingsTable);
document.getElementById("adminListingCatFilter")?.addEventListener("change", renderAdminListingsTable);

function startEditListing(id, asDuplicate = false) {
  const item = listingsCache[id];
  if (!item) return;
  document.getElementById("editListingId").value = asDuplicate ? "" : id;
  document.getElementById("listingFormTitle").textContent = asDuplicate ? "📋 အချက်အလက် ပွား၍ အသစ်ထည့်ရန်" : "✏️ လိပ်စာ ပြင်ဆင်ရန်";
  document.getElementById("lCity").value = item.city || "ဟင်္သာတ";
  document.getElementById("lModule").value = item.module || "directory";
  renderCategoryUI(item.category || "ambulance");
  renderDynamicCategoryForm(item.category || "ambulance", item.extra || {});
  document.getElementById("lNameMm").value = asDuplicate ? `${item.name_mm || ""} (Copy)` : item.name_mm || "";
  document.getElementById("lNameEn").value = item.name_en || "";
  document.getElementById("lKeywords").value = item.keywords || "";
  setPhoneRows(item.phone || "");
  document.getElementById("lMapUrl").value = item.map_url || "";
  document.getElementById("lAddress").value = item.address || "";
  document.getElementById("lMessenger").value = item.messenger || "";
  document.getElementById("lViber").value = item.viber || "";
  document.getElementById("lTelegram").value = item.telegram || "";
  document.getElementById("lImageUrl").value = item.image_url || "";
  document.getElementById("lDesc").value = item.description || "";
  document.getElementById("lFreeAlways").checked = !!item.is_free_always;
  document.getElementById("lHidden").checked = !!item.is_hidden;
  openListingDrawer(true);
}

function resetListingForm() {
  const prevCity = document.getElementById("lCity")?.value || "ဟင်္သာတ";
  const prevCat = document.getElementById("lCategory")?.value || "ambulance";
  document.getElementById("listingForm").reset();
  document.getElementById("editListingId").value = "";
  document.getElementById("lCity").value = prevCity;
  document.getElementById("lCategory").value = prevCat;
  document.getElementById("listingFormTitle").textContent = "လိပ်စာ / သတင်း / နေရာ အသစ်ထည့်ရန်";
  setPhoneRows("");
  const actualCat = document.getElementById("lCategory")?.value || prevCat;
  renderDynamicCategoryForm(actualCat, {});
}

document.getElementById("listingForm").onsubmit = async (e) => {
  e.preventDefault();
  const btn = document.getElementById("saveListingBtn");
  btn.disabled = true;
  btn.textContent = "သိမ်းနေပါသည်...";
  try {
    const file = document.getElementById("lImageFile").files[0];
    let imgUrl = document.getElementById("lImageUrl").value.trim();
    if (file) imgUrl = await uploadToImgBB(file);

    const catId = document.getElementById("lCategory").value;
    const phones = collectPhoneNumbers();
    const extra = await collectDynamicExtraData(catId);

    const payload = {
      city: document.getElementById("lCity").value || "ဟင်္သာတ",
      module: document.getElementById("lModule").value,
      category: catId,
      name_mm: document.getElementById("lNameMm").value.trim(),
      name_en: document.getElementById("lNameEn").value.trim(),
      keywords: document.getElementById("lKeywords").value.trim(),
      phone: phones,
      map_url: document.getElementById("lMapUrl").value.trim(),
      address: document.getElementById("lAddress").value.trim(),
      messenger: document.getElementById("lMessenger").value.trim(),
      viber: document.getElementById("lViber").value.trim(),
      telegram: document.getElementById("lTelegram").value.trim(),
      image_url: imgUrl,
      extra,
      description: document.getElementById("lDesc").value.trim(),
      is_free_always: document.getElementById("lFreeAlways").checked,
      is_hidden: document.getElementById("lHidden").checked,
      created_at: Date.now()
    };

    const editId = document.getElementById("editListingId").value;
    if (editId) {
      await update(ref(db, `listings/${editId}`), payload);
    } else {
      await push(ref(db, "listings"), payload);
    }
    resetListingForm();
    closeListingDrawer();
    alert("အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ!");
  } catch (err) {
    alert("အမှားဖြစ်ပွားပါသည်: " + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "သိမ်းဆည်းမည်";
  }
};

document.getElementById("importListingsCsvInput")?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  let count = 0;
  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.replace(/^"|"$/g, "").trim());
    if (i === 0 && /name/i.test(cols[0])) continue;
    const name = cols[0];
    if (!name) continue;
    await push(ref(db, "listings"), {
      name_mm: name,
      phone: cols[1] || "",
      category: cols[2] || "shop_dir",
      city: cols[3] || "ဟင်္သာတ",
      address: cols[4] || "",
      description: cols[5] || "",
      module: "directory",
      is_hidden: false,
      created_at: Date.now()
    });
    count++;
  }
  e.target.value = "";
  alert(`လိပ်စာ ${count} ခု တင်သွင်းပြီးပါပြီ။ ကော်လံ: name, phone, category, city, address, description`);
});

// ==========================================
// 2. TOLIMOLI-GRADE E-COMMERCE, VENDORS, APPROVALS & ANALYTICS
// ==========================================
let productsCache = {};
let vendorsCache = {};
let vendorOrdersCache = {};
let ecomCategoriesList = ["အစားအသောက်", "ဒေသထွက်ကုန်", "အဝတ်အထည်", "လျှပ်စစ်/ဖုန်းပစ္စည်း", "အထွေထွေပစ္စည်း"];
let productQuickFilter = "all";

document.querySelectorAll("[data-ecom-sub]").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll("[data-ecom-sub]").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".ecom-sub-panel").forEach((p) => {
      p.style.display = p.id === btn.dataset.ecomSub ? "block" : "none";
    });
  };
});

onValue(ref(db, "settings/ecom_categories"), (snap) => {
  const val = snap.val();
  if (Array.isArray(val) && val.length) ecomCategoriesList = val;
  renderAdminEcomCategoryChips();
});

function renderAdminEcomCategoryChips(selected = []) {
  const wrap = document.getElementById("adminEcomCatChips");
  if (!wrap) return;
  const currentChecked = selected.length
    ? selected
    : [...wrap.querySelectorAll(".p-cat-check:checked")].map((c) => c.value);

  wrap.innerHTML =
    ecomCategoriesList
      .map(
        (cat, idx) => `
      <span class="chk-pill" style="padding:4px 8px;">
        <label style="display:inline-flex; align-items:center; gap:5px; margin:0; cursor:pointer;">
          <input type="checkbox" class="p-cat-check" value="${esc(cat)}" ${currentChecked.includes(cat) ? "checked" : ""} />
          <span>${esc(cat)}</span>
        </label>
        <button type="button" data-move-ecat="${idx}" style="background:none; border:none; cursor:pointer; font-size:0.74rem; padding:0 2px;">◀</button>
        <button type="button" data-edit-ecat="${idx}" style="background:none; border:none; cursor:pointer; font-size:0.74rem; padding:0 2px;">✏️</button>
        <button type="button" data-del-ecat="${idx}" style="background:none; border:none; color:#DC2626; cursor:pointer; font-weight:700; font-size:0.74rem; padding:0 2px;">✕</button>
      </span>
    `
      )
      .join("") +
    `<button type="button" id="addEcomCatChipBtn" class="btn-mini">+ Category ထည့်မည်</button>`;

  wrap.querySelectorAll("[data-move-ecat]").forEach((btn) => {
    btn.onclick = async () => {
      const i = Number(btn.dataset.moveEcat);
      if (i <= 0) return;
      const copy = [...ecomCategoriesList];
      [copy[i - 1], copy[i]] = [copy[i], copy[i - 1]];
      await set(ref(db, "settings/ecom_categories"), copy);
    };
  });
  wrap.querySelectorAll("[data-edit-ecat]").forEach((btn) => {
    btn.onclick = async () => {
      const i = Number(btn.dataset.editEcat);
      const next = prompt("Category နာမည်ပြင်ရန်:", ecomCategoriesList[i]);
      if (!next || !next.trim()) return;
      const copy = [...ecomCategoriesList];
      copy[i] = next.trim();
      await set(ref(db, "settings/ecom_categories"), copy);
    };
  });
  wrap.querySelectorAll("[data-del-ecat]").forEach((btn) => {
    btn.onclick = async () => {
      const i = Number(btn.dataset.delEcat);
      if (!confirm(`"${ecomCategoriesList[i]}" ကို ဖျက်မှာသေချာပါသလား?`)) return;
      const copy = ecomCategoriesList.filter((_, idx) => idx !== i);
      await set(ref(db, "settings/ecom_categories"), copy);
    };
  });
  document.getElementById("addEcomCatChipBtn")?.addEventListener("click", async () => {
    const name = prompt("Category အသစ်နာမည် ရိုက်ထည့်ပါ:");
    if (!name || !name.trim()) return;
    if (ecomCategoriesList.includes(name.trim())) return alert("ရှိပြီးသား ဖြစ်ပါသည်။");
    await set(ref(db, "settings/ecom_categories"), [...ecomCategoriesList, name.trim()]);
  });
}

function updateProductMarginPreview() {
  const price = Number(document.getElementById("pPrice")?.value || 0);
  const cost = Number(document.getElementById("pCostPrice")?.value || 0);
  const comm = Number(document.getElementById("pCommissionPct")?.value || 0);
  const vendorVal = document.getElementById("pVendorSelect")?.value || "official";
  const box = document.getElementById("pMarginPreview");
  if (!box) return;

  if (vendorVal === "official") {
    const profit = price - cost;
    const pct = price > 0 ? ((profit / price) * 100).toFixed(1) : 0;
    box.innerHTML = `📈 ကိုယ်ပိုင်ဆိုင် အမြတ်ငွေ: <b>${profit.toLocaleString()} ကျပ်</b> (${pct}%)`;
  } else {
    const adminShare = Math.round((price * comm) / 100);
    const vendorNet = price - adminShare;
    box.innerHTML = `🤝 Admin ကော်မရှင် (${comm}%): <b>${adminShare.toLocaleString()} ကျပ်</b> • ဆိုင်ရှင်ရမည့်ငွေ: <b>${vendorNet.toLocaleString()} ကျပ်</b>`;
  }
}

["pPrice", "pCostPrice", "pCommissionPct", "pVendorSelect"].forEach((id) => {
  document.getElementById(id)?.addEventListener("input", updateProductMarginPreview);
  document.getElementById(id)?.addEventListener("change", () => {
    const vSel = document.getElementById("pVendorSelect");
    if (id === "pVendorSelect" && vSel && vSel.value !== "official") {
      const vObj = vendorsCache[vSel.value];
      if (vObj) {
        document.getElementById("pShopName").value = vObj.shop_name || "";
        document.getElementById("pPhone").value = vObj.phone || "";
        document.getElementById("pCommissionPct").value = vObj.default_commission ?? 10;
      }
    }
    updateProductMarginPreview();
  });
});

function isExpiringWithin6Months(expiryStr) {
  if (!expiryStr) return false;
  const exp = new Date(expiryStr).getTime();
  if (isNaN(exp)) return false;
  return exp - Date.now() <= 180 * 24 * 60 * 60 * 1000;
}

function renderAdminProductsTable() {
  const wrap = document.getElementById("productsTable");
  const pillsWrap = document.getElementById("productFilterPills");
  if (!wrap) return;

  const q = (document.getElementById("adminProductSearch")?.value || "").trim().toLowerCase();
  const shopFilter = document.getElementById("adminProductShopFilter")?.value || "all";

  const allArr = Object.entries(productsCache).filter(([_id, p]) => Boolean(p));
  const statEl = document.getElementById("statProducts");
  if (statEl) statEl.textContent = allArr.length;

  const pendingCnt = allArr.filter(([_id, p]) => (p.approval_status || "approved") === "pending").length;
  const inStockCnt = allArr.filter(([_id, p]) => !p.is_hidden && Number(p.stock_qty ?? (p.stock_status === "out_of_stock" ? 0 : 1)) > 0).length;
  const outHiddenCnt = allArr.filter(([_id, p]) => p.is_hidden || Number(p.stock_qty ?? (p.stock_status === "out_of_stock" ? 0 : 1)) <= 0).length;
  const promoCnt = allArr.filter(([_id, p]) => Number(p.original_price || 0) > Number(p.price || 0)).length;
  const expiringCnt = allArr.filter(([_id, p]) => isExpiringWithin6Months(p.expiry_date)).length;

  const expBanner = document.getElementById("expiryAlertBanner");
  if (expBanner) {
    expBanner.style.display = expiringCnt > 0 ? "block" : "none";
    const cEl = document.getElementById("expiryAlertCount");
    if (cEl) cEl.textContent = expiringCnt;
  }

  if (pillsWrap) {
    pillsWrap.innerHTML = `
      <button type="button" class="seg-btn ${productQuickFilter === "all" ? "active" : ""}" data-pfilter="all">📦 အားလုံး (${allArr.length})</button>
      <button type="button" class="seg-btn ${productQuickFilter === "pending" ? "active is-red" : ""}" data-pfilter="pending">⏳ Approve စောင့်ဆိုင်း (${pendingCnt})</button>
      <button type="button" class="seg-btn ${productQuickFilter === "in_stock" ? "active" : ""}" data-pfilter="in_stock">🟢 Stock ရှိ (${inStockCnt})</button>
      <button type="button" class="seg-btn ${productQuickFilter === "out_hidden" ? "active" : ""}" data-pfilter="out_hidden">🔴 Stock ကုန်/ဖျောက် (${outHiddenCnt})</button>
      <button type="button" class="seg-btn ${productQuickFilter === "promo" ? "active" : ""}" data-pfilter="promo">🔥 Promo (${promoCnt})</button>
    `;
    pillsWrap.querySelectorAll("[data-pfilter]").forEach((b) => {
      b.onclick = () => {
        productQuickFilter = b.dataset.pfilter;
        renderAdminProductsTable();
      };
    });
  }

  const entries = allArr
    .filter(([_id, p]) => {
      const qty = Number(p.stock_qty ?? (p.stock_status === "out_of_stock" ? 0 : 1));
      const st = p.approval_status || "approved";
      if (shopFilter === "official" && p.vendor_id && p.vendor_id !== "official") return false;
      if (shopFilter !== "all" && shopFilter !== "official" && p.vendor_id !== shopFilter) return false;

      if (productQuickFilter === "pending" && st !== "pending") return false;
      if (productQuickFilter === "in_stock" && (p.is_hidden || qty <= 0)) return false;
      if (productQuickFilter === "out_hidden" && !p.is_hidden && qty > 0) return false;
      if (productQuickFilter === "promo" && !(Number(p.original_price || 0) > Number(p.price || 0))) return false;
      if (productQuickFilter === "expiring" && !isExpiringWithin6Months(p.expiry_date)) return false;

      if (q) {
        const hay = `${p.name_mm || ""} ${p.sku || ""} ${p.shop_name || ""} ${p.city || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b[1].created_at || 0) - (a[1].created_at || 0));

  wrap.innerHTML =
    entries
      .map(([id, p]) => {
        const isHidden = !!p.is_hidden;
        const qty = Number(p.stock_qty ?? (p.stock_status === "out_of_stock" ? 0 : 1));
        const st = p.approval_status || "approved";
        const isVendor = p.vendor_id && p.vendor_id !== "official";
        const commPct = Number(p.commission_pct || 0);
        const expWarn = isExpiringWithin6Months(p.expiry_date) ? `<span style="background:#FEE2E2; color:#B91C1C; padding:1px 6px; border-radius:6px; font-size:0.7rem; font-weight:700;">⏰ Exp: ${esc(p.expiry_date)}</span>` : "";

        return `
          <div class="admin-clean-card ${isHidden ? "is-hidden-card" : ""}" style="${st === "pending" ? "border:1.5px solid #F59E0B; background:#FFFBEB;" : ""}">
            <div class="acc-top">
              <img src="${p.image_url || "/assets/logo.png"}" class="acc-thumb" />
              <div class="acc-info">
                <div class="acc-title-row">
                  <b class="acc-title">${esc(p.name_mm)}</b>
                  ${st === "pending" ? `<span class="acc-hidden-tag" style="background:#FEF3C7; color:#92400E;">⏳ Approve စောင့်ဆိုင်း</span>` : ""}
                  ${isHidden ? `<span class="acc-hidden-tag">🙈 ဖျောက်ထား</span>` : ""}
                </div>
                <div class="acc-badges">
                  <span class="acc-pill city">🏪 ${esc(p.shop_name || "Official Store")}</span>
                  ${isVendor ? `<span class="acc-pill cat">🤝 ကော်မရှင် ${commPct}%</span>` : `<span class="acc-pill cat">⭐ Official</span>`}
                  <span class="acc-pill" style="background:${qty > 0 ? "#DCFCE7" : "#FEE2E2"}; color:${qty > 0 ? "#166534" : "#991B1B"};">Stock: ${qty}</span>
                  ${expWarn}
                </div>
                <div class="acc-sub">
                  💰 <b>${Number(p.price).toLocaleString()} ကျပ်</b>
                  ${p.sku ? ` • SKU: ${esc(p.sku)}` : ""}
                  ${p.cod_allowed === false ? " • ❌ No COD" : " • ✅ COD"}
                </div>
              </div>
            </div>
            <div class="acc-actions">
              ${st === "pending" ? `<button type="button" class="acc-btn" style="background:#16A34A; color:#fff;" data-approvep="${id}">✅ Approve တင်မည်</button>` : ""}
              <button type="button" class="acc-btn ${isHidden ? "btn-unhide" : "btn-hide"}" data-toggle-phide="${id}">
                ${isHidden ? "👁️ ပြန်ပြ" : "🙈 ဖျောက်"}
              </button>
              <button type="button" class="acc-btn btn-edit" data-editp="${id}">✏️ ပြင် / %</button>
              <button type="button" class="acc-btn btn-del" data-delp="${id}">🗑️ ဖျက်</button>
            </div>
          </div>
        `;
      })
      .join("") || `<p style="color:#64748B; font-size:0.86rem; text-align:center; padding:14px 0;">ကိုက်ညီသော ပစ္စည်းမရှိသေးပါ။</p>`;

  wrap.querySelectorAll("[data-approvep]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.approvep;
      const curComm = productsCache[id]?.commission_pct ?? 10;
      const commInput = prompt("ဤပစ္စည်းအတွက် Admin ကော်မရှင် (%) အတည်ပြုပါ:", String(curComm));
      if (commInput === null) return;
      await update(ref(db, `products/${id}`), {
        approval_status: "approved",
        commission_pct: Number(commInput) || 0,
        is_hidden: false
      });
      alert("✅ Approve လုပ်ပြီး Website ပေါ် တင်ပေးလိုက်ပါပြီ!");
    };
  });

  wrap.querySelectorAll("[data-toggle-phide]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.togglePhide;
      await update(ref(db, `products/${id}`), { is_hidden: !productsCache[id]?.is_hidden });
    };
  });
  wrap.querySelectorAll("[data-editp]").forEach((b) => {
    b.onclick = () => startEditProduct(b.dataset.editp);
  });
  wrap.querySelectorAll("[data-delp]").forEach((b) => {
    b.onclick = () => {
      if (confirm("ဖျက်မှာသေချာပါသလား?")) remove(ref(db, `products/${b.dataset.delp}`));
    };
  });
}

document.getElementById("filterExpiryBtn")?.addEventListener("click", () => {
  productQuickFilter = "expiring";
  renderAdminProductsTable();
});

onValue(ref(db, "products"), (snap) => {
  productsCache = snap.val() || {};
  renderAdminProductsTable();
});
document.getElementById("adminProductSearch")?.addEventListener("input", renderAdminProductsTable);
document.getElementById("adminProductShopFilter")?.addEventListener("change", renderAdminProductsTable);

onValue(ref(db, "vendors"), (snap) => {
  vendorsCache = snap.val() || {};
  const vSel = document.getElementById("pVendorSelect");
  const filterSel = document.getElementById("adminProductShopFilter");
  const listWrap = document.getElementById("vendorsManageList");

  const entries = Object.entries(vendorsCache).filter(([_id, v]) => Boolean(v));
  if (vSel) {
    const prev = vSel.value;
    vSel.innerHTML =
      `<option value="official">⭐ ကိုယ်ပိုင် Official Store (Hinthada Mart)</option>` +
      entries.map(([vid, v]) => `<option value="${esc(vid)}">🏪 ${esc(v.shop_name)} (${v.default_commission ?? 10}%)</option>`).join("");
    if (prev) vSel.value = prev;
  }
  if (filterSel) {
    const prevF = filterSel.value;
    filterSel.innerHTML =
      `<option value="all">🏪 ဆိုင်အားလုံး (Official + Vendors)</option><option value="official">⭐ ကိုယ်ပိုင် Official Store</option>` +
      entries.map(([vid, v]) => `<option value="${esc(vid)}">🏪 ${esc(v.shop_name)}</option>`).join("");
    if (prevF) filterSel.value = prevF;
  }

  if (listWrap) {
    listWrap.innerHTML =
      entries
        .map(
          ([vid, v]) => `
        <div class="item-row">
          <div>
            <b>🏪 ${esc(v.shop_name)}</b> <small style="color:#0F3D6E; font-weight:700;">(ကော်မရှင် ${v.default_commission ?? 10}%)</small><br>
            <small style="color:#475569;">📧 ${esc(v.email)} | 📞 ${esc(v.phone || "-")} | TG: ${esc(v.telegram_chat_id || "မရှိသေး")}</small>
          </div>
          <div class="row-actions">
            <button type="button" class="btn btn-gold" style="padding:4px 8px; font-size:0.75rem;" data-editv="${vid}">ပြင်</button>
            <button type="button" class="btn btn-danger" style="padding:4px 8px; font-size:0.75rem;" data-delv-shop="${vid}">ဖျက်</button>
          </div>
        </div>
      `
        )
        .join("") || `<p style="color:#64748B; font-size:0.84rem;">ဆိုင်ခွဲ အကောင့် မရှိသေးပါ။</p>`;

    listWrap.querySelectorAll("[data-editv]").forEach((b) => {
      b.onclick = () => {
        const vid = b.dataset.editv;
        const v = vendorsCache[vid];
        if (!v) return;
        document.getElementById("editVendorId").value = vid;
        document.getElementById("vNewShopName").value = v.shop_name || "";
        document.getElementById("vNewEmail").value = v.email || "";
        document.getElementById("vNewUid").value = v.uid || "";
        document.getElementById("vNewComm").value = v.default_commission ?? 10;
        document.getElementById("vNewPhone").value = v.phone || "";
        document.getElementById("vNewTgId").value = v.telegram_chat_id || "";
      };
    });
    listWrap.querySelectorAll("[data-delv-shop]").forEach((b) => {
      b.onclick = () => {
        if (confirm("ဤဆိုင်ခွဲအကောင့်ကို ဖျက်မှာသေချာပါသလား?")) remove(ref(db, `vendors/${b.dataset.delvShop}`));
      };
    });
  }
});

document.getElementById("vendorCreateForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    shop_name: document.getElementById("vNewShopName").value.trim(),
    email: document.getElementById("vNewEmail").value.trim(),
    uid: document.getElementById("vNewUid").value.trim(),
    default_commission: Number(document.getElementById("vNewComm").value || 10),
    phone: document.getElementById("vNewPhone").value.trim(),
    telegram_chat_id: document.getElementById("vNewTgId").value.trim(),
    city: "ဟင်္သာတ",
    created_at: Date.now()
  };
  const editId = document.getElementById("editVendorId").value;
  if (editId) {
    await update(ref(db, `vendors/${editId}`), payload);
  } else {
    await push(ref(db, "vendors"), payload);
  }
  document.getElementById("vendorCreateForm").reset();
  document.getElementById("editVendorId").value = "";
  alert("ဆိုင်ရှင်အကောင့် ချိတ်ဆက်သိမ်းဆည်းပြီးပါပြီ!");
});

document.getElementById("exportProductsCsvBtn")?.addEventListener("click", () => {
  const rows = [["SKU", "Name", "Shop", "Price", "OriginalPrice", "CostPrice", "CommissionPct", "StockQty", "ExpiryDate", "Categories"]];
  Object.values(productsCache).forEach((p) => {
    if (!p) return;
    rows.push([
      p.sku || "",
      `"${String(p.name_mm || "").replace(/"/g, '""')}"`,
      `"${String(p.shop_name || "Official Store").replace(/"/g, '""')}"`,
      p.price || 0,
      p.original_price || 0,
      p.cost_price || 0,
      p.commission_pct || 0,
      p.stock_qty ?? 0,
      p.expiry_date || "",
      `"${(p.categories || []).join(", ")}"`
    ]);
  });
  const bom = String.fromCharCode(0xfeff);
  const csv = bom + rows.map((r) => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `hinthada-products-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
});

document.getElementById("importProductsCsvInput")?.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const text = await file.text();
  const lines = text.split(/\r?\n/).filter(Boolean);
  let count = 0;
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.replace(/^"|"$/g, "").trim());
    if (!cols[1]) continue;
    const qty = Number(cols[7] || 10);
    await push(ref(db, "products"), {
      sku: cols[0] || `IMP-${i}`,
      name_mm: cols[1],
      shop_name: cols[2] || "Hinthada Mart",
      vendor_id: "official",
      city: "ဟင်္သာတ",
      price: Number(cols[3] || 0),
      original_price: Number(cols[4] || 0),
      cost_price: Number(cols[5] || 0),
      commission_pct: Number(cols[6] || 0),
      stock_qty: qty,
      stock_status: qty > 0 ? "in_stock" : "out_of_stock",
      expiry_date: cols[8] || "",
      categories: cols[9] ? cols[9].split(",").map((x) => x.trim()) : ["general"],
      approval_status: "approved",
      cod_allowed: true,
      created_at: Date.now()
    });
    count++;
  }
  e.target.value = "";
  alert(`Excel/CSV မှ ပစ္စည်း (${count}) မျိုး တင်သွင်းပြီးပါပြီ!`);
});

function startEditProduct(id) {
  const p = productsCache[id];
  if (!p) return;
  document.getElementById("editProductId").value = id;
  fill14Fields_p(p);
  fillTwoTierCategory_p(p);
  document.getElementById("productFormTitle").textContent = "✏️ ကုန်ပစ္စည်း ပြင်ဆင်ရန် / Approve လုပ်ရန်";
  document.getElementById("pVendorSelect").value = p.vendor_id || "official";
  document.getElementById("pCity").value = p.city || "ဟင်္သာတ";
  document.getElementById("pNameMm").value = p.name_mm || "";
  document.getElementById("pSku").value = p.sku || "";
  document.getElementById("pPrice").value = p.price || "";
  document.getElementById("pOriginalPrice").value = p.original_price || "";
  document.getElementById("pCostPrice").value = p.cost_price || "";
  document.getElementById("pCommissionPct").value = p.commission_pct ?? 0;
  document.getElementById("pStockQty").value = p.stock_qty ?? (p.stock_status === "out_of_stock" ? 0 : 10);
  document.getElementById("pExpiryDate").value = p.expiry_date || "";
  document.getElementById("pVariants").value = Array.isArray(p.variants) ? p.variants.join(", ") : "";
  document.getElementById("pCodAllowed").value = p.cod_allowed === false ? "false" : "true";
  document.getElementById("pShopName").value = p.shop_name || "";
  document.getElementById("pPhone").value = p.phone || "";
  document.getElementById("pImageUrl").value = p.image_url || "";
  document.getElementById("pGalleryUrls").value = Array.isArray(p.gallery) ? p.gallery.join(", ") : "";
  document.getElementById("pDesc").value = p.description || "";
  document.getElementById("pApproved").checked = (p.approval_status || "approved") === "approved";
  document.getElementById("pHidden").checked = !!p.is_hidden;
  const cats = Array.isArray(p.categories) ? p.categories : [p.category];
  renderAdminEcomCategoryChips(cats);
  updateProductMarginPreview();
  openProductDrawer(true);
}

function resetProductForm() {
  document.getElementById("productForm").reset();
  document.getElementById("editProductId").value = "";
  fill14Fields_p({});
  fillTwoTierCategory_p({});
  document.getElementById("productFormTitle").textContent = "🛒 ကုန်ပစ္စည်း အသစ်ထည့်ရန်";
  document.getElementById("pApproved").checked = true;
  renderAdminEcomCategoryChips([]);
  updateProductMarginPreview();
}

document.getElementById("productForm").onsubmit = async (e) => {
  e.preventDefault();
  const btn = document.getElementById("saveProductBtn");
  btn.disabled = true;
  btn.textContent = "သိမ်းနေပါသည်...";
  try {
    const checkedCats = [...document.querySelectorAll(".p-cat-check:checked")].map((c) => c.value);
    const primaryCat = checkedCats[0] || "general";

    const file = document.getElementById("pImageFile").files[0];
    let imgUrl = document.getElementById("pImageUrl").value.trim();
    if (file) imgUrl = await uploadToImgBB(file);

    let gallery = (document.getElementById("pGalleryUrls")?.value || "")
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);

    const multiFiles = document.getElementById("pMultiImageFiles")?.files;
    if (multiFiles && multiFiles.length) {
      for (const mf of multiFiles) {
        const up = await uploadToImgBB(mf);
        if (up) gallery.push(up);
      }
    }

    const vendorId = document.getElementById("pVendorSelect")?.value || "official";
    const stockQty = Number(document.getElementById("pStockQty")?.value || 0);
    const variants = (document.getElementById("pVariants")?.value || "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);

    const payload = {
      ...collect14Fields_p(),
      ...readTwoTierCategory_p(),
      vendor_id: vendorId,
      city: document.getElementById("pCity")?.value || "ဟင်္သာတ",
      name_mm: document.getElementById("pNameMm").value.trim(),
      sku: document.getElementById("pSku")?.value.trim() || "",
      shop_name: document.getElementById("pShopName").value.trim() || (vendorId === "official" ? "Hinthada Mart" : vendorsCache[vendorId]?.shop_name || ""),
      price: Number(document.getElementById("pPrice").value),
      original_price: Number(document.getElementById("pOriginalPrice")?.value || 0),
      cost_price: Number(document.getElementById("pCostPrice")?.value || 0),
      commission_pct: Number(document.getElementById("pCommissionPct")?.value || 0),
      stock_qty: stockQty,
      stock_status: stockQty > 0 ? "in_stock" : "out_of_stock",
      expiry_date: document.getElementById("pExpiryDate")?.value || "",
      variants,
      cod_allowed: document.getElementById("pCodAllowed")?.value === "true",
      
      phone: document.getElementById("pPhone").value.trim(),
      image_url: imgUrl,
      gallery,
      description: document.getElementById("pDesc").value.trim(),
      approval_status: document.getElementById("pApproved")?.checked ? "approved" : "pending",
      is_hidden: document.getElementById("pHidden")?.checked || false,
      created_at: Date.now()
    };

    const editId = document.getElementById("editProductId")?.value;
    if (editId) {
      await update(ref(db, `products/${editId}`), payload);
    } else {
      await push(ref(db, "products"), payload);
    }
    resetProductForm();
    closeProductDrawer();
    alert("ပစ္စည်း သိမ်းဆည်းပြီးပါပြီ!");
  } catch (err) {
    alert("အမှားဖြစ်ပွားပါသည်: " + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "ပစ္စည်း သိမ်းဆည်းမည်";
  }
};

// ==========================================
// 3. E-COMMERCE ORDERS, COD, CUSTOMERS & COMMISSION ANALYTICS
// ==========================================
let ordersCache = {};

onValue(ref(db, "vendor_orders"), (snap) => {
  vendorOrdersCache = snap.val() || {};
  renderAnalyticsAndCustomers();
});

onValue(ref(db, "orders"), (snap) => {
  ordersCache = snap.val() || {};
  const wrap = document.getElementById("adminOrdersList");
  const entries = Object.entries(ordersCache).sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0));
  const pendingCount = entries.filter(([_id, o]) => o.status === "pending").length;

  const statEl = document.getElementById("statOrders");
  if (statEl) statEl.textContent = pendingCount;
  const badge = document.getElementById("badgeOrders");
  if (badge) {
    badge.textContent = pendingCount;
    badge.classList.toggle("show", pendingCount > 0);
  }

  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const today = entries.filter(([, o]) => Number(o.ts || 0) >= dayStart.getTime() && o.status !== "cancelled");
  const todaySales = today.reduce((sum, [, o]) => sum + Number(o.grandTotal || o.total || 0), 0);
  const delivered = entries.filter(([, o]) => o.status === "delivered").length;
  const statsBox = document.getElementById("orderDailyStats");
  if (statsBox) {
    statsBox.innerHTML = [
      ["ဒီနေ့ အော်ဒါ", today.length],
      ["ဒီနေ့ ရောင်းရငွေ", `${todaySales.toLocaleString()} ကျပ်`],
      ["ပို့ပြီးစုစုပေါင်း", delivered]
    ].map(([label, value]) => `<div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:8px 12px;"><div style="font-size:0.75rem; color:#64748B;">${label}</div><b>${value}</b></div>`).join("");
  }

  renderAnalyticsAndCustomers();
  if (!wrap) return;
  if (!entries.length) {
    wrap.innerHTML = "<p style='color:#64748B; font-size:0.86rem;'>မှာယူထားသော Order မရှိသေးပါ။</p>";
    return;
  }

  wrap.innerHTML = entries
    .map(([oid, o]) => {
      const itemsHtml = (o.items || [])
        .map(
          (it) =>
            `<li><b>[${esc(it.shopName || "Official")}]</b> ${esc(it.name)}${it.variant ? ` (${esc(it.variant)})` : ""} × ${it.qty} = ${Number(it.price * it.qty).toLocaleString()} ကျပ် <small style="color:#0F3D6E;">(Admin %: ${Number(it.adminEarn || 0).toLocaleString()} Ks)</small></li>`
        )
        .join("");
      return `
        <div class="item-row" style="flex-direction:column; align-items:flex-start; gap:6px;">
          <div style="width:100%; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
            <div>
              <b>🧾 #${esc(oid.slice(-6).toUpperCase())}</b> — <b style="color:#0F3D6E;">${Number(o.total || 0).toLocaleString()} ကျပ်</b>
              <small style="color:#16A34A; font-weight:700;"> (Admin အမြတ်: +${Number(o.totalAdminEarn || 0).toLocaleString()} ကျပ်)</small>
            </div>
            <div style="display:flex; gap:5px; align-items:center;">
              <select data-order-status="${oid}" style="margin:0; padding:4px 8px; font-size:0.78rem;">
                <option value="pending" ${o.status === "pending" ? "selected" : ""}>🟡 အသစ်</option>
                <option value="collecting" ${o.status === "collecting" ? "selected" : ""}>🛍️ ဆိုင်များမှ စုစည်းနေ</option>
                <option value="delivered" ${o.status === "delivered" ? "selected" : ""}>🟢 ပို့ပြီး / COD ရပြီး</option>
                <option value="cancelled" ${o.status === "cancelled" ? "selected" : ""}>🔴 ပယ်ဖျက်</option>
              </select>
              <button class="btn btn-danger" data-del-order="${oid}" style="padding:4px 8px; font-size:0.76rem;">ဖျက်</button>
            </div>
          </div>
          <div style="font-size:0.82rem; color:#334155;">
            👤 ${esc(o.customerName)} | 📞 <a href="tel:${esc(o.phone)}">${esc(o.phone)}</a> | 🏙️ ${esc(o.city || "-")} | 📍 ${esc(o.address)} (${esc(o.paymentMethod || "COD")} • Delivery: ${Number(o.deliveryFee || 0).toLocaleString()} Ks)
          </div>
          <ul style="margin:0; padding-left:16px; font-size:0.8rem;">${itemsHtml}</ul>
        </div>
      `;
    })
    .join("");

  wrap.querySelectorAll("[data-order-status]").forEach((sel) => {
    sel.onchange = async () => {
      await update(ref(db, `orders/${sel.dataset.orderStatus}`), { status: sel.value });
    };
  });
  wrap.querySelectorAll("[data-del-order]").forEach((btn) => {
    btn.onclick = () => {
      if (confirm("Order ကို ဖျက်ပစ်မှာ သေချာပါသလား?")) remove(ref(db, `orders/${btn.dataset.delOrder}`));
    };
  });
});

function renderAnalyticsAndCustomers() {
  const custWrap = document.getElementById("adminCustomersList");
  const anaWrap = document.getElementById("adminAnalyticsSummary");

  const validOrders = Object.values(ordersCache).filter((o) => o && o.status !== "cancelled");
  let totalGross = 0;
  let totalAdminProfit = 0;
  let totalDelivery = 0;
  const customerMap = {};
  const shopSettlementMap = {};

  validOrders.forEach((o) => {
    totalGross += Number(o.total || 0);
    totalAdminProfit += Number(o.totalAdminEarn || 0);
    totalDelivery += Number(o.deliveryFee || 0);

    const key = (o.phone || o.customerName || "Unknown").trim();
    if (!customerMap[key]) {
      customerMap[key] = { name: o.customerName || "-", phone: o.phone || "-", address: o.address || "-", count: 0, spent: 0 };
    }
    customerMap[key].count += 1;
    customerMap[key].spent += Number(o.total || 0);

    (o.items || []).forEach((it) => {
      const sName = it.shopName || "Hinthada Mart";
      if (!shopSettlementMap[sName]) {
        shopSettlementMap[sName] = { gross: 0, adminComm: 0, vendorNet: 0 };
      }
      const lineTotal = Number(it.price || 0) * Number(it.qty || 1);
      const earn = Number(it.adminEarn || 0);
      shopSettlementMap[sName].gross += lineTotal;
      shopSettlementMap[sName].adminComm += earn;
      shopSettlementMap[sName].vendorNet += lineTotal - earn;
    });
  });

  if (custWrap) {
    const custArr = Object.values(customerMap).sort((a, b) => b.spent - a.spent);
    custWrap.innerHTML =
      custArr
        .map(
          (c) => `
        <div class="item-row">
          <div>
            <b>👤 ${esc(c.name)}</b> (<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>)<br>
            <small style="color:#475569;">📍 ${esc(c.address)}</small>
          </div>
          <div style="text-align:right;">
            <b style="color:#0F3D6E;">${c.spent.toLocaleString()} ကျပ်</b><br>
            <small style="color:#16A34A;">အော်ဒါ ${c.count} ကြိမ်</small>
          </div>
        </div>
      `
        )
        .join("") || `<p style="color:#64748B; font-size:0.84rem;">ဖောက်သည်မှတ်တမ်း မရှိသေးပါ။</p>`;
  }

  if (anaWrap) {
    const shopRows = Object.entries(shopSettlementMap)
      .map(
        ([sName, st]) => `
        <div class="item-row" style="flex-direction:column; align-items:stretch; gap:4px;">
          <b>🏪 ${esc(sName)}</b>
          <div style="font-size:0.82rem; display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px;">
            <span>ရောင်းရငွေ: <b>${st.gross.toLocaleString()} Ks</b></span>
            <span style="color:#0F3D6E;">Admin %: <b>${st.adminComm.toLocaleString()} Ks</b></span>
            <span style="color:#16A34A;">ဆိုင်သို့ ရှင်းပေးရန်: <b>${st.vendorNet.toLocaleString()} Ks</b></span>
          </div>
        </div>
      `
      )
      .join("");

    anaWrap.innerHTML = `
      <div class="stats-grid" style="margin-bottom:12px;">
        <div class="stat-card"><b>${totalGross.toLocaleString()} ကျပ်</b><span>💰 စုစုပေါင်း ရောင်းရငွေ</span></div>
        <div class="stat-card"><b style="color:#16A34A;">${totalAdminProfit.toLocaleString()} ကျပ်</b><span>📈 Admin အမြတ် + ကော်မရှင်</span></div>
        <div class="stat-card"><b>${totalDelivery.toLocaleString()} ကျပ်</b><span>🚚 Delivery ခ စုစုပေါင်း</span></div>
      </div>
      <h4 style="margin:8px 0;">🏪 ဆိုင်အလိုက် ငွေရှင်းစာရင်း (Vendor Settlement)</h4>
      ${shopRows || `<p style="color:#64748B; font-size:0.84rem;">စာရင်း မရှိသေးပါ။</p>`}
    `;
  }
}

document.getElementById("saveDeliveryFeeBtn")?.addEventListener("click", async () => {
  const fee = Number(document.getElementById("flatDeliveryFeeInput")?.value || 0);
  await set(ref(db, "settings/flat_delivery_fee"), fee);
  alert(`🚚 ပုံသေ Delivery ခ (${fee.toLocaleString()} ကျပ်) သိမ်းဆည်းပြီးပါပြီ!`);
});

// ==========================================
// 4. BANNER, PAYWALL & VOUCHERS
// ==========================================
let currentSettings = { banner: {}, paywall: {} };
onValue(ref(db, "settings"), (snap) => {
  currentSettings = snap.val() || { banner: {}, paywall: {} };
  const feeInp = document.getElementById("flatDeliveryFeeInput");
  if (feeInp && currentSettings.flat_delivery_fee !== undefined) feeInp.value = currentSettings.flat_delivery_fee;
  const b = currentSettings.banner || {};
  document.getElementById("bannerActive").checked = !!b.active;
  document.getElementById("bannerType").value = b.type || "emergency";
  document.getElementById("bannerText").value = b.text || "";
  document.getElementById("bannerLink").value = b.link || "";

  const pwOn = !!currentSettings.paywall?.enabled;
  const pwEl = document.getElementById("paywallStatus");
  pwEl.textContent = pwOn ? "ON" : "OFF";
  pwEl.className = `status-pill ${pwOn ? "status-on" : "status-off"}`;

  const until = currentSettings.paywall?.emergencyFreeAmbulanceUntil || 0;
  const ambEl = document.getElementById("ambulanceFreeStatus");
  if (Date.now() < until) {
    ambEl.textContent = `${new Date(until).toLocaleDateString()} အထိ`;
    ambEl.className = "status-pill status-on";
  } else {
    ambEl.textContent = "ပိတ်ထားသည်";
    ambEl.className = "status-pill status-off";
  }

  const payment = currentSettings.payment || {};
  const kpayInp = document.getElementById("paymentKpayInput");
  const waveInp = document.getElementById("paymentWaveInput");
  const adminPhoneInp = document.getElementById("paymentAdminPhoneInput");
  const priceTextInp = document.getElementById("paymentPriceTextInput");
  if (kpayInp && document.activeElement !== kpayInp) kpayInp.value = payment.kpay || "";
  if (waveInp && document.activeElement !== waveInp) waveInp.value = payment.wave || "";
  if (adminPhoneInp && document.activeElement !== adminPhoneInp) adminPhoneInp.value = payment.adminPhone || "";
  if (priceTextInp && document.activeElement !== priceTextInp) priceTextInp.value = payment.priceText || "";
});

document.getElementById("paymentSettingsForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  await set(ref(db, "settings/payment"), {
    kpay: (document.getElementById("paymentKpayInput")?.value || "").trim(),
    wave: (document.getElementById("paymentWaveInput")?.value || "").trim(),
    adminPhone: (document.getElementById("paymentAdminPhoneInput")?.value || "").trim(),
    priceText: (document.getElementById("paymentPriceTextInput")?.value || "").trim()
  });
  alert("ငွေလွှဲအချက်အလက် သိမ်းပြီးပါပြီ!");
});

document.getElementById("bannerForm").onsubmit = async (e) => {
  e.preventDefault();
  await set(ref(db, "settings/banner"), {
    active: document.getElementById("bannerActive").checked,
    type: document.getElementById("bannerType").value,
    text: document.getElementById("bannerText").value.trim(),
    link: document.getElementById("bannerLink").value.trim()
  });
  alert("Banner သိမ်းပြီးပါပြီ!");
};

document.getElementById("togglePaywallBtn").onclick = async () => {
  await update(ref(db, "settings/paywall"), { enabled: !currentSettings.paywall?.enabled });
};
document.getElementById("enableAmb7DaysBtn").onclick = async () => {
  await update(ref(db, "settings/paywall"), { emergencyFreeAmbulanceUntil: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  alert("🚑 Ambulance ၇ ရက်စာ အခမဲ့ဖွင့်ပြီးပါပြီ!");
};
document.getElementById("disableAmbFreeBtn").onclick = async () => {
  await update(ref(db, "settings/paywall"), { emergencyFreeAmbulanceUntil: 0 });
};

onValue(ref(db, "vouchers"), (snap) => {
  const data = snap.val() || {};
  const wrap = document.getElementById("vouchersTable");
  wrap.innerHTML =
    Object.entries(data)
      .map(
        ([code, v]) => `
    <div class="item-row" style="padding:8px 10px;">
      <div style="font-size:0.84rem;">
        <b style="color:var(--primary);">${code}</b> (${v.used_views || 0}/${v.max_views === 0 ? "∞" : v.max_views} • ${v.duration_hours}h)
      </div>
      <div class="row-actions">
        <button class="btn btn-primary" style="padding:4px 8px; font-size:0.76rem;" onclick="navigator.clipboard.writeText('${code}'); alert('Copy: ${code}')">Copy</button>
        <button class="btn btn-danger" style="padding:4px 8px; font-size:0.76rem;" data-delv="${code}">ဖျက်</button>
      </div>
    </div>
  `
      )
      .join("") || "<p style='font-size:0.82rem; color:#64748B;'>Code မရှိသေးပါ။</p>";
  wrap.querySelectorAll("[data-delv]").forEach((b) => {
    b.onclick = () => remove(ref(db, `vouchers/${b.dataset.delv}`));
  });
});

document.getElementById("voucherForm").onsubmit = async (e) => {
  e.preventDefault();
  const code = "HTD-" + Math.floor(1000 + Math.random() * 9000);
  await set(ref(db, `vouchers/${code}`), {
    max_views: Number(document.getElementById("vMaxViews").value),
    duration_hours: Number(document.getElementById("vHours").value),
    used_views: 0,
    activated_at: 0,
    created_at: Date.now()
  });
  alert("Access Code အသစ်: " + code);
};

// ==========================================
// 5. RATINGS VERIFICATION
// ==========================================
let ratingsCache = {};
onValue(ref(db, "ratings"), (snap) => {
  ratingsCache = snap.val() || {};
  const wrap = document.getElementById("adminRatingsList");
  const rows = [];
  Object.entries(ratingsCache).forEach(([placeId, reviews]) => {
    if (!reviews || typeof reviews !== "object") return;
    Object.entries(reviews).forEach(([reviewId, r]) => {
      rows.push({ placeId, reviewId, ...r });
    });
  });

  const statEl = document.getElementById("statRatings");
  if (statEl) statEl.textContent = rows.length;
  if (!wrap) return;

  rows.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  wrap.innerHTML =
    rows
      .map(
        (r) => `
      <div class="item-row" style="flex-direction:column; align-items:flex-start; gap:6px;">
        <div style="width:100%; display:flex; justify-content:space-between; align-items:center;">
          <b style="font-size:0.86rem;">${esc(r.placeName || r.placeId)} (${"⭐".repeat(Number(r.stars) || 0)})</b>
          <button class="btn btn-danger" style="padding:4px 8px; font-size:0.75rem;" data-delr-place="${r.placeId}" data-delr-id="${r.reviewId}">ဖျက်</button>
        </div>
        <div style="font-size:0.84rem;">💬 ${esc(r.comment || "")}</div>
        <div style="font-size:0.78rem; color:#475569;">👤 ${esc(r.name)} | 📞 ${esc(r.phone)} | 📍 ${esc(r.address)}</div>
        ${r.proofUrl ? `<a href="${r.proofUrl}" target="_blank" style="color:var(--primary); font-size:0.8rem; font-weight:600;">📎 သက်သေပုံ ကြည့်ရန်</a>` : ""}
      </div>
    `
      )
      .join("") || "<p style='font-size:0.82rem; color:#64748B;'>Rating မရှိသေးပါ။</p>";

  wrap.querySelectorAll("[data-delr-place]").forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm("Rating ကို ဖျက်ပစ်မှာ သေချာပါသလား?")) return;
      await remove(ref(db, `ratings/${btn.dataset.delrPlace}/${btn.dataset.delrId}`));
    };
  });
});

// ==========================================
// 6. LIVE CHAT INBOX & BACKUP DOWNLOAD
// ==========================================
let selectedGuest = null;
let chatsCache = {};
onValue(ref(db, "chats"), (snap) => {
  chatsCache = snap.val() || {};
  const list = document.getElementById("chatUsersList");
  const ids = Object.keys(chatsCache)
    .filter((k) => k !== "_topics")
    .sort((a, b) => (chatsCache[b].lastUpdated || 0) - (chatsCache[a].lastUpdated || 0));

  const badge = document.getElementById("badgeChats");
  if (badge) {
    badge.textContent = ids.length;
    badge.classList.toggle("show", ids.length > 0);
  }

  list.innerHTML =
    ids
      .map((gid) => `<button class="chat-user-btn ${selectedGuest === gid ? "active" : ""}" data-gid="${gid}">👤 ${gid}</button>`)
      .join("") || "<p style='font-size:0.82rem; color:#64748B;'>Chat မရှိသေးပါ။</p>";

  list.querySelectorAll("[data-gid]").forEach((b) => {
    b.onclick = () => {
      selectedGuest = b.dataset.gid;
      renderAdminChatLog();
    };
  });
  if (selectedGuest) renderAdminChatLog();
});

function renderAdminChatLog() {
  const log = document.getElementById("adminChatLog");
  const msgs = chatsCache[selectedGuest]?.messages || {};
  log.innerHTML = Object.values(msgs)
    .map(
      (m) => `
    <div style="margin-bottom:6px; text-align:${m.sender === "admin" ? "right" : "left"};">
      <span style="display:inline-block; padding:6px 10px; border-radius:10px; background:${m.sender === "admin" ? "#0F3D6E" : "#E2E8F0"}; color:${m.sender === "admin" ? "#fff" : "#000"};">
        ${esc(m.text)}
      </span>
    </div>
  `
    )
    .join("");
  log.scrollTop = log.scrollHeight;
}

document.getElementById("adminReplyForm").onsubmit = async (e) => {
  e.preventDefault();
  if (!selectedGuest) return alert("User တစ်ဦးကို အရင်ရွေးပါ။");
  const input = document.getElementById("adminReplyInput");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  await push(ref(db, `chats/${selectedGuest}/messages`), { sender: "admin", text, ts: Date.now() });
};

document.getElementById("downloadBackupBtn")?.addEventListener("click", () => {
  const backupData = {
    exportedAt: new Date().toISOString(),
    listings: listingsCache,
    products: productsCache,
    orders: ordersCache,
    ratings: ratingsCache,
    settings: currentSettings
  };
  const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `portal-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});


// Guaranteed Vendor Create/Edit Form Handler
(function bindVendorFormSafely() {
  const form = document.getElementById("vendorCreateForm");
  if (!form) return;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const submitBtn = form.querySelector('button[type="submit"]');
    const origText = submitBtn ? submitBtn.textContent : "ဆိုင်အကောင့် သိမ်းဆည်းမည်";
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "သိမ်းနေပါသည်...";
    }
    try {
      const payload = {
        shop_name: document.getElementById("vNewShopName").value.trim(),
        email: document.getElementById("vNewEmail").value.trim(),
        uid: document.getElementById("vNewUid").value.trim(),
        default_commission: Number(document.getElementById("vNewComm").value || 10),
        phone: document.getElementById("vNewPhone").value.trim(),
        telegram_chat_id: document.getElementById("vNewTgId").value.trim(),
        city: "ဟင်္သာတ",
        created_at: Date.now()
      };
      const editId = document.getElementById("editVendorId").value;
      if (editId) {
        await update(ref(db, `vendors/${editId}`), payload);
      } else {
        await push(ref(db, "vendors"), payload);
      }
      form.reset();
      document.getElementById("editVendorId").value = "";
      alert("✅ ဆိုင်ရှင်အကောင့် ချိတ်ဆက်သိမ်းဆည်းပြီးပါပြီ!");
    } catch (err) {
      console.error("Vendor Save Error:", err);
      alert("❌ သိမ်းမရပါ: " + (err.message || err.code || "Firebase Rules စစ်ဆေးပါ"));
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = origText;
      }
    }
  };
})();


// ==========================================
// DYNAMIC IMGBB API KEY + AUTO IMAGE COMPRESSION
// ==========================================
let dynamicImgbbApiKey = (typeof IMGBB_API_KEY !== "undefined" && IMGBB_API_KEY && !IMGBB_API_KEY.includes("YOUR_")) ? IMGBB_API_KEY : "";

onValue(ref(db, "settings/imgbb_api_key"), (snap) => {
  const k = (snap.val() || "").trim();
  if (k) dynamicImgbbApiKey = k;
  const inp = document.getElementById("imgbbApiKeyInput");
  if (inp && k) inp.value = k;
});

document.getElementById("saveImgbbKeyBtn")?.addEventListener("click", async () => {
  const keyVal = (document.getElementById("imgbbApiKeyInput")?.value || "").trim();
  if (!keyVal) return alert("ImgBB API Key ကို အရင်ရိုက်ထည့်ပါခင်ဗျာ။");
  await set(ref(db, "settings/imgbb_api_key"), keyVal);
  dynamicImgbbApiKey = keyVal;
  alert("✅ ImgBB API Key သိမ်းဆည်းပြီးပါပြီ! ယခုမှစ၍ ပုံများ တိုက်ရိုက် Upload တင်နိုင်ပါပြီ။");
});

async function compressImageForUpload(file, maxDim = 1280, quality = 0.82) {
  if (!file || !file.type.startsWith("image/") || file.type === "image/gif") return file;
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => resolve(blob || file), "image/jpeg", quality);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

uploadToImgBB = async function(file) {
  if (!file) return null;
  const activeKey = dynamicImgbbApiKey || (typeof IMGBB_API_KEY !== "undefined" ? IMGBB_API_KEY : "");
  if (!activeKey || activeKey.includes("YOUR_")) {
    throw new Error("ImgBB API Key မထည့်ရသေးပါ။ Admin > စီမံရန် (Settings) ထဲတွင် ImgBB API Key အရင်ထည့်ပေးပါ။");
  }
  const optimized = await compressImageForUpload(file);
  const fd = new FormData();
  fd.append("image", optimized, file.name || "upload.jpg");
  const res = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(activeKey)}`, { method: "POST", body: fd });
  const data = await res.json();
  if (data.success) return data.data.url;
  throw new Error(data.error?.message || "ImgBB Upload Failed");
};


// ==========================================
// 14 EXTENDED PRODUCT ATTRIBUTES (P)
// ==========================================
function collect14Fields_p() {
  const g = (id) => (document.getElementById("p" + id)?.value || "").trim();
  const addonsRaw = g("Addons");
  const addons = addonsRaw
    ? addonsRaw.split(",").map((item) => {
        const parts = item.split(":");
        return { name: (parts[0] || "").trim(), price: Math.max(0, Number((parts[1] || "0").replace(/[^0-9]/g, ""))) };
      }).filter((a) => a.name)
    : [];
  const handling_tags = [...document.querySelectorAll(".p-htag:checked")].map((c) => c.value);
  const highlights = g("Highlights") ? g("Highlights").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 3) : [];
  return {
    brand: g("Brand"),
    origin: g("Origin"),
    unit: g("Unit"),
    stock_type: g("StockType") || "ready",
    lead_time: g("LeadTime"),
    warranty: g("Warranty"),
    storage_info: g("StorageInfo"),
    wholesale_min_qty: Math.max(0, Number(g("WholesaleMinQty") || 0)),
    wholesale_price: Math.max(0, Number(g("WholesalePrice") || 0)),
    video_url: g("VideoUrl"),
    addons,
    min_qty: Math.max(1, Number(g("MinQty") || 1)),
    max_qty: Math.max(0, Number(g("MaxQty") || 0)),
    promo_end: g("PromoEnd"),
    delivery_scope: g("DeliveryScope") || "local",
    handling_tags,
    highlights,
    keywords: g("Keywords")
  };
}

function fill14Fields_p(p = {}) {
  const s = (id, val) => { const el = document.getElementById("p" + id); if (el) el.value = val ?? ""; };
  s("Brand", p.brand || "");
  s("Origin", p.origin || "");
  s("Unit", p.unit || "");
  s("StockType", p.stock_type || "ready");
  s("LeadTime", p.lead_time || "");
  s("Warranty", p.warranty || "");
  s("StorageInfo", p.storage_info || "");
  s("WholesaleMinQty", p.wholesale_min_qty || "");
  s("WholesalePrice", p.wholesale_price || "");
  s("VideoUrl", p.video_url || "");
  s("Addons", Array.isArray(p.addons) ? p.addons.map((a) => `${a.name}:${a.price}`).join(", ") : "");
  s("MinQty", p.min_qty || 1);
  s("MaxQty", p.max_qty || "");
  s("PromoEnd", p.promo_end || "");
  s("DeliveryScope", p.delivery_scope || "local");
  const tags = Array.isArray(p.handling_tags) ? p.handling_tags : [];
  document.querySelectorAll(".p-htag").forEach((c) => { c.checked = tags.includes(c.value); });
  s("Highlights", Array.isArray(p.highlights) ? p.highlights.join(", ") : "");
  s("Keywords", p.keywords || "");
}

// AUTO_NORMALIZE_CLOTHING_CAT
onValue(ref(db, "settings/ecom_categories"), (snap) => {
  const arr = snap.val();
  if (Array.isArray(arr) && arr.includes("အဝတ်အထည်/အလှအပ")) {
    const fixed = [...new Set(arr.map((c) => (c === "အဝတ်အထည်/အလှအပ" ? "အဝတ်အထည်" : c)))];
    update(ref(db, "settings"), { ecom_categories: fixed }).catch(() => {});
  }
});

// =========================================================
// UNIVERSAL TWO-TIER MAIN + SUB-CATEGORY ENGINE (ALL CATEGORIES)
// =========================================================
window.__DEFAULT_CATEGORY_TREE = {
  "အစားအသောက်": ["ကိတ်မုန့်", "အအေး/ကော်ဖီ", "ထမင်း/ဟင်း", "အကြော်/အကင်", "မုန့်မျိုးစုံ"],
  "ဒေသထွက်ကုန်": ["ငါးပိ/ငါးခြောက်", "ဆန်/ဆီ/ပဲ", "ဟင်္သာတဒေသထွက်မုန့်"],
  "အဝတ်အထည်": ["အမျိုးသမီးဝတ်", "အမျိုးသားဝတ်", "ကလေးဝတ်", "ဖိနပ်/အိတ်"],
  "လျှပ်စစ်/ဖုန်း": ["ဖုန်းနှင့်ဆက်စပ်ပစ္စည်း", "အိမ်သုံးလျှပ်စစ်ပစ္စည်း", "နာရီ/Gadget"],
  "အထွေထွေပစ္စည်း": ["အလှကုန်/တစ်ကိုယ်ရည်သုံး", "အိမ်သုံးပစ္စည်း", "လက်ဆောင်ပစ္စည်း"],
  "Delivery": ["မြို့တွင်းအမြန်ပို့", "အဝေးပြေးကားဂိတ်ပို့"]
};
window.__ecomCategoryTree = JSON.parse(JSON.stringify(window.__DEFAULT_CATEGORY_TREE));

window.__DEFAULT_DIR_TREES = {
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
    "🍛 မြန်မာထမင်းဟင်း": ["ထမင်းဆိုင်", "ဟင်းမျိုးစုံ"],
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
    "💼 အရောင်းနှင့်ဝန်ဆောင်မှု": ["အရောင်းဝန်ထမ်း", "စားပွဲထိုး / မီးဖိုချောင်"],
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
window.__dirTrees = JSON.parse(JSON.stringify(window.__DEFAULT_DIR_TREES));
window.__activeDirScope = "shop_dir";

function getDirTreeFirebasePath(scopeKey) {
  const norm = normalizeCategoryKey(scopeKey) || String(scopeKey || "general").trim();
  if (norm === "shop_dir") return "settings/dir_shop_category_tree";
  if (norm === "cafe_drink") return "settings/dir_cafe_category_tree";
  if (norm === "hospital") return "settings/dir_hospital_category_tree";
  return `settings/dir_category_trees/${norm}`;
}

function getDefaultTreeForScope(scopeKey) {
  const norm = normalizeCategoryKey(scopeKey) || String(scopeKey || "general").trim();
  return window.__DEFAULT_DIR_TREES[norm] || { "📌 အထွေထွေ": ["အခြား"] };
}

function normalizeTreeObject(rawObj, fallbackObj) {
  if (!rawObj || typeof rawObj !== "object") return JSON.parse(JSON.stringify(fallbackObj));
  const out = {};
  for (const [k, v] of Object.entries(rawObj)) {
    const cleanKey = String(k || "").trim();
    if (!cleanKey) continue;
    if (Array.isArray(v)) out[cleanKey] = v.map((x) => String(x || "").trim()).filter(Boolean);
    else if (v && typeof v === "object") out[cleanKey] = Object.values(v).map((x) => String(x || "").trim()).filter(Boolean);
    else out[cleanKey] = [];
  }
  return Object.keys(out).length ? out : JSON.parse(JSON.stringify(fallbackObj));
}

function syncEcomMainAndSubDropdowns(selectedMain = "", selectedSub = "") {
  const tree = window.__ecomCategoryTree || window.__DEFAULT_CATEGORY_TREE;
  const mainKeys = Object.keys(tree);
  const mainSel = document.getElementById("pMainCatSelect");
  const subSel = document.getElementById("pSubCatSelect");
  if (!mainSel || !subSel) return;

  const targetMain = selectedMain && Object.prototype.hasOwnProperty.call(tree, selectedMain)
    ? selectedMain
    : (Object.prototype.hasOwnProperty.call(tree, mainSel.value) ? mainSel.value : (mainKeys[0] || "အစားအသောက်"));

  mainSel.innerHTML = mainKeys.map((k) => `<option value="${esc(k)}">${esc(k)}</option>`).join("");
  mainSel.value = targetMain;

  const subs = (Array.isArray(tree[targetMain]) ? tree[targetMain] : []).filter((s) => s !== "_empty");
  subSel.innerHTML = `<option value="">-- ကဏ္ဍခွဲ မရွေးပါ (ပင်မကဏ္ဍအားလုံး) --</option>` +
    subs.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("");
  if (selectedSub && subs.includes(selectedSub)) subSel.value = selectedSub;
}

function readTwoTierCategory_p() {
  const main = (document.getElementById("pMainCatSelect")?.value || "အစားအသောက်").trim();
  const sub = (document.getElementById("pSubCatSelect")?.value || "").trim();
  const categories = sub ? [main, sub] : [main];
  return { main_category: main, sub_category: sub, category: main, categories };
}

function fillTwoTierCategory_p(p = {}) {
  const tree = window.__ecomCategoryTree || window.__DEFAULT_CATEGORY_TREE;
  const rawCats = Array.isArray(p.categories) ? p.categories : p.category ? [p.category] : [];
  let main = p.main_category || "";
  let sub = p.sub_category || "";
  if (!main) {
    for (const c of rawCats) {
      if (Object.prototype.hasOwnProperty.call(tree, c)) { main = c; break; }
    }
    for (const c of rawCats) {
      if (!Object.prototype.hasOwnProperty.call(tree, c)) {
        for (const [mKey, subArr] of Object.entries(tree)) {
          if (Array.isArray(subArr) && subArr.includes(c)) {
            if (!main) main = mKey;
            sub = c;
            break;
          }
        }
      }
    }
  }
  syncEcomMainAndSubDropdowns(main, sub);
}

function syncDirDropdownsForScope(scopeKey, selectedMain = "", selectedSub = "") {
  const norm = normalizeCategoryKey(scopeKey) || String(scopeKey || "shop_dir").trim();
  if (!window.__dirTrees[norm]) {
    window.__dirTrees[norm] = JSON.parse(JSON.stringify(getDefaultTreeForScope(norm)));
  }
  const tree = window.__dirTrees[norm];
  const mainKeys = Object.keys(tree);
  const mainSel = document.getElementById("dirShopMainSelect");
  const subSel = document.getElementById("dirShopSubSelect");
  if (!mainSel || !subSel) return;

  const targetMain = selectedMain && Object.prototype.hasOwnProperty.call(tree, selectedMain)
    ? selectedMain
    : (Object.prototype.hasOwnProperty.call(tree, mainSel.value) ? mainSel.value : (mainKeys[0] || ""));

  mainSel.innerHTML = mainKeys.map((k) => `<option value="${esc(k)}">${esc(k)}</option>`).join("");
  if (targetMain) mainSel.value = targetMain;

  const subs = (Array.isArray(tree[targetMain]) ? tree[targetMain] : []).filter((s) => s !== "_empty");
  subSel.innerHTML = `<option value="">-- ကဏ္ဍခွဲ မရွေးပါ (ပင်မကဏ္ဍအားလုံး) --</option>` +
    subs.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("");
  if (selectedSub && subs.includes(selectedSub)) subSel.value = selectedSub;
}

const subscribedDirScopes = new Set();
function ensureScopeSubscribed(scopeKey) {
  const norm = normalizeCategoryKey(scopeKey) || String(scopeKey || "shop_dir").trim();
  if (subscribedDirScopes.has(norm)) return;
  subscribedDirScopes.add(norm);
  const fbPath = getDirTreeFirebasePath(norm);
  onValue(ref(db, fbPath), (snap) => {
    const val = snap.val();
    if (val && typeof val === "object") {
      window.__dirTrees[norm] = normalizeTreeObject(val, getDefaultTreeForScope(norm));
    } else if (!window.__dirTrees[norm]) {
      window.__dirTrees[norm] = JSON.parse(JSON.stringify(getDefaultTreeForScope(norm)));
    }
    if ((window.__activeDirScope || "shop_dir") === norm) {
      const curM = document.getElementById("dirShopMainSelect")?.value || "";
      const curS = document.getElementById("dirShopSubSelect")?.value || "";
      syncDirDropdownsForScope(norm, curM, curS);
    }
    if (typeof window.__refreshSettingsDirTreeMgr === "function") {
      window.__refreshSettingsDirTreeMgr();
    }
  });
}

window.mountDirectoryTwoTierPicker = function({ mountId, scopeKey = "shop_dir", placeholderSub = "ကဏ္ဍခွဲအသစ် ထည့်ရန်", existingExtra = {} }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;
  const norm = normalizeCategoryKey(scopeKey) || String(scopeKey || "shop_dir").trim();
  window.__activeDirScope = norm;
  ensureScopeSubscribed(norm);
  const fbPath = getDirTreeFirebasePath(norm);

  if (!window.__dirTrees[norm]) {
    window.__dirTrees[norm] = JSON.parse(JSON.stringify(getDefaultTreeForScope(norm)));
  }

  mount.innerHTML = `
    <div style="background:#F0F9FF; border:1px solid #BAE6FD; border-radius:12px; padding:12px; margin-bottom:10px;">
      <div style="font-weight:800; color:#0F3D6E; font-size:0.88rem; margin-bottom:8px;">🗂️ ကဏ္ဍ ရွေးချယ်ရန် (ပင်မကဏ္ဍ ➔ ကဏ္ဍခွဲ)</div>
      <div class="dyn-row" style="margin-bottom:8px;">
        <div style="flex:1;">
          <label style="margin-top:0; font-size:0.8rem;">၁။ ပင်မကဏ္ဍ (Main Category) *</label>
          <div style="display:flex; gap:4px; align-items:center;">
            <select id="dirShopMainSelect" style="margin:0; flex:1;"></select>
            <button type="button" id="dirShopAddMainBtn" class="btn-mini" style="padding:7px 9px;" title="ပင်မကဏ္ဍအသစ်ထည့်">➕</button>
            <button type="button" id="dirShopEditMainBtn" class="btn-mini" style="padding:7px 9px; background:#FEF3C7;" title="ပင်မကဏ္ဍစာသားပြင်">✏️</button>
            <button type="button" id="dirShopDelMainBtn" class="btn-mini" style="padding:7px 9px; background:#FEE2E2; color:#DC2626;" title="ပင်မကဏ္ဍဖျက်">🗑️</button>
          </div>
        </div>
        <div style="flex:1;">
          <label style="margin-top:0; font-size:0.8rem;">၂။ ကဏ္ဍခွဲ (Sub-Category)</label>
          <select id="dirShopSubSelect" style="margin:0; width:100%;">
            <option value="">-- ကဏ္ဍခွဲ မရွေးပါ (ပင်မကဏ္ဍအားလုံး) --</option>
          </select>
        </div>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <input type="text" id="dirShopNewSubInput" placeholder="${esc(placeholderSub)}" style="margin:0; flex:1; min-width:140px; font-size:0.82rem; padding:6px 10px;" />
        <button type="button" id="dirShopAddSubBtn" class="btn-mini" style="padding:6px 10px;">+ ကဏ္ဍခွဲထည့်</button>
        <button type="button" id="dirShopEditSubBtn" class="btn-mini" style="padding:6px 9px; background:#FEF3C7;">✏️ ပြင်</button>
        <button type="button" id="dirShopDelSubBtn" class="btn-mini" style="padding:6px 9px; background:#FEE2E2; color:#DC2626;">🗑️</button>
      </div>
    </div>
  `;

  const tree = window.__dirTrees[norm] || {};
  const subTypes = Array.isArray(existingExtra.sub_types) ? existingExtra.sub_types : [];
  let initMain = existingExtra.main_sub_category || "";
  let initSub = existingExtra.sub_sub_category || "";

  if (!initMain && subTypes.length) {
    for (const st of subTypes) {
      if (Object.prototype.hasOwnProperty.call(tree, st)) { initMain = st; break; }
      for (const [mKey, sArr] of Object.entries(tree)) {
        if (Array.isArray(sArr) && sArr.includes(st)) {
          initMain = mKey;
          initSub = st;
          break;
        }
      }
    }
    if (!initMain) initMain = subTypes[0];
  }

  if (initMain && !Object.prototype.hasOwnProperty.call(tree, initMain)) {
    window.__dirTrees[norm][initMain] = initSub ? [initSub] : ["_empty"];
  } else if (initMain && initSub && !(window.__dirTrees[norm][initMain] || []).includes(initSub)) {
    window.__dirTrees[norm][initMain] = [...(window.__dirTrees[norm][initMain] || []), initSub];
  }

  syncDirDropdownsForScope(norm, initMain, initSub);

  const mainSel = document.getElementById("dirShopMainSelect");
  const subSel = document.getElementById("dirShopSubSelect");
  if (mainSel) mainSel.onchange = () => syncDirDropdownsForScope(norm, mainSel.value, "");

  document.getElementById("dirShopAddMainBtn").onclick = async () => {
    const name = prompt("ပင်မကဏ္ဍ အသစ်နာမည် ရိုက်ထည့်ပါ:");
    if (!name || !name.trim()) return;
    const clean = name.trim();
    if (!Object.prototype.hasOwnProperty.call(window.__dirTrees[norm], clean)) {
      window.__dirTrees[norm][clean] = ["_empty"];
    }
    syncDirDropdownsForScope(norm, clean, "");
    await set(ref(db, fbPath), window.__dirTrees[norm]);
  };

  document.getElementById("dirShopEditMainBtn").onclick = async () => {
    const oldMain = mainSel?.value;
    if (!oldMain) return;
    const nextMain = prompt("ပင်မကဏ္ဍ စာသားပြင်ဆင်ရန်:", oldMain);
    if (!nextMain || !nextMain.trim() || nextMain.trim() === oldMain) return;
    const clean = nextMain.trim();
    const curSub = subSel?.value || "";
    const rebuilt = {};
    for (const [k, v] of Object.entries(window.__dirTrees[norm])) {
      rebuilt[k === oldMain ? clean : k] = v;
    }
    window.__dirTrees[norm] = rebuilt;
    syncDirDropdownsForScope(norm, clean, curSub);
    await set(ref(db, fbPath), window.__dirTrees[norm]);
  };

  document.getElementById("dirShopDelMainBtn").onclick = async () => {
    const target = mainSel?.value;
    if (!target || Object.keys(window.__dirTrees[norm]).length <= 1) return;
    if (!confirm(`"${target}" ပင်မကဏ္ဍကို ဖျက်ပစ်မှာ သေချာပါသလား?`)) return;
    delete window.__dirTrees[norm][target];
    syncDirDropdownsForScope(norm, "", "");
    await set(ref(db, fbPath), window.__dirTrees[norm]);
  };

  document.getElementById("dirShopAddSubBtn").onclick = async () => {
    const m = mainSel?.value;
    const inp = document.getElementById("dirShopNewSubInput");
    const val = (inp?.value || "").trim();
    if (!m || !val) return;
    const cur = (Array.isArray(window.__dirTrees[norm][m]) ? window.__dirTrees[norm][m] : []).filter((x) => x !== "_empty");
    if (!cur.includes(val)) cur.push(val);
    window.__dirTrees[norm][m] = cur.length ? cur : ["_empty"];
    syncDirDropdownsForScope(norm, m, val);
    if (inp) inp.value = "";
    await set(ref(db, fbPath), window.__dirTrees[norm]);
  };

  document.getElementById("dirShopEditSubBtn").onclick = async () => {
    const m = mainSel?.value;
    const oldSub = subSel?.value;
    if (!m || !oldSub) return alert("ပြင်ဆင်လိုသော ကဏ္ဍခွဲကို အရင်ရွေးပါ။");
    const nextSub = prompt("ကဏ္ဍခွဲ စာသားပြင်ဆင်ရန်:", oldSub);
    if (!nextSub || !nextSub.trim() || nextSub.trim() === oldSub) return;
    const clean = nextSub.trim();
    window.__dirTrees[norm][m] = (window.__dirTrees[norm][m] || []).map((x) => (x === oldSub ? clean : x));
    syncDirDropdownsForScope(norm, m, clean);
    await set(ref(db, fbPath), window.__dirTrees[norm]);
  };

  document.getElementById("dirShopDelSubBtn").onclick = async () => {
    const m = mainSel?.value;
    const targetSub = subSel?.value;
    if (!m || !targetSub) return alert("ဖျက်လိုသော ကဏ္ဍခွဲကို အရင်ရွေးပါ။");
    if (!confirm(`"${targetSub}" ကို ဖျက်မှာသေချာပါသလား?`)) return;
    const next = (window.__dirTrees[norm][m] || []).filter((x) => x !== targetSub && x !== "_empty");
    window.__dirTrees[norm][m] = next.length ? next : ["_empty"];
    syncDirDropdownsForScope(norm, m, "");
    await set(ref(db, fbPath), window.__dirTrees[norm]);
  };
};

window.initDirShopTwoTierUI = function() {};

function bindSettingsTreeManager({ treeGetter, treeSetter, pathGetter, mainSelId, addMainBtnId, editMainBtnId, delMainBtnId, subInpId, addSubBtnId, chipsBoxId, onAfterChange }) {
  const mainSel = document.getElementById(mainSelId);
  const subInp = document.getElementById(subInpId);
  const chipsBox = document.getElementById(chipsBoxId);

  function render() {
    const tree = treeGetter();
    const keys = Object.keys(tree);
    if (!mainSel || !chipsBox) return;
    const curMain = Object.prototype.hasOwnProperty.call(tree, mainSel.value) ? mainSel.value : (keys[0] || "");
    mainSel.innerHTML = keys.map((k) => `<option value="${esc(k)}">${esc(k)}</option>`).join("");
    if (curMain) mainSel.value = curMain;

    const subs = (Array.isArray(tree[curMain]) ? tree[curMain] : []).filter((s) => s !== "_empty");
    chipsBox.innerHTML = subs.length
      ? subs.map((s) => `
          <span style="display:inline-flex; align-items:center; gap:5px; background:#F1F5F9; color:#0F172A; border:1px solid #CBD5E1; padding:5px 10px; border-radius:999px; font-size:0.82rem; font-weight:700;">
            <span>${esc(s)}</span>
            <button type="button" data-edit-sub="${esc(s)}" style="border:none; background:none; cursor:pointer; font-size:0.78rem; padding:0 2px;">✏️</button>
            <button type="button" data-del-sub="${esc(s)}" style="border:none; background:none; color:#DC2626; font-weight:900; cursor:pointer; padding:0 2px;">✕</button>
          </span>
        `).join("")
      : `<span style="font-size:0.8rem; color:#64748B;">ကဏ္ဍခွဲ မရှိသေးပါ</span>`;

    chipsBox.querySelectorAll("[data-edit-sub]").forEach((btn) => {
      btn.onclick = async () => {
        const oldSub = btn.dataset.editSub;
        const nextSub = prompt("ကဏ္ဍခွဲ စာသားပြင်ဆင်ရန်:", oldSub);
        if (!nextSub || !nextSub.trim() || nextSub.trim() === oldSub) return;
        const t = treeGetter();
        t[curMain] = (t[curMain] || []).map((x) => (x === oldSub ? nextSub.trim() : x));
        treeSetter(t);
        await set(ref(db, pathGetter()), t);
        render();
        if (onAfterChange) onAfterChange();
      };
    });

    chipsBox.querySelectorAll("[data-del-sub]").forEach((btn) => {
      btn.onclick = async () => {
        const target = btn.dataset.delSub;
        if (!confirm(`"${target}" ကို ဖျက်ပစ်မှာ သေချာပါသလား?`)) return;
        const t = treeGetter();
        const next = (t[curMain] || []).filter((x) => x !== target && x !== "_empty");
        t[curMain] = next.length ? next : ["_empty"];
        treeSetter(t);
        await set(ref(db, pathGetter()), t);
        render();
        if (onAfterChange) onAfterChange();
      };
    });
  }

  if (mainSel) mainSel.onchange = render;

  const addM = document.getElementById(addMainBtnId);
  if (addM) addM.onclick = async () => {
    const name = prompt("ပင်မကဏ္ဍ အသစ်နာမည် ရိုက်ထည့်ပါ:");
    if (!name || !name.trim()) return;
    const clean = name.trim();
    const t = treeGetter();
    if (!Object.prototype.hasOwnProperty.call(t, clean)) {
      t[clean] = ["_empty"];
      treeSetter(t);
      await set(ref(db, pathGetter()), t);
    }
    if (mainSel) mainSel.value = clean;
    render();
    if (onAfterChange) onAfterChange();
  };

  const editM = document.getElementById(editMainBtnId);
  if (editM) editM.onclick = async () => {
    const oldMain = mainSel?.value;
    if (!oldMain) return;
    const nextMain = prompt("ပင်မကဏ္ဍ စာသားပြင်ဆင်ရန်:", oldMain);
    if (!nextMain || !nextMain.trim() || nextMain.trim() === oldMain) return;
    const clean = nextMain.trim();
    const t = treeGetter();
    const rebuilt = {};
    for (const [k, v] of Object.entries(t)) {
      rebuilt[k === oldMain ? clean : k] = v;
    }
    treeSetter(rebuilt);
    await set(ref(db, pathGetter()), rebuilt);
    if (mainSel) mainSel.value = clean;
    render();
    if (onAfterChange) onAfterChange();
  };

  const delM = document.getElementById(delMainBtnId);
  if (delM) delM.onclick = async () => {
    const target = mainSel?.value;
    const t = treeGetter();
    if (!target || Object.keys(t).length <= 1) return;
    if (!confirm(`"${target}" ပင်မကဏ္ဍကို ဖျက်ပစ်မှာ သေချာပါသလား?`)) return;
    delete t[target];
    treeSetter(t);
    await set(ref(db, pathGetter()), t);
    render();
    if (onAfterChange) onAfterChange();
  };

  const addS = document.getElementById(addSubBtnId);
  if (addS) addS.onclick = async () => {
    const m = mainSel?.value;
    const val = (subInp?.value || "").trim();
    if (!m || !val) return;
    const t = treeGetter();
    const cur = (Array.isArray(t[m]) ? t[m] : []).filter((x) => x !== "_empty");
    if (!cur.includes(val)) cur.push(val);
    t[m] = cur.length ? cur : ["_empty"];
    treeSetter(t);
    await set(ref(db, pathGetter()), t);
    if (subInp) subInp.value = "";
    render();
    if (onAfterChange) onAfterChange();
  };

  return render;
}

(function initAllTwoTierSystems() {
  const pMainSel = document.getElementById("pMainCatSelect");
  const pSubSel = document.getElementById("pSubCatSelect");
  if (pMainSel) pMainSel.onchange = () => syncEcomMainAndSubDropdowns(pMainSel.value, "");

  document.getElementById("pAddMainCatBtn")?.addEventListener("click", async () => {
    const name = prompt("ပင်မကဏ္ဍ အသစ်နာမည် ရိုက်ထည့်ပါ:");
    if (!name || !name.trim()) return;
    const clean = name.trim();
    if (!Object.prototype.hasOwnProperty.call(window.__ecomCategoryTree, clean)) {
      window.__ecomCategoryTree[clean] = ["_empty"];
    }
    syncEcomMainAndSubDropdowns(clean, "");
    await set(ref(db, "settings/ecom_category_tree"), window.__ecomCategoryTree);
  });

  document.getElementById("pEditMainCatBtn")?.addEventListener("click", async () => {
    const oldMain = pMainSel?.value;
    if (!oldMain) return;
    const nextMain = prompt("ပင်မကဏ္ဍ စာသားပြင်ဆင်ရန်:", oldMain);
    if (!nextMain || !nextMain.trim() || nextMain.trim() === oldMain) return;
    const clean = nextMain.trim();
    const curSub = pSubSel?.value || "";
    const rebuilt = {};
    for (const [k, v] of Object.entries(window.__ecomCategoryTree)) {
      rebuilt[k === oldMain ? clean : k] = v;
    }
    window.__ecomCategoryTree = rebuilt;
    syncEcomMainAndSubDropdowns(clean, curSub);
    await set(ref(db, "settings/ecom_category_tree"), window.__ecomCategoryTree);
  });

  document.getElementById("pAddSubCatBtn")?.addEventListener("click", async () => {
    const main = pMainSel?.value || "အစားအသောက်";
    const inp = document.getElementById("pNewSubCatInput");
    const val = (inp?.value || "").trim();
    if (!val) return;
    const cur = (Array.isArray(window.__ecomCategoryTree[main]) ? window.__ecomCategoryTree[main] : []).filter((x) => x !== "_empty");
    if (!cur.includes(val)) cur.push(val);
    window.__ecomCategoryTree[main] = cur.length ? cur : ["_empty"];
    syncEcomMainAndSubDropdowns(main, val);
    if (inp) inp.value = "";
    await set(ref(db, "settings/ecom_category_tree"), window.__ecomCategoryTree);
  });

  document.getElementById("pEditSubCatBtn")?.addEventListener("click", async () => {
    const main = pMainSel?.value;
    const oldSub = pSubSel?.value;
    if (!main || !oldSub) return alert("ပြင်ဆင်လိုသော ကဏ္ဍခွဲကို အရင်ရွေးပါ။");
    const nextSub = prompt("ကဏ္ဍခွဲ စာသားပြင်ဆင်ရန်:", oldSub);
    if (!nextSub || !nextSub.trim() || nextSub.trim() === oldSub) return;
    const clean = nextSub.trim();
    window.__ecomCategoryTree[main] = (window.__ecomCategoryTree[main] || []).map((x) => (x === oldSub ? clean : x));
    syncEcomMainAndSubDropdowns(main, clean);
    await set(ref(db, "settings/ecom_category_tree"), window.__ecomCategoryTree);
  });

  document.getElementById("pDelSubCatBtn")?.addEventListener("click", async () => {
    const main = pMainSel?.value;
    const targetSub = pSubSel?.value;
    if (!main || !targetSub) return alert("ဖျက်လိုသော ကဏ္ဍခွဲကို အရင်ရွေးပါ။");
    if (!confirm(`"${targetSub}" ကို ဖျက်မှာသေချာပါသလား?`)) return;
    const next = (window.__ecomCategoryTree[main] || []).filter((x) => x !== targetSub && x !== "_empty");
    window.__ecomCategoryTree[main] = next.length ? next : ["_empty"];
    syncEcomMainAndSubDropdowns(main, "");
    await set(ref(db, "settings/ecom_category_tree"), window.__ecomCategoryTree);
  });

  const renderEcomTreeMgr = bindSettingsTreeManager({
    treeGetter: () => window.__ecomCategoryTree,
    treeSetter: (t) => { window.__ecomCategoryTree = t; },
    pathGetter: () => "settings/ecom_category_tree",
    mainSelId: "adminTreeMainCat",
    addMainBtnId: "adminTreeAddMainBtn",
    editMainBtnId: "adminTreeEditMainBtn",
    delMainBtnId: "adminTreeDelMainBtn",
    subInpId: "adminTreeNewSubInput",
    addSubBtnId: "adminTreeAddSubBtn",
    chipsBoxId: "adminTreeSubChips",
    onAfterChange: () => syncEcomMainAndSubDropdowns(pMainSel?.value || "", pSubSel?.value || "")
  });

  const scopeSel = document.getElementById("dirTreeScopeSelect");
  function populateScopeSelector() {
    if (!scopeSel) return;
    const prev = scopeSel.value || "shop_dir";
    const list = Array.isArray(orderedCategories) && orderedCategories.length ? orderedCategories : DEFAULT_CATEGORIES_ARR;
    scopeSel.innerHTML = list.map((c) => `<option value="${esc(c.id)}">${esc(c.label)}</option>`).join("");
    if (list.some((c) => c.id === prev)) scopeSel.value = prev;
  }
  populateScopeSelector();
  onValue(ref(db, "settings/category_order"), () => {
    populateScopeSelector();
    renderDirTreeMgr();
  });

  const getScope = () => normalizeCategoryKey(scopeSel?.value || "shop_dir") || "shop_dir";

  const renderDirTreeMgr = bindSettingsTreeManager({
    treeGetter: () => {
      const sc = getScope();
      ensureScopeSubscribed(sc);
      if (!window.__dirTrees[sc]) window.__dirTrees[sc] = JSON.parse(JSON.stringify(getDefaultTreeForScope(sc)));
      return window.__dirTrees[sc];
    },
    treeSetter: (t) => { window.__dirTrees[getScope()] = t; },
    pathGetter: () => getDirTreeFirebasePath(getScope()),
    mainSelId: "dirTreeMainCat",
    addMainBtnId: "dirTreeAddMainBtn",
    editMainBtnId: "dirTreeEditMainBtn",
    delMainBtnId: "dirTreeDelMainBtn",
    subInpId: "dirTreeNewSubInput",
    addSubBtnId: "dirTreeAddSubBtn",
    chipsBoxId: "dirTreeSubChips",
    onAfterChange: () => {
      const m = document.getElementById("dirShopMainSelect")?.value || "";
      const s = document.getElementById("dirShopSubSelect")?.value || "";
      syncDirDropdownsForScope(window.__activeDirScope || "shop_dir", m, s);
    }
  });
  window.__refreshSettingsDirTreeMgr = renderDirTreeMgr;

  if (scopeSel) scopeSel.onchange = () => {
    ensureScopeSubscribed(getScope());
    renderDirTreeMgr();
  };

  onValue(ref(db, "settings/ecom_category_tree"), (snap) => {
    const val = snap.val();
    if (val && typeof val === "object") {
      window.__ecomCategoryTree = normalizeTreeObject(val, window.__DEFAULT_CATEGORY_TREE);
    } else {
      set(ref(db, "settings/ecom_category_tree"), window.__DEFAULT_CATEGORY_TREE).catch(() => {});
    }
    syncEcomMainAndSubDropdowns(pMainSel?.value || "", pSubSel?.value || "");
    renderEcomTreeMgr();
  });

  ["shop_dir", "cafe_drink", "hospital"].forEach(ensureScopeSubscribed);
  renderDirTreeMgr();
})();


// Simple ImgBB image list (shows recent listing/product images)
function renderRecentImages() {
  const wrap = document.getElementById("recentImagesWrap");
  if (!wrap) return;
  const isSafeUrl = (u) => /^https?:\/\//i.test(String(u || "").trim());
  const urls = new Set();
  Object.values(allListings || {}).forEach(l => { if (isSafeUrl(l?.image_url)) urls.add(l.image_url.trim()); });
  Object.values(allProducts || {}).forEach(p => { if (isSafeUrl(p?.image_url)) urls.add(p.image_url.trim()); });
  const list = [...urls].slice(0, 20);
  wrap.innerHTML = list.length
    ? list.map(u => {
        const safe = esc(u);
        const label = esc(u.slice(-20));
        return `<div style="display:inline-block; margin:4px;"><img src="${safe}" loading="lazy" style="width:60px;height:60px;object-fit:cover;border-radius:6px;" /><br><small style="font-size:0.7rem;">${label}</small></div>`;
      }).join("")
    : "<p style='color:#64748B;'>ပုံ မရှိသေးပါ</p>";
}
