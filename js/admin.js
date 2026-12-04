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
// 1. LISTINGS CRUD
// ==========================================
let listingsCache = {};
onValue(ref(db, "listings"), (snap) => {
  listingsCache = snap.val() || {};
  const wrap = document.getElementById("listingsTable");
  const entries = Object.entries(listingsCache).sort((a, b) => (b[1].created_at || 0) - (a[1].created_at || 0));
  wrap.innerHTML = entries.map(([id, item]) => `
    <div class="item-row">
      <div class="row-left">
        <img src="${item.image_url || "/assets/logo.png"}" />
        <div>
          <b>${item.name_mm || ""}</b> <small>(${item.category})</small><br>
          <small>${item.phone || ""} • ${item.address || ""}</small>
        </div>
      </div>
      <div class="row-actions">
        <button class="btn btn-gold" data-edit="${id}">ပြင်</button>
        <button class="btn btn-danger" data-del="${id}">ဖျက်</button>
      </div>
    </div>
  `).join("") || "<p>စာရင်းမရှိသေးပါ။</p>";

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
  document.getElementById("lCategory").value = item.category || "ambulance";
  document.getElementById("lNameMm").value = item.name_mm || "";
  document.getElementById("lNameEn").value = item.name_en || "";
  document.getElementById("lKeywords").value = item.keywords || "";
  document.getElementById("lPhone").value = item.phone || "";
  document.getElementById("lMapUrl").value = item.map_url || "";
  document.getElementById("lAddress").value = item.address || "";
  document.getElementById("lMessenger").value = item.messenger || "";
  document.getElementById("lViber").value = item.viber || "";
  document.getElementById("lTelegram").value = item.telegram || "";
  document.getElementById("lImageUrl").value = item.image_url || "";
  document.getElementById("lDesc").value = item.description || "";
  document.getElementById("lFreeAlways").checked = !!item.is_free_always;
  document.getElementById("cancelEditBtn").style.display = "inline-block";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetListingForm() {
  document.getElementById("listingForm").reset();
  document.getElementById("editListingId").value = "";
  document.getElementById("listingFormTitle").textContent = "လိပ်စာ / သတင်း / နေရာ အသစ်ထည့်ရန်";
  document.getElementById("cancelEditBtn").style.display = "none";
}
document.getElementById("cancelEditBtn").onclick = resetListingForm;

document.getElementById("listingForm").onsubmit = async (e) => {
  e.preventDefault();
  const btn = document.getElementById("saveListingBtn");
  btn.disabled = true;
  btn.textContent = "သိမ်းနေပါသည်...";
  try {
    const file = document.getElementById("lImageFile").files[0];
    let imgUrl = document.getElementById("lImageUrl").value.trim();
    if (file) imgUrl = await uploadToImgBB(file);

    const payload = {
      module: document.getElementById("lModule").value,
      category: document.getElementById("lCategory").value,
      name_mm: document.getElementById("lNameMm").value.trim(),
      name_en: document.getElementById("lNameEn").value.trim(),
      keywords: document.getElementById("lKeywords").value.trim(),
      phone: document.getElementById("lPhone").value.trim(),
      map_url: document.getElementById("lMapUrl").value.trim(),
      address: document.getElementById("lAddress").value.trim(),
      messenger: document.getElementById("lMessenger").value.trim(),
      viber: document.getElementById("lViber").value.trim(),
      telegram: document.getElementById("lTelegram").value.trim(),
      image_url: imgUrl,
      description: document.getElementById("lDesc").value.trim(),
      is_free_always: document.getElementById("lFreeAlways").checked,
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
// 2. PRODUCTS CRUD
// ==========================================
onValue(ref(db, "products"), (snap) => {
  const data = snap.val() || {};
  const wrap = document.getElementById("productsTable");
  wrap.innerHTML = Object.entries(data).map(([id, p]) => `
    <div class="item-row">
      <div class="row-left">
        <img src="${p.image_url || "/assets/logo.png"}" />
        <div>
          <b>${p.name_mm}</b> — ${Number(p.price).toLocaleString()} ကျပ်<br>
          <small>${p.shop_name || ""} • ${p.phone || ""}</small>
        </div>
      </div>
      <button class="btn btn-danger" data-delp="${id}">ဖျက်</button>
    </div>
  `).join("") || "<p>ပစ္စည်းမရှိသေးပါ။</p>";
  wrap.querySelectorAll("[data-delp]").forEach((b) => {
    b.onclick = () => { if (confirm("ဖျက်မှာသေချာပါသလား?")) remove(ref(db, `products/${b.dataset.delp}`)); };
  });
});

document.getElementById("productForm").onsubmit = async (e) => {
  e.preventDefault();
  const file = document.getElementById("pImageFile").files[0];
  let imgUrl = document.getElementById("pImageUrl").value.trim();
  if (file) imgUrl = await uploadToImgBB(file);

  await push(ref(db, "products"), {
    name_mm: document.getElementById("pNameMm").value.trim(),
    shop_name: document.getElementById("pShopName").value.trim(),
    price: Number(document.getElementById("pPrice").value),
    category: document.getElementById("pCategory").value,
    phone: document.getElementById("pPhone").value.trim(),
    image_url: imgUrl,
    description: document.getElementById("pDesc").value.trim(),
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
// 5. LIVE CHAT INBOX
// ==========================================
let selectedGuest = null;
let chatsCache = {};
onValue(ref(db, "chats"), (snap) => {
  chatsCache = snap.val() || {};
  const list = document.getElementById("chatUsersList");
  const ids = Object.keys(chatsCache).sort((a, b) => (chatsCache[b].lastUpdated || 0) - (chatsCache[a].lastUpdated || 0));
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
