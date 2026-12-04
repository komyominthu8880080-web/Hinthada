import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase, ref, onValue, push, set, update, remove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig, IMGBB_API_KEY } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

// Auth
onAuthStateChanged(auth, (user) => {
  document.getElementById("loginBox").style.display = user ? "none" : "block";
  document.getElementById("dashboard").style.display = user ? "block" : "none";
  document.getElementById("logoutBtn").style.display = user ? "inline-block" : "none";
});

document.getElementById("loginForm").onsubmit = async (e) => {
  e.preventDefault();
  try {
    await signInWithEmailAndPassword(auth, document.getElementById("adminEmail").value, document.getElementById("adminPass").value);
  } catch (err) {
    document.getElementById("loginErr").textContent = "Email သို့မဟုတ် Password မှားနေပါသည်။";
  }
};
document.getElementById("logoutBtn").onclick = () => signOut(auth);

// Tabs
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
  };
});

// ImgBB Upload Helper
async function uploadToImgBB(file) {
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

// ==========================================
// DYNAMIC CATEGORIES (+ ထပ်တိုး / ✏️ ပြင်ဆင်)
// ==========================================
const defaultCategories = {
  ambulance: "🚑 Ambulance",
  hospital: "🏥 ဆေးရုံ/ဆေးခန်း",
  bus: "🚌 ကားဂိတ်",
  restaurant: "🍜 စားသောက်ဆိုင်",
  hotel: "🏨 ဟိုတယ်",
  shop_dir: "🏪 ဆိုင်များ",
  news: "📢 မြို့တွင်းသတင်း",
  jobs: "💼 အလုပ်အကိုင်",
  realestate: "🏠 အိမ်ခြံမြေ",
  events: "🎉 ပွဲလမ်းသဘင်",
  pagoda: "🛕 ဘုရားစေတီ",
  attraction: "🌳 လည်ပတ်စရာ",
  history: "📖 သမိုင်းကြောင်း"
};

let allCategories = { ...defaultCategories };

function renderCategoryOptions(selectedKey = "") {
  const sel = document.getElementById("lCategory");
  if (!sel) return;
  const current = selectedKey || sel.value;
  sel.innerHTML = Object.entries(allCategories)
    .map(([key, label]) => `<option value="${key}">${label}</option>`)
    .join("");
  if (current && allCategories[current]) {
    sel.value = current;
  }
}

onValue(ref(db, "categories"), (snap) => {
  const customCats = snap.val() || {};
  allCategories = { ...defaultCategories, ...customCats };
  renderCategoryOptions();
});

document.getElementById("addCatBtn")?.addEventListener("click", async () => {
  const name = prompt("ကဏ္ဍခွဲ (Category) အသစ်နာမည် ရိုက်ထည့်ပါ (ဥပမာ - 🔧 ကားဝပ်ရှော့):");
  if (!name || !name.trim()) return;
  const key = "cat_" + Date.now();
  await update(ref(db, "categories"), { [key]: name.trim() });
  renderCategoryOptions(key);
  alert("Category အသစ် ထပ်တိုးပြီးပါပြီ!");
});

document.getElementById("editCatBtn")?.addEventListener("click", async () => {
  const sel = document.getElementById("lCategory");
  if (!sel || !sel.value) return;
  const key = sel.value;
  const currentLabel = allCategories[key] || key;
  const updated = prompt("ကဏ္ဍခွဲနာမည် ပြင်ဆင်ရန်:", currentLabel);
  if (!updated || !updated.trim()) return;
  await update(ref(db, "categories"), { [key]: updated.trim() });
  renderCategoryOptions(key);
  alert("Category နာမည် ပြင်ဆင်ပြီးပါပြီ!");
});

// ==========================================
// MULTIPLE PHONE NUMBERS (+ ထပ်တိုး / ✕ ဖျက်)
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
      <input type="tel" class="phone-input" placeholder="09123456789" value="${phone.replace(/"/g, "&quot;")}" style="margin:0; flex:1;" />
      ${idx > 0 ? `<button type="button" class="btn btn-danger remove-phone-btn" style="padding:6px 10px;">✕</button>` : ""}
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
    <button type="button" class="btn btn-danger remove-phone-btn" style="padding:6px 10px;">✕</button>
  `;
  row.querySelector(".remove-phone-btn").addEventListener("click", () => row.remove());
  wrap.appendChild(row);
});

function collectPhoneNumbers() {
  const inputs = [...document.querySelectorAll("#phoneList .phone-input")];
  const joined = inputs
    .map((inp) => inp.value.trim())
    .filter(Boolean)
    .join(", ");
  const hidden = document.getElementById("lPhone");
  if (hidden) hidden.value = joined;
  return joined;
}

// ==========================================
// HIGHLIGHTS / FEATURES (+ ထပ်တိုး / - ဖျက်)
// ==========================================
function addHighlightRow(val = "") {
  const wrap = document.getElementById("highlightsList");
  if (!wrap) return;
  const row = document.createElement("div");
  row.style.cssText = "display:flex; gap:6px; align-items:center;";
  row.innerHTML = `
    <input type="text" class="highlight-input" placeholder="ဥပမာ - 🍽️ အကောင်းဆုံး အစားအစာ / 🍸 Bar / 🎸 Unplugged" value="${String(val || "").replace(/"/g, "&quot;")}" style="margin:0; flex:1;" />
    <button type="button" class="btn btn-danger remove-hl-btn" style="padding:6px 10px;">−</button>
  `;
  row.querySelector(".remove-hl-btn").addEventListener("click", () => row.remove());
  wrap.appendChild(row);
}

function setHighlightRows(arr = []) {
  const wrap = document.getElementById("highlightsList");
  if (!wrap) return;
  wrap.innerHTML = "";
  const list = Array.isArray(arr) ? arr.filter(Boolean) : [];
  if (!list.length) {
    addHighlightRow("");
  } else {
    list.forEach((t) => addHighlightRow(t));
  }
}

function collectHighlights() {
  return [...document.querySelectorAll("#highlightsList .highlight-input")]
    .map((i) => i.value.trim())
    .filter(Boolean);
}

document.getElementById("addHighlightBtn")?.addEventListener("click", () => addHighlightRow(""));
document.querySelectorAll(".quick-tag-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tag = btn.dataset.tag;
    const current = collectHighlights();
    if (!current.includes(tag)) {
      const inputs = [...document.querySelectorAll("#highlightsList .highlight-input")];
      const emptyInp = inputs.find((i) => !i.value.trim());
      if (emptyInp) {
        emptyInp.value = tag;
      } else {
        addHighlightRow(tag);
      }
    }
  });
});

// ==========================================
// 1. LISTINGS CRUD (HIDE / SHOW + PRICES + HIGHLIGHTS)
// ==========================================
let listingsCache = {};
onValue(ref(db, "listings"), (snap) => {
  listingsCache = snap.val() || {};
  const wrap = document.getElementById("listingsTable");
  const entries = Object.entries(listingsCache).sort((a, b) => (b[1].created_at || 0) - (a[1].created_at || 0));
  wrap.innerHTML = entries.map(([id, item]) => {
    const isHidden = !!item.is_hidden;
    return `
      <div class="item-row" style="${isHidden ? "opacity:0.65; background:#FEF2F2;" : ""}">
        <div class="row-left">
          <img src="${item.image_url || "/assets/logo.png"}" />
          <div>
            <b>${item.name_mm || ""}</b> <small>(${allCategories[item.category] || item.category})</small>
            ${isHidden ? `<span style="background:#FEE2E2; color:#B91C1C; padding:2px 7px; border-radius:999px; font-size:0.75rem; font-weight:700; margin-left:6px;">🙈 ဖျောက်ထားသည်</span>` : ""}
            <br>
            <small>${item.phone || ""} • ${item.address || ""}</small>
          </div>
        </div>
        <div class="row-actions">
          <button class="btn ${isHidden ? "btn-success" : ""}" style="${!isHidden ? "background:#E2E8F0;" : ""}" data-toggle-hide="${id}">
            ${isHidden ? "👁️ ပြန်ပြမည်" : "🙈 ဖျောက်မည်"}
          </button>
          <button class="btn btn-gold" data-edit="${id}">ပြင်</button>
          <button class="btn btn-danger" data-del="${id}">ဖျက်</button>
        </div>
      </div>
    `;
  }).join("") || "<p>စာရင်းမရှိသေးပါ။</p>";

  wrap.querySelectorAll("[data-toggle-hide]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.toggleHide;
      const cur = !!listingsCache[id]?.is_hidden;
      await update(ref(db, `listings/${id}`), { is_hidden: !cur });
    };
  });
  wrap.querySelectorAll("[data-del]").forEach((b) => {
    b.onclick = () => { if (confirm("ဖျက်မှာသေချာပါသလား?")) remove(ref(db, `listings/${b.dataset.del}`)); };
  });
  wrap.querySelectorAll("[data-edit]").forEach((b) => {
    b.onclick = () => startEditListing(b.dataset.edit);
  });
});

function startEditListing(id) {
  const item = listingsCache[id];
  if (!item) return;
  document.getElementById("editListingId").value = id;
  document.getElementById("listingFormTitle").textContent = "လိပ်စာ ပြင်ဆင်ရန်";
  document.getElementById("lModule").value = item.module || "directory";
  renderCategoryOptions(item.category || "ambulance");
  document.getElementById("lNameMm").value = item.name_mm || "";
  document.getElementById("lNameEn").value = item.name_en || "";
  document.getElementById("lKeywords").value = item.keywords || "";
  setPhoneRows(item.phone || "");
  if (document.getElementById("lPhone")) document.getElementById("lPhone").value = item.phone || "";
  document.getElementById("lBusPrice").value = item.bus_price || "";
  document.getElementById("lHotelSinglePrice").value = item.hotel_single_price || "";
  document.getElementById("lHotelDoublePrice").value = item.hotel_double_price || "";
  document.getElementById("lHours").value = item.opening_hours || "";
  document.getElementById("lMapUrl").value = item.map_url || "";
  document.getElementById("lAddress").value = item.address || "";
  document.getElementById("lMessenger").value = item.messenger || "";
  document.getElementById("lViber").value = item.viber || "";
  document.getElementById("lTelegram").value = item.telegram || "";
  document.getElementById("lImageUrl").value = item.image_url || "";
  setHighlightRows(item.highlights || []);
  document.getElementById("lDesc").value = item.description || "";
  document.getElementById("lFreeAlways").checked = !!item.is_free_always;
  document.getElementById("lHidden").checked = !!item.is_hidden;
  document.getElementById("cancelEditBtn").style.display = "inline-block";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetListingForm() {
  document.getElementById("listingForm").reset();
  document.getElementById("editListingId").value = "";
  document.getElementById("listingFormTitle").textContent = "လိပ်စာ / သတင်း / နေရာ အသစ်ထည့်ရန်";
  document.getElementById("cancelEditBtn").style.display = "none";
  setPhoneRows("");
  setHighlightRows([]);
}
document.getElementById("cancelEditBtn").onclick = resetListingForm;
setHighlightRows([]);

document.getElementById("listingForm").onsubmit = async (e) => {
  e.preventDefault();
  const btn = document.getElementById("saveListingBtn");
  btn.disabled = true;
  btn.textContent = "သိမ်းနေပါသည်...";
  try {
    const file = document.getElementById("lImageFile").files[0];
    let imgUrl = document.getElementById("lImageUrl").value.trim();
    if (file) imgUrl = await uploadToImgBB(file);

    const phones = collectPhoneNumbers();
    const highlights = collectHighlights();

    const payload = {
      module: document.getElementById("lModule").value,
      category: document.getElementById("lCategory").value,
      name_mm: document.getElementById("lNameMm").value.trim(),
      name_en: document.getElementById("lNameEn").value.trim(),
      keywords: document.getElementById("lKeywords").value.trim(),
      phone: phones,
      bus_price: document.getElementById("lBusPrice").value.trim(),
      hotel_single_price: document.getElementById("lHotelSinglePrice").value.trim(),
      hotel_double_price: document.getElementById("lHotelDoublePrice").value.trim(),
      opening_hours: document.getElementById("lHours").value.trim(),
      map_url: document.getElementById("lMapUrl").value.trim(),
      address: document.getElementById("lAddress").value.trim(),
      messenger: document.getElementById("lMessenger").value.trim(),
      viber: document.getElementById("lViber").value.trim(),
      telegram: document.getElementById("lTelegram").value.trim(),
      image_url: imgUrl,
      highlights,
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
    alert("အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ!");
  } catch (err) {
    alert("အမှားဖြစ်ပွားပါသည်: " + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "သိမ်းဆည်းမည်";
  }
};

// ==========================================
// 2. PRODUCTS CRUD (MULTI-CATEGORY + HIDE/SHOW)
// ==========================================
let productsCache = {};
onValue(ref(db, "products"), (snap) => {
  productsCache = snap.val() || {};
  const wrap = document.getElementById("productsTable");
  wrap.innerHTML = Object.entries(productsCache).map(([id, p]) => {
    const cats = Array.isArray(p.categories) && p.categories.length ? p.categories.join(", ") : (p.category || "");
    const isHidden = !!p.is_hidden;
    return `
      <div class="item-row" style="${isHidden ? "opacity:0.65; background:#FEF2F2;" : ""}">
        <div class="row-left">
          <img src="${p.image_url || "/assets/logo.png"}" />
          <div>
            <b>${p.name_mm}</b> — ${Number(p.price).toLocaleString()} ကျပ်
            ${isHidden ? `<span style="background:#FEE2E2; color:#B91C1C; padding:2px 7px; border-radius:999px; font-size:0.75rem; font-weight:700; margin-left:6px;">🙈 ဖျောက်ထားသည်</span>` : ""}
            <br>
            <small>${cats} • ${p.shop_name || ""} • ${p.phone || ""}</small>
          </div>
        </div>
        <div class="row-actions">
          <button class="btn ${isHidden ? "btn-success" : ""}" style="${!isHidden ? "background:#E2E8F0;" : ""}" data-toggle-p-hide="${id}">
            ${isHidden ? "👁️ ပြန်ပြမည်" : "🙈 ဖျောက်မည်"}
          </button>
          <button class="btn btn-danger" data-delp="${id}">ဖျက်</button>
        </div>
      </div>
    `;
  }).join("") || "<p>ပစ္စည်းမရှိသေးပါ။</p>";

  wrap.querySelectorAll("[data-toggle-p-hide]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.togglePHide;
      const cur = !!productsCache[id]?.is_hidden;
      await update(ref(db, `products/${id}`), { is_hidden: !cur });
    };
  });
  wrap.querySelectorAll("[data-delp]").forEach((b) => {
    b.onclick = () => { if (confirm("ဖျက်မှာသေချာပါသလား?")) remove(ref(db, `products/${b.dataset.delp}`)); };
  });
});

document.getElementById("productForm").onsubmit = async (e) => {
  e.preventDefault();
  const checkedCats = [...document.querySelectorAll(".p-cat-check:checked")].map((c) => c.value);
  const primaryCat = checkedCats[0] || "general";

  const file = document.getElementById("pImageFile").files[0];
  let imgUrl = document.getElementById("pImageUrl").value.trim();
  if (file) imgUrl = await uploadToImgBB(file);

  await push(ref(db, "products"), {
    name_mm: document.getElementById("pNameMm").value.trim(),
    shop_name: document.getElementById("pShopName").value.trim(),
    price: Number(document.getElementById("pPrice").value),
    category: primaryCat,
    categories: checkedCats.length ? checkedCats : [primaryCat],
    phone: document.getElementById("pPhone").value.trim(),
    image_url: imgUrl,
    description: document.getElementById("pDesc").value.trim(),
    is_hidden: document.getElementById("pHidden").checked,
    created_at: Date.now()
  });
  document.getElementById("productForm").reset();
  alert("ပစ္စည်းတင်ပြီးပါပြီ!");
};

// ==========================================
// 3. BANNER, PAYWALL & EMERGENCY AMBULANCE
// ==========================================
let currentSettings = { banner: {}, paywall: {} };
onValue(ref(db, "settings"), (snap) => {
  currentSettings = snap.val() || { banner: {}, paywall: {} };
  const b = currentSettings.banner || {};
  document.getElementById("bannerActive").checked = !!b.active;
  document.getElementById("bannerType").value = b.type || "emergency";
  document.getElementById("bannerText").value = b.text || "";
  document.getElementById("bannerLink").value = b.link || "";

  const pwOn = !!currentSettings.paywall?.enabled;
  const pwEl = document.getElementById("paywallStatus");
  pwEl.textContent = pwOn ? "ON (Code ဝယ်မှ ကြည့်နိုင်သည်)" : "OFF (အားလုံး အခမဲ့)";
  pwEl.className = `status-pill ${pwOn ? "status-on" : "status-off"}`;

  const until = currentSettings.paywall?.emergencyFreeAmbulanceUntil || 0;
  const ambEl = document.getElementById("ambulanceFreeStatus");
  if (Date.now() < until) {
    ambEl.textContent = `ဖွင့်ထားသည် (${new Date(until).toLocaleDateString()} အထိ)`;
    ambEl.className = "status-pill status-on";
  } else {
    ambEl.textContent = "ပိတ်ထားသည်";
    ambEl.className = "status-pill status-off";
  }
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
  const next = !currentSettings.paywall?.enabled;
  await update(ref(db, "settings/paywall"), { enabled: next });
};

document.getElementById("enableAmb7DaysBtn").onclick = async () => {
  const sevenDaysLater = Date.now() + 7 * 24 * 60 * 60 * 1000;
  await update(ref(db, "settings/paywall"), { emergencyFreeAmbulanceUntil: sevenDaysLater });
  alert("🚑 Ambulance လိပ်စာများကို ၇ ရက် (၁ ပတ်) စာ အခမဲ့ ဖွင့်ပေးပြီးပါပြီ!");
};

document.getElementById("disableAmbFreeBtn").onclick = async () => {
  await update(ref(db, "settings/paywall"), { emergencyFreeAmbulanceUntil: 0 });
};

// ==========================================
// 4. VOUCHER CODES
// ==========================================
onValue(ref(db, "vouchers"), (snap) => {
  const data = snap.val() || {};
  const wrap = document.getElementById("vouchersTable");
  wrap.innerHTML = Object.entries(data).map(([code, v]) => `
    <div class="item-row">
      <div>
        <b style="font-size:1.05rem; color:var(--primary);">${code}</b>
        — သုံးပြီး: ${v.used_views || 0} / ${v.max_views === 0 ? "∞" : v.max_views} ကြိမ် (${v.duration_hours} နာရီ)
      </div>
      <div class="row-actions">
        <button class="btn btn-primary" onclick="navigator.clipboard.writeText('${code}'); alert('Copy ပြီးပါပြီ: ${code}')">Copy</button>
        <button class="btn btn-danger" data-delv="${code}">ဖျက်</button>
      </div>
    </div>
  `).join("") || "<p>Code မရှိသေးပါ။</p>";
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
// 5. RATINGS VERIFICATION & MODERATION (ADMIN ONLY)
// ==========================================
onValue(ref(db, "ratings"), (snap) => {
  const wrap = document.getElementById("adminRatingsList");
  if (!wrap) return;
  const data = snap.val();
  if (!data) {
    wrap.innerHTML = "<p>Rating ပေးထားသူ မရှိသေးပါ။</p>";
    return;
  }

  const rows = [];
  Object.entries(data).forEach(([placeId, reviews]) => {
    if (!reviews || typeof reviews !== "object") return;
    Object.entries(reviews).forEach(([reviewId, r]) => {
      rows.push({ placeId, reviewId, ...r });
    });
  });

  rows.sort((a, b) => (b.ts || 0) - (a.ts || 0));

  if (!rows.length) {
    wrap.innerHTML = "<p>Rating ပေးထားသူ မရှိသေးပါ။</p>";
    return;
  }

  wrap.innerHTML = rows
    .map(
      (r) => `
      <div class="item-row" style="flex-direction:column; align-items:flex-start; gap:8px;">
        <div style="width:100%; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <div>
            <b>${r.placeName || r.placeId}</b> — <span>${"⭐".repeat(Number(r.stars) || 0)} (${r.stars || 0}/5)</span>
          </div>
          <button class="btn btn-danger" data-delr-place="${r.placeId}" data-delr-id="${r.reviewId}">🗑️ ဖျက်မည်</button>
        </div>
        <div style="font-size:0.92rem;">💬 ${r.comment || ""}</div>
        <div style="font-size:0.84rem; color:#475569;">
          👤 <b>နာမည်:</b> ${r.name || "-"} &nbsp;|&nbsp;
          📞 <b>ဖုန်း:</b> ${r.phone || "-"} &nbsp;|&nbsp;
          📍 <b>လိပ်စာ:</b> ${r.address || "-"}
        </div>
        ${
          r.proofUrl
            ? `<div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                 <a href="${r.proofUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--primary); font-weight:600; font-size:0.86rem;">📎 သက်သေပုံ အကြီးကြည့်ရန်</a>
                 <img src="${r.proofUrl}" alt="Proof" style="width:72px; height:72px; object-fit:cover; border-radius:8px; border:1px solid #CBD5E1;" />
               </div>`
            : `<small style="color:#b91c1c;">သက်သေပုံ မပါရှိပါ</small>`
        }
      </div>
    `
    )
    .join("");

  wrap.querySelectorAll("[data-delr-place]").forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm("မမှန်ကန်သော Rating ကို အပြီးဖျက်ပစ်မှာ သေချာပါသလား?")) return;
      const pid = btn.dataset.delrPlace;
      const rid = btn.dataset.delrId;
      await remove(ref(db, `ratings/${pid}/${rid}`));
    };
  });
});

// ==========================================
// 6. LIVE CHAT INBOX
// ==========================================
let selectedGuest = null;
let chatsCache = {};
onValue(ref(db, "chats"), (snap) => {
  chatsCache = snap.val() || {};
  const list = document.getElementById("chatUsersList");
  const ids = Object.keys(chatsCache)
    .filter((k) => k !== "_topics")
    .sort((a, b) => (chatsCache[b].lastUpdated || 0) - (chatsCache[a].lastUpdated || 0));
  list.innerHTML = ids.map((gid) => `
    <button class="chat-user-btn ${selectedGuest === gid ? "active" : ""}" data-gid="${gid}">👤 ${gid}</button>
  `).join("") || "<p>Chat မရှိသေးပါ။</p>";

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
  log.innerHTML = Object.values(msgs).map((m) => `
    <div style="margin-bottom:8px; text-align:${m.sender === "admin" ? "right" : "left"};">
      <span style="display:inline-block; padding:7px 11px; border-radius:10px; background:${m.sender === "admin" ? "#0F3D6E" : "#E2E8F0"}; color:${m.sender === "admin" ? "#fff" : "#000"};">
        ${m.text}
      </span>
    </div>
  `).join("");
  log.scrollTop = log.scrollHeight;
}

document.getElementById("adminReplyForm").onsubmit = async (e) => {
  e.preventDefault();
  if (!selectedGuest) return alert("User တစ်ဦးကို အရင်ရွေးပါ။");
  const input = document.getElementById("adminReplyInput");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  await push(ref(db, `chats/${selectedGuest}/messages`), {
    sender: "admin",
    text,
    ts: Date.now()
  });
};