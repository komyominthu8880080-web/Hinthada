import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase, ref, onValue, push, set, update, remove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig, IMGBB_API_KEY } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

// ==========================================
// AUTH & TABS
// ==========================================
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

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
  };
});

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
  "ဟင်္သာတ",
  "ရန်ကုန်",
  "မန္တလေး",
  "ပုသိမ်",
  "ဇလွန်",
  "လေးမျက်နှာ",
  "ကြံခင်း",
  "မြန်အောင်",
  "အင်္ဂပူ",
  "ကျုံပျော်",
  "မြောင်းမြ",
  "မအူပင်",
  "ဖျာပုံ",
  "ဘိုကလေး",
  "နေပြည်တော်",
  "ပဲခူး",
  "ပြည်",
  "တောင်ကြီး",
  "မော်လမြိုင်",
  "ထားဝယ်",
  "မြိတ်",
  "မကွေး",
  "မုံရွာ",
  "မြစ်ကြီးနား",
  "စစ်တွေ"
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
        <span style="display:inline-flex; align-items:center; gap:6px; padding:6px 12px; background:#EFF6FF; border:1px solid #BFDBFE; border-radius:999px; font-size:0.85rem; font-weight:600; color:#0F3D6E;">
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
  if (Array.isArray(saved) && saved.length) {
    citiesList = saved;
  } else {
    citiesList = [...DEFAULT_CITIES];
  }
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
  const name = prompt("ထပ်တိုးလိုသော မြို့နာမည် ရိုက်ထည့်ပါ (ဥပမာ - ပုသိမ်):");
  if (name) handleAddCity(name);
});

document.getElementById("addCityFromTabBtn")?.addEventListener("click", () => {
  const inp = document.getElementById("newCityInput");
  if (!inp || !inp.value.trim()) return;
  handleAddCity(inp.value);
  inp.value = "";
});

// ==========================================
// CATEGORIES MANAGEMENT (UP/DOWN ORDERING + ADD/EDIT)
// ==========================================
const DEFAULT_CATEGORIES_ARR = [
  { id: "ambulance", label: "🚑 Ambulance", module: "directory" },
  { id: "hospital", label: "🏥 ဆေးရုံ/ဆေးခန်း", module: "directory" },
  { id: "bus", label: "🚌 ကားဂိတ်", module: "directory" },
  { id: "restaurant", label: "🍜 စားသောက်ဆိုင်", module: "directory" },
  { id: "hotel", label: "🏨 Hotel / တည်းခိုခန်း", module: "directory" },
  { id: "cafe_drink", label: "☕ အစားအသောက်ဆိုင် (Cafe/Drink/Snack)", module: "directory" },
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
        <div class="item-row" style="padding:8px 12px;">
          <div>
            <b>${idx + 1}. ${esc(c.label)}</b>
            <small style="color:#64748B; margin-left:6px;">(${esc(c.id)})</small>
          </div>
          <div class="row-actions">
            <button type="button" class="btn" style="padding:5px 10px; background:#E2E8F0;" data-move-cat="${idx}" data-dir="-1" ${idx === 0 ? "disabled" : ""}>⬆️</button>
            <button type="button" class="btn" style="padding:5px 10px; background:#E2E8F0;" data-move-cat="${idx}" data-dir="1" ${idx === orderedCategories.length - 1 ? "disabled" : ""}>⬇️</button>
            <button type="button" class="btn btn-gold" style="padding:5px 10px;" data-rename-cat="${esc(c.id)}">✏️</button>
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
        const temp = copy[idx];
        copy[idx] = copy[targetIdx];
        copy[targetIdx] = temp;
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
  renderDynamicCategoryForm(document.getElementById("lCategory")?.value || "ambulance");
});

async function addNewCategory(rawLabel) {
  const clean = String(rawLabel || "").trim();
  if (!clean) return;
  const key = "cat_" + Date.now();
  const nextList = [...orderedCategories, { id: key, label: clean, module: "directory" }];
  await saveOrderedCategories(nextList);
  renderCategoryUI(key);
  renderDynamicCategoryForm(key);
  alert(`"${clean}" Category အသစ် ထပ်တိုးပြီးပါပြီ!`);
}

document.getElementById("addCatBtn")?.addEventListener("click", () => {
  const name = prompt("ကဏ္ဍခွဲ (Category) အသစ်နာမည် ရိုက်ထည့်ပါ (ဥပမာ - 🔧 ကားဝပ်ရှော့):");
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
  const currentLabel = getCatLabel(key);
  const updated = prompt("ကဏ္ဍခွဲနာမည် ပြင်ဆင်ရန်:", currentLabel);
  if (!updated || !updated.trim()) return;
  const copy = orderedCategories.map((x) => (x.id === key ? { ...x, label: updated.trim() } : x));
  await saveOrderedCategories(copy);
  renderCategoryUI(key);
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
// CONDITIONAL DYNAMIC FORM PER CATEGORY (12+ TYPES)
// ==========================================
const STORY_CATS = new Set(["news", "events", "pagoda", "attraction", "history"]);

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

function renderDynamicCategoryForm(catId, existingExtra = {}) {
  const box = document.getElementById("dynamicCategoryFields");
  if (!box) return;

  // Auto-select Module based on category
  const modSel = document.getElementById("lModule");
  if (modSel) {
    if (["jobs", "realestate", "news", "events"].includes(catId)) modSel.value = "community";
    else if (["pagoda", "attraction", "history"].includes(catId)) modSel.value = "guide";
    else modSel.value = "directory";
  }

  // 0. Ambulance -> No clutter needed
  if (catId === "ambulance") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🚑 Ambulance အရေးပေါ် အချက်အလက်</h3>
        <div class="dyn-row">
          <input type="text" id="ext_amb_service" placeholder="ဝန်ဆောင်မှုအမျိုးအစား (ဥပမာ - ၂၄ နာရီ အခမဲ့ လူနာတင်ယာဉ် / အောက်ဆီဂျင်)" value="${esc(existingExtra.service_type || "")}" />
        </div>
      </div>
    `;
    return;
  }

  // 1. Hospital / Clinic
  if (catId === "hospital") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🏥 ဆေးရုံ / ဆေးခန်း အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:10px;">
          <label class="chk-pill"><input type="checkbox" id="ext_hosp_24h" ${existingExtra.emergency_24h ? "checked" : ""} /> 🚨 ၂၄ နာရီ အရေးပေါ် လက်ခံသည်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hosp_lab" ${existingExtra.has_lab ? "checked" : ""} /> 🧪 ဓာတ်ခွဲခန်း / X-Ray / Ultrasound ရှိသည်</label>
        </div>
        <div id="doctorsContainer"></div>
        <button type="button" class="btn-mini" id="addDoctorBtn">➕ ဆရာဝန် / ဆရာမ အချိန်ဇယား ထပ်တိုးရန်</button>
      </div>
    `;
    const addDoc = (d = {}) =>
      addRepeaterRow(
        "doctorsContainer",
        `
        <div class="dyn-row">
          <input type="text" class="doc-name" placeholder="ဆရာဝန် / ဆရာမ အမည် & အထူးကု *" value="${esc(d.name || "")}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕ ဖျက်</button>
        </div>
        <div class="dyn-row">
          <input type="text" class="doc-morning" placeholder="☀️ မနက်ပိုင်း ပြသချိန် (ဥပမာ - 8:00 AM - 11:00 AM)" value="${esc(d.morning || "")}" />
          <input type="text" class="doc-evening" placeholder="🌙 ညနေပိုင်း ပြသချိန် (ဥပမာ - 4:00 PM - 7:00 PM)" value="${esc(d.evening || "")}" />
          <input type="text" class="doc-off" placeholder="🚫 ပိတ်ရက် (ဥပမာ - တနင်္ဂနွေ)" value="${esc(d.off_days || "")}" />
        </div>
      `
      );
    const docs = Array.isArray(existingExtra.doctors) && existingExtra.doctors.length ? existingExtra.doctors : [{}];
    docs.forEach(addDoc);
    document.getElementById("addDoctorBtn").onclick = () => addDoc({});
    return;
  }

  // 2. Bus Terminal
  if (catId === "bus") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🚌 ကားဂိတ် ခရီးစဉ်နှင့် ဈေးနှုန်းများ</h3>
        <div class="dyn-row" style="margin-bottom:10px;">
          <input type="text" id="ext_bus_type" placeholder="ကားအမျိုးအစား (ဥပမာ - VIP / Express / Mini Bus)" value="${esc(existingExtra.bus_type || "")}" />
          <label class="chk-pill"><input type="checkbox" id="ext_bus_parcel" ${existingExtra.has_parcel ? "checked" : ""} /> 📦 ပါဆယ်/ကုန်ပစ္စည်း တင်ပို့ပေးသည်</label>
        </div>
        <div id="busRoutesContainer"></div>
        <button type="button" class="btn-mini" id="addBusRouteBtn">➕ ခရီးစဉ် / ကားလိုင်း ထပ်တိုးရန်</button>
      </div>
    `;
    const addRoute = (r = {}) =>
      addRepeaterRow(
        "busRoutesContainer",
        `
        <div class="dyn-row">
          <input type="text" class="br-route" placeholder="ခရီးစဉ် (ဥပမာ - ဟင်္သာတ ⇄ ရန်ကုန်)" value="${esc(r.route || "")}" />
          <input type="text" class="br-price" placeholder="💰 လူ ၁ ဦး ဈေးနှုန်း (ဥပမာ - ၁၅,၀၀၀ ကျပ်)" value="${esc(r.price || "")}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕ ဖျက်</button>
        </div>
        <div class="dyn-row">
          <input type="text" class="br-times" placeholder="🕒 ကားထွက်ချိန်များ (ဥပမာ - မနက် 6:00၊ နေ့လည် 1:00၊ ည 8:00)" value="${esc(r.times || "")}" />
          <input type="text" class="br-count" placeholder="🚐 တစ်နေ့ ထွက်သည့် အစီးရေ (ဥပမာ - ၃ စီး)" value="${esc(r.daily_count || "")}" />
        </div>
      `
      );
    const routes = Array.isArray(existingExtra.routes) && existingExtra.routes.length ? existingExtra.routes : [{}];
    routes.forEach(addRoute);
    document.getElementById("addBusRouteBtn").onclick = () => addRoute({});
    return;
  }

  // 3. Restaurant
  if (catId === "restaurant") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🍜 စားသောက်ဆိုင် အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_rest_hours" placeholder="🕒 ဆိုင်ဖွင့်ချိန် - ပိတ်ချိန် (ဥပမာ - မနက် 8:00 မှ ည 10:00 ထိ)" value="${esc(existingExtra.hours || "")}" />
          <input type="text" id="ext_rest_unplugged_info" placeholder="🎸 Unplugged ရှိသည့် နေ့/အချိန် (ရှိလျှင်)" value="${esc(existingExtra.unplugged_schedule || "")}" />
        </div>
        <div class="dyn-row" style="margin-bottom:10px;">
          <label class="chk-pill"><input type="checkbox" id="ext_rest_bar" ${existingExtra.has_bar ? "checked" : ""} /> 🍸 Bar ပါသည်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_rest_unplugged" ${existingExtra.has_unplugged ? "checked" : ""} /> 🎸 Unplugged ပါသည်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_rest_private" ${existingExtra.has_private_room ? "checked" : ""} /> 🚪 သီးသန့်ခန်း (VIP Room) ပါသည်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_rest_delivery" ${existingExtra.has_delivery ? "checked" : ""} /> 🛵 Delivery ပို့ပေးသည်</label>
        </div>
        <label><b>🍽️ စားကောင်းသည့် အစားအစာများနှင့် ဈေးနှုန်း</b></label>
        <div id="restFoodsContainer"></div>
        <button type="button" class="btn-mini" id="addRestFoodBtn" style="margin-bottom:10px;">➕ အစားအစာ ထပ်တိုးရန်</button>

        <label style="display:block;"><b>🍹 သောက်ကောင်းသည့် Drinks များနှင့် ဈေးနှုန်း</b></label>
        <div id="restDrinksContainer"></div>
        <button type="button" class="btn-mini" id="addRestDrinkBtn">➕ Drink ထပ်တိုးရန်</button>
      </div>
    `;
    const addFood = (f = {}) =>
      addRepeaterRow(
        "restFoodsContainer",
        `
        <div class="dyn-row">
          <input type="text" class="menu-name" placeholder="အစားအစာ အမည်" value="${esc(f.name || "")}" />
          <input type="text" class="menu-price" placeholder="ဈေးနှုန်း (ကျပ်)" value="${esc(f.price || "")}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
      `
      );
    const addDrink = (d = {}) =>
      addRepeaterRow(
        "restDrinksContainer",
        `
        <div class="dyn-row">
          <input type="text" class="drink-name" placeholder="Drink အမည်" value="${esc(d.name || "")}" />
          <input type="text" class="drink-price" placeholder="ဈေးနှုန်း (ကျပ်)" value="${esc(d.price || "")}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
      `
      );
    (existingExtra.foods?.length ? existingExtra.foods : [{}]).forEach(addFood);
    (existingExtra.drinks?.length ? existingExtra.drinks : [{}]).forEach(addDrink);
    document.getElementById("addRestFoodBtn").onclick = () => addFood({});
    document.getElementById("addRestDrinkBtn").onclick = () => addDrink({});
    return;
  }

  // 4. Hotel / Guesthouse
  if (catId === "hotel") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🏨 Hotel / တည်းခိုခန်း အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_hotel_checkin" placeholder="🕒 Check-in / Check-out အချိန် (ဥပမာ - 2:00 PM / 12:00 PM)" value="${esc(existingExtra.checkin_out || "")}" />
          <input type="text" id="ext_hotel_unplugged_info" placeholder="🎸 Unplugged ရှိသည့် နေ့/အချိန် (ရှိလျှင်)" value="${esc(existingExtra.unplugged_schedule || "")}" />
        </div>
        <div class="dyn-row" style="margin-bottom:10px;">
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_pool" ${existingExtra.has_pool ? "checked" : ""} /> 🏊 ရေကူးကန် ပါသည်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_bar" ${existingExtra.has_bar ? "checked" : ""} /> 🍸 Bar ပါသည်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_unplugged" ${existingExtra.has_unplugged ? "checked" : ""} /> 🎸 Unplugged ပါသည်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_parking" ${existingExtra.has_parking ? "checked" : ""} /> 🅿️ Car Parking ပါသည်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_ev" ${existingExtra.has_ev ? "checked" : ""} /> ⚡ EV Charging ပါသည်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_breakfast" ${existingExtra.has_breakfast ? "checked" : ""} /> 🍳 မနက်စာ (Breakfast) ပါသည်</label>
        </div>

        <label><b>🛏️ အခန်းအမျိုးအစားနှင့် ဈေးနှုန်းများ (ရေကူးကန် ပါ/မပါ ဈေးနှုန်းခွဲထည့်နိုင်သည်)</b></label>
        <div id="hotelRoomsContainer"></div>
        <button type="button" class="btn-mini" id="addHotelRoomBtn" style="margin-bottom:10px;">➕ အခန်းအမျိုးအစား ထပ်တိုးရန်</button>

        <label style="display:block;"><b>🍽️ စားကောင်းသည့် အစားအစာများနှင့် ဈေးနှုန်း</b></label>
        <div id="hotelFoodsContainer"></div>
        <button type="button" class="btn-mini" id="addHotelFoodBtn" style="margin-bottom:10px;">➕ အစားအစာ ထပ်တိုးရန်</button>

        <label style="display:block;"><b>🍹 သောက်ကောင်းသည့် Drinks များနှင့် ဈေးနှုန်း</b></label>
        <div id="hotelDrinksContainer"></div>
        <button type="button" class="btn-mini" id="addHotelDrinkBtn">➕ Drink ထပ်တိုးရန်</button>
      </div>
    `;
    const addRoom = (rm = {}) =>
      addRepeaterRow(
        "hotelRoomsContainer",
        `
        <div class="dyn-row">
          <input type="text" class="rm-type" placeholder="အခန်းအမျိုးအစား (ဥပမာ - ၁ ဦးခန်း / ၂ ဦးခန်း / Deluxe)" value="${esc(rm.type || "")}" />
          <input type="text" class="rm-price-nopool" placeholder="ရေကူးကန် မပါ ဈေးနှုန်း (ကျပ်)" value="${esc(rm.price_no_pool || "")}" />
          <input type="text" class="rm-price-pool" placeholder="🏊 ရေကူးကန် အပါ ဈေးနှုန်း (ကျပ်)" value="${esc(rm.price_with_pool || "")}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
      `
      );
    const addFood = (f = {}) =>
      addRepeaterRow(
        "hotelFoodsContainer",
        `
        <div class="dyn-row">
          <input type="text" class="menu-name" placeholder="အစားအစာ အမည်" value="${esc(f.name || "")}" />
          <input type="text" class="menu-price" placeholder="ဈေးနှုန်း (ကျပ်)" value="${esc(f.price || "")}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
      `
      );
    const addDrink = (d = {}) =>
      addRepeaterRow(
        "hotelDrinksContainer",
        `
        <div class="dyn-row">
          <input type="text" class="drink-name" placeholder="Drink အမည်" value="${esc(d.name || "")}" />
          <input type="text" class="drink-price" placeholder="ဈေးနှုန်း (ကျပ်)" value="${esc(d.price || "")}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
      `
      );
    (existingExtra.rooms?.length ? existingExtra.rooms : [{}]).forEach(addRoom);
    (existingExtra.foods?.length ? existingExtra.foods : [{}]).forEach(addFood);
    (existingExtra.drinks?.length ? existingExtra.drinks : [{}]).forEach(addDrink);
    document.getElementById("addHotelRoomBtn").onclick = () => addRoom({});
    document.getElementById("addHotelFoodBtn").onclick = () => addFood({});
    document.getElementById("addHotelDrinkBtn").onclick = () => addDrink({});
    return;
  }

  // 5. Cafe / Drink / Snack
  if (catId === "cafe_drink") {
    const subTypes = Array.isArray(existingExtra.sub_types) ? existingExtra.sub_types : [];
    box.innerHTML = `
      <div class="dyn-box">
        <h3>☕ အစားအသောက်ဆိုင် (Coffee / Drink / Snack)</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <label class="chk-pill"><input type="checkbox" class="cafe-sub-chk" value="Coffee" ${subTypes.includes("Coffee") ? "checked" : ""} /> ☕ Coffee</label>
          <label class="chk-pill"><input type="checkbox" class="cafe-sub-chk" value="Drink" ${subTypes.includes("Drink") ? "checked" : ""} /> 🧋 Drink</label>
          <label class="chk-pill"><input type="checkbox" class="cafe-sub-chk" value="Snack" ${subTypes.includes("Snack") ? "checked" : ""} /> 🍿 Snack</label>
          <label class="chk-pill"><input type="checkbox" id="ext_cafe_delivery" ${existingExtra.has_delivery ? "checked" : ""} /> 🛵 Delivery ရှိသည်</label>
        </div>
        <div class="dyn-row" style="margin-bottom:10px;">
          <input type="text" id="ext_cafe_hours" placeholder="🕒 ဆိုင်ဖွင့်ချိန် - ပိတ်ချိန်" value="${esc(existingExtra.hours || "")}" />
        </div>
        <label><b>🍹 သောက်ကောင်းသည့် Drinks များနှင့် ဈေးနှုန်း</b></label>
        <div id="cafeDrinksContainer"></div>
        <button type="button" class="btn-mini" id="addCafeDrinkBtn" style="margin-bottom:10px;">➕ Drink ထပ်တိုးရန်</button>

        <label style="display:block;"><b>🍰 စားကောင်းသည့် အစားအစာ / မုန့် နှင့် ဈေးနှုန်း</b></label>
        <div id="cafeFoodsContainer"></div>
        <button type="button" class="btn-mini" id="addCafeFoodBtn">➕ အစားအစာ / မုန့် ထပ်တိုးရန်</button>
      </div>
    `;
    const addDrink = (d = {}) =>
      addRepeaterRow(
        "cafeDrinksContainer",
        `
        <div class="dyn-row">
          <input type="text" class="drink-name" placeholder="Coffee / Drink အမည်" value="${esc(d.name || "")}" />
          <input type="text" class="drink-price" placeholder="ဈေးနှုန်း (ကျပ်)" value="${esc(d.price || "")}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
      `
      );
    const addFood = (f = {}) =>
      addRepeaterRow(
        "cafeFoodsContainer",
        `
        <div class="dyn-row">
          <input type="text" class="menu-name" placeholder="အစားအစာ / မုန့် အမည်" value="${esc(f.name || "")}" />
          <input type="text" class="menu-price" placeholder="ဈေးနှုန်း (ကျပ်)" value="${esc(f.price || "")}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
      `
      );
    (existingExtra.drinks?.length ? existingExtra.drinks : [{}]).forEach(addDrink);
    (existingExtra.foods?.length ? existingExtra.foods : [{}]).forEach(addFood);
    document.getElementById("addCafeDrinkBtn").onclick = () => addDrink({});
    document.getElementById("addCafeFoodBtn").onclick = () => addFood({});
    return;
  }

  // 6. Jobs
  if (catId === "jobs") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>💼 အလုပ်အကိုင် ခေါ်ယူမှု အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_job_type" placeholder="အလုပ်အမျိုးအစား (ဥပမာ - Full-time / Part-time / အရောင်းဝန်ထမ်း)" value="${esc(existingExtra.job_type || "")}" />
          <input type="text" id="ext_job_hours" placeholder="🕒 အလုပ်ချိန် & ပိတ်ရက် (ဥပမာ - 9:00 AM - 5:00 PM / တနင်္ဂနွေပိတ်)" value="${esc(existingExtra.work_hours || "")}" />
        </div>
        <label><b>📋 ခေါ်ယူသည့် ရာထူးနှင့် လစာနှုန်းထားများ</b></label>
        <div id="jobPositionsContainer"></div>
        <button type="button" class="btn-mini" id="addJobPosBtn" style="margin-bottom:10px;">➕ ရာထူး ထပ်တိုးရန်</button>

        <label style="display:block;"><b>🎯 ကျွမ်းကျင်ရမည့် Skills များ</b></label>
        <div id="jobSkillsContainer"></div>
        <button type="button" class="btn-mini" id="addJobSkillBtn">➕ Skill ထပ်တိုးရန်</button>
      </div>
    `;
    const addPos = (p = {}) =>
      addRepeaterRow(
        "jobPositionsContainer",
        `
        <div class="dyn-row">
          <input type="text" class="job-role" placeholder="ရာထူးအမည် (ဥပမာ - Cashier / Accountant)" value="${esc(p.role || "")}" />
          <input type="text" class="job-salary" placeholder="💰 လစာ (ဥပမာ - ၂၅၀,၀၀၀ - ၃၅၀,၀၀၀ ကျပ်)" value="${esc(p.salary || "")}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
      `
      );
    const addSkill = (s = "") =>
      addRepeaterRow(
        "jobSkillsContainer",
        `
        <div class="dyn-row">
          <input type="text" class="job-skill" placeholder="လိုအပ်သည့် Skill (ဥပမာ - Computer အခြေခံ / ဆက်ဆံရေးကောင်းမွန်)" value="${esc(s)}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
      `
      );
    (existingExtra.positions?.length ? existingExtra.positions : [{}]).forEach(addPos);
    (existingExtra.skills?.length ? existingExtra.skills : [""]).forEach(addSkill);
    document.getElementById("addJobPosBtn").onclick = () => addPos({});
    document.getElementById("addJobSkillBtn").onclick = () => addSkill("");
    return;
  }

  // 7. Real Estate (Sale vs Rent)
  if (catId === "realestate") {
    const mode = existingExtra.re_mode || "sale";
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🏠 အိမ်ခြံမြေ အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:10px;">
          <label><b>အမျိုးအစား ရွေးပါ:</b></label>
          <select id="ext_re_mode">
            <option value="sale" ${mode === "sale" ? "selected" : ""}>🏷️ အိမ်ခြံမြေ အရောင်း</option>
            <option value="rent" ${mode === "rent" ? "selected" : ""}>🔑 အိမ် / အခန်း အငှား</option>
          </select>
        </div>

        <div id="reSaleSection" style="display:${mode === "sale" ? "block" : "none"};">
          <div class="dyn-row">
            <input type="text" id="ext_re_sale_price" placeholder="💰 ရောင်းဈေး (ဥပမာ - သိန်း ၁,၅၀၀)" value="${esc(existingExtra.sale_price || "")}" />
            <input type="text" id="ext_re_sale_size" placeholder="📐 အလျား × အနံ ပေအကျယ် (ဥပမာ - ၄၀ × ၆၀ ပေ)" value="${esc(existingExtra.sale_size || "")}" />
          </div>
          <div class="dyn-row">
            <input type="text" id="ext_re_house_type" placeholder="🏡 အိမ်ပါလျှင် အိမ်အမျိုးအစား (ဥပမာ - ၂ ထပ် RC / ပျဉ်ထောင် / မြေသီးသန့်)" value="${esc(existingExtra.house_type || "")}" />
            <input type="text" id="ext_re_land_doc" placeholder="📄 မြေအမျိုးအစား (ဥပမာ - ဂရန်မြေ / ဘိုးဘွားပိုင်)" value="${esc(existingExtra.land_doc || "")}" />
          </div>
          <div class="dyn-row">
            <label class="chk-pill"><input type="checkbox" id="ext_re_water" ${existingExtra.has_water ? "checked" : ""} /> 🚰 ရေ ပါသည်</label>
            <label class="chk-pill"><input type="checkbox" id="ext_re_electric" ${existingExtra.has_electric ? "checked" : ""} /> ⚡ မီး ပါသည်</label>
          </div>
        </div>

        <div id="reRentSection" style="display:${mode === "rent" ? "block" : "none"};">
          <div class="dyn-row">
            <input type="text" id="ext_re_rent_price" placeholder="💰 တစ်လငှားရမ်းခ (ဥပမာ - ၁၅၀,၀၀၀ ကျပ်)" value="${esc(existingExtra.rent_price || "")}" />
            <input type="text" id="ext_re_rent_size" placeholder="📐 အလျား × အနံ ပေအကျယ်" value="${esc(existingExtra.rent_size || "")}" />
          </div>
          <div class="dyn-row">
            <input type="text" id="ext_re_max_family" placeholder="👨‍👩‍👧‍👦 အများဆုံး လက်ခံမည့် မိသားစုဦးရေ (ဥပမာ - ၄ ဦး)" value="${esc(existingExtra.max_family || "")}" />
            <select id="ext_re_bath_type">
              <option value="သီးသန့်သုံး" ${existingExtra.bath_type === "သီးသန့်သုံး" ? "selected" : ""}>🚿 ရေချိုးခန်း/အိမ်သာ သီးသန့်သုံး</option>
              <option value="မျှသုံး" ${existingExtra.bath_type === "မျှသုံး" ? "selected" : ""}>🚿 ရေချိုးခန်း/အိမ်သာ မျှသုံး</option>
            </select>
          </div>
        </div>

        <div id="reExtraContainer" style="margin-top:8px;"></div>
        <button type="button" class="btn-mini" id="addReExtraBtn">➕ အပိုအချက်အလက် ထပ်တိုးရန်</button>
      </div>
    `;
    document.getElementById("ext_re_mode").onchange = (e) => {
      document.getElementById("reSaleSection").style.display = e.target.value === "sale" ? "block" : "none";
      document.getElementById("reRentSection").style.display = e.target.value === "rent" ? "block" : "none";
    };
    const addExtra = (txt = "") =>
      addRepeaterRow(
        "reExtraContainer",
        `
        <div class="dyn-row">
          <input type="text" class="re-extra-item" placeholder="အပိုအချက်အလက် (ဥပမာ - ကားလမ်းမေးတင် / စပေါ်မလို)" value="${esc(txt)}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
      `
      );
    (existingExtra.extra_notes || []).forEach(addExtra);
    document.getElementById("addReExtraBtn").onclick = () => addExtra("");
    return;
  }

  // 8. Owai (Three-wheeler)
  if (catId === "owai") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🛺 အိုးဝေ ခရီးစဉ်နှင့် စောင့်ဆိုင်းခ နှုန်းထားများ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_owai_wait" placeholder="⏱️ စောင့်ဆိုင်းခ (ဥပမာ - ၁၅ မိနစ် အခမဲ့၊ နောက်ပိုင်း ၁ နာရီ ၂,၀၀၀ ကျပ်)" value="${esc(existingExtra.waiting_fee || "")}" />
          <label class="chk-pill"><input type="checkbox" id="ext_owai_night" ${existingExtra.night_available ? "checked" : ""} /> 🌙 ညဘက် / အရေးပေါ် ခေါ်ဆိုနိုင်သည်</label>
        </div>
        <div id="owaiRatesContainer"></div>
        <button type="button" class="btn-mini" id="addOwaiRateBtn">➕ Kilo / ခရီးစဉ် ဈေးနှုန်း ထပ်တိုးရန်</button>
      </div>
    `;
    const addRate = (rt = {}) =>
      addRepeaterRow(
        "owaiRatesContainer",
        `
        <div class="dyn-row">
          <input type="text" class="ow-kilo" placeholder="အကွာအဝေး / နေရာ (ဥပမာ - ၁ Kilo အတွင်း / မြို့တွင်း)" value="${esc(rt.distance || "")}" />
          <input type="text" class="ow-price" placeholder="💰 ဈေးနှုန်း (ဥပမာ - ၁,၅၀၀ ကျပ်)" value="${esc(rt.price || "")}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
      `
      );
    (existingExtra.rates?.length ? existingExtra.rates : [{}]).forEach(addRate);
    document.getElementById("addOwaiRateBtn").onclick = () => addRate({});
    return;
  }

  // 9. Story / Magazine Builder (News, Events, Pagoda, Attraction, History)
  if (STORY_CATS.has(catId)) {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>📖 စာတစ်ပိုဒ် ၊ ပုံတစ်ပုံ အလှည့်ကျ ဖော်ပြရန် (Story Builder)</h3>
        <p style="font-size:0.82rem; color:#475569; margin:0 0 8px;">
          စာတစ်ပိုဒ် ရေးပြီး အောက်တွင် ၎င်းစာပိုဒ်နှင့် သက်ဆိုင်သည့် ပုံတစ်ပုံ တင်နိုင်ပါသည်။ (➕ ခလုတ်နှိပ်ပြီး အပိုဒ်အများအပြား ထပ်တိုးနိုင်ပါသည်)
        </p>
        <div id="storyBlocksContainer"></div>
        <button type="button" class="btn-mini" id="addStoryBlockBtn">➕ စာပိုဒ် + ပုံ အသစ် ထပ်တိုးရန်</button>
      </div>
    `;
    const addBlock = (blk = {}) => {
      const row = addRepeaterRow(
        "storyBlocksContainer",
        `
        <div class="dyn-row" style="justify-content:space-between;">
          <b>📝 စာပိုဒ်နှင့် ပုံ</b>
          <button type="button" class="btn-del-mini" data-remove-group>✕ ဤအပိုဒ်ဖျက်မည်</button>
        </div>
        <textarea class="story-text" rows="3" placeholder="စာပိုဒ် ရေးသားရန်...">${esc(blk.text || "")}</textarea>
        <div class="dyn-row" style="margin-top:6px;">
          <input type="file" class="story-file" accept="image/*" />
          <input type="url" class="story-img-url" placeholder="ပုံ Image URL (သို့မဟုတ် ဘေးမှ ဖိုင်ရွေးတင်ပါ)" value="${esc(blk.image_url || "")}" />
        </div>
      `
      );
      return row;
    };
    (existingExtra.story_blocks?.length ? existingExtra.story_blocks : [{}]).forEach(addBlock);
    document.getElementById("addStoryBlockBtn").onclick = () => addBlock({});
    return;
  }

  // 10. Shops
  if (catId === "shop_dir") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🏪 ဆိုင် အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_shop_type" placeholder="ဆိုင်အမျိုးအစား (ဥပမာ - လူသုံးကုန် / အလှအပ / ဆေးဝါး / မုန့်)" value="${esc(existingExtra.shop_type || "")}" />
          <input type="text" id="ext_shop_hours" placeholder="🕒 ဖွင့်ချိန် - ပိတ်ချိန်" value="${esc(existingExtra.hours || "")}" />
          <input type="text" id="ext_shop_off" placeholder="🚫 ပိတ်ရက် (ဥပမာ - လပြည့်/လကွယ်)" value="${esc(existingExtra.off_days || "")}" />
        </div>
        <div id="shopItemsContainer"></div>
        <button type="button" class="btn-mini" id="addShopItemBtn">➕ ရောင်းချသည့် ပစ္စည်းအမျိုးအစား ထပ်တိုးရန်</button>
      </div>
    `;
    const addItem = (txt = "") =>
      addRepeaterRow(
        "shopItemsContainer",
        `
        <div class="dyn-row">
          <input type="text" class="shop-item-txt" placeholder="အဓိက ရောင်းချသည့် ပစ္စည်း" value="${esc(txt)}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
      `
      );
    (existingExtra.items?.length ? existingExtra.items : [""]).forEach(addItem);
    document.getElementById("addShopItemBtn").onclick = () => addItem("");
    return;
  }

  // 11. Banks & 12. Government Offices & Custom Categories
  box.innerHTML = `
    <div class="dyn-box">
      <h3>${catId === "bank" ? "🏦 Bank ဝန်ဆောင်မှုနှင့် အချိန်ဇယား" : catId === "gov_office" ? "🏛️ အစိုးရရုံး အချိန်ဇယားနှင့် ဌာနများ" : "📋 အသေးစိတ် အချက်အလက်များ"}</h3>
      <div class="dyn-row" style="margin-bottom:8px;">
        <input type="text" id="ext_org_hours" placeholder="🕒 ဖွင့်ချိန် - ပိတ်ချိန် (ဥပမာ - မနက် 9:30 မှ ညနေ 3:00 ထိ)" value="${esc(existingExtra.hours || "")}" />
        <input type="text" id="ext_org_off" placeholder="🚫 ပိတ်ရက် (ဥပမာ - စနေ၊ တနင်္ဂနွေနှင့် အစိုးရရုံးပိတ်ရက်များ)" value="${esc(existingExtra.off_days || "")}" />
        ${catId === "bank" ? `<label class="chk-pill"><input type="checkbox" id="ext_bank_atm" ${existingExtra.has_atm ? "checked" : ""} /> 💳 ၂၄ နာရီ ATM ရှိသည်</label>` : ""}
      </div>
      <div id="orgServicesContainer"></div>
      <button type="button" class="btn-mini" id="addOrgServiceBtn">➕ ဝန်ဆောင်မှု / အချက်အလက် ထပ်တိုးရန်</button>
    </div>
  `;
  const addSrv = (txt = "") =>
    addRepeaterRow(
      "orgServicesContainer",
      `
      <div class="dyn-row">
        <input type="text" class="org-srv-txt" placeholder="ဝန်ဆောင်မှု / အချက်အလက်" value="${esc(txt)}" />
        <button type="button" class="btn-del-mini" data-remove-group>✕</button>
      </div>
    `
    );
  (existingExtra.services?.length ? existingExtra.services : [""]).forEach(addSrv);
  document.getElementById("addOrgServiceBtn").onclick = () => addSrv("");
}

document.getElementById("lCategory")?.addEventListener("change", (e) => {
  renderDynamicCategoryForm(e.target.value, {});
});

async function collectDynamicExtraData(catId) {
  if (catId === "ambulance") {
    return { service_type: document.getElementById("ext_amb_service")?.value.trim() || "" };
  }

  if (catId === "hospital") {
    const doctors = [...document.querySelectorAll("#doctorsContainer .dyn-group")]
      .map((g) => ({
        name: g.querySelector(".doc-name")?.value.trim() || "",
        morning: g.querySelector(".doc-morning")?.value.trim() || "",
        evening: g.querySelector(".doc-evening")?.value.trim() || "",
        off_days: g.querySelector(".doc-off")?.value.trim() || ""
      }))
      .filter((d) => d.name || d.morning || d.evening);
    return {
      emergency_24h: !!document.getElementById("ext_hosp_24h")?.checked,
      has_lab: !!document.getElementById("ext_hosp_lab")?.checked,
      doctors
    };
  }

  if (catId === "bus") {
    const routes = [...document.querySelectorAll("#busRoutesContainer .dyn-group")]
      .map((g) => ({
        route: g.querySelector(".br-route")?.value.trim() || "",
        price: g.querySelector(".br-price")?.value.trim() || "",
        times: g.querySelector(".br-times")?.value.trim() || "",
        daily_count: g.querySelector(".br-count")?.value.trim() || ""
      }))
      .filter((r) => r.route || r.price || r.times);
    return {
      bus_type: document.getElementById("ext_bus_type")?.value.trim() || "",
      has_parcel: !!document.getElementById("ext_bus_parcel")?.checked,
      routes
    };
  }

  if (catId === "restaurant") {
    const foods = [...document.querySelectorAll("#restFoodsContainer .dyn-group")]
      .map((g) => ({ name: g.querySelector(".menu-name")?.value.trim() || "", price: g.querySelector(".menu-price")?.value.trim() || "" }))
      .filter((x) => x.name);
    const drinks = [...document.querySelectorAll("#restDrinksContainer .dyn-group")]
      .map((g) => ({ name: g.querySelector(".drink-name")?.value.trim() || "", price: g.querySelector(".drink-price")?.value.trim() || "" }))
      .filter((x) => x.name);
    return {
      hours: document.getElementById("ext_rest_hours")?.value.trim() || "",
      unplugged_schedule: document.getElementById("ext_rest_unplugged_info")?.value.trim() || "",
      has_bar: !!document.getElementById("ext_rest_bar")?.checked,
      has_unplugged: !!document.getElementById("ext_rest_unplugged")?.checked,
      has_private_room: !!document.getElementById("ext_rest_private")?.checked,
      has_delivery: !!document.getElementById("ext_rest_delivery")?.checked,
      foods,
      drinks
    };
  }

  if (catId === "hotel") {
    const rooms = [...document.querySelectorAll("#hotelRoomsContainer .dyn-group")]
      .map((g) => ({
        type: g.querySelector(".rm-type")?.value.trim() || "",
        price_no_pool: g.querySelector(".rm-price-nopool")?.value.trim() || "",
        price_with_pool: g.querySelector(".rm-price-pool")?.value.trim() || ""
      }))
      .filter((x) => x.type || x.price_no_pool || x.price_with_pool);
    const foods = [...document.querySelectorAll("#hotelFoodsContainer .dyn-group")]
      .map((g) => ({ name: g.querySelector(".menu-name")?.value.trim() || "", price: g.querySelector(".menu-price")?.value.trim() || "" }))
      .filter((x) => x.name);
    const drinks = [...document.querySelectorAll("#hotelDrinksContainer .dyn-group")]
      .map((g) => ({ name: g.querySelector(".drink-name")?.value.trim() || "", price: g.querySelector(".drink-price")?.value.trim() || "" }))
      .filter((x) => x.name);
    return {
      checkin_out: document.getElementById("ext_hotel_checkin")?.value.trim() || "",
      unplugged_schedule: document.getElementById("ext_hotel_unplugged_info")?.value.trim() || "",
      has_pool: !!document.getElementById("ext_hotel_pool")?.checked,
      has_bar: !!document.getElementById("ext_hotel_bar")?.checked,
      has_unplugged: !!document.getElementById("ext_hotel_unplugged")?.checked,
      has_parking: !!document.getElementById("ext_hotel_parking")?.checked,
      has_ev: !!document.getElementById("ext_hotel_ev")?.checked,
      has_breakfast: !!document.getElementById("ext_hotel_breakfast")?.checked,
      rooms,
      foods,
      drinks
    };
  }

  if (catId === "cafe_drink") {
    const sub_types = [...document.querySelectorAll(".cafe-sub-chk:checked")].map((c) => c.value);
    const drinks = [...document.querySelectorAll("#cafeDrinksContainer .dyn-group")]
      .map((g) => ({ name: g.querySelector(".drink-name")?.value.trim() || "", price: g.querySelector(".drink-price")?.value.trim() || "" }))
      .filter((x) => x.name);
    const foods = [...document.querySelectorAll("#cafeFoodsContainer .dyn-group")]
      .map((g) => ({ name: g.querySelector(".menu-name")?.value.trim() || "", price: g.querySelector(".menu-price")?.value.trim() || "" }))
      .filter((x) => x.name);
    return {
      sub_types,
      has_delivery: !!document.getElementById("ext_cafe_delivery")?.checked,
      hours: document.getElementById("ext_cafe_hours")?.value.trim() || "",
      drinks,
      foods
    };
  }

  if (catId === "jobs") {
    const positions = [...document.querySelectorAll("#jobPositionsContainer .dyn-group")]
      .map((g) => ({ role: g.querySelector(".job-role")?.value.trim() || "", salary: g.querySelector(".job-salary")?.value.trim() || "" }))
      .filter((x) => x.role);
    const skills = [...document.querySelectorAll("#jobSkillsContainer .job-skill")]
      .map((i) => i.value.trim())
      .filter(Boolean);
    return {
      job_type: document.getElementById("ext_job_type")?.value.trim() || "",
      work_hours: document.getElementById("ext_job_hours")?.value.trim() || "",
      positions,
      skills
    };
  }

  if (catId === "realestate") {
    const extra_notes = [...document.querySelectorAll("#reExtraContainer .re-extra-item")]
      .map((i) => i.value.trim())
      .filter(Boolean);
    return {
      re_mode: document.getElementById("ext_re_mode")?.value || "sale",
      sale_price: document.getElementById("ext_re_sale_price")?.value.trim() || "",
      sale_size: document.getElementById("ext_re_sale_size")?.value.trim() || "",
      house_type: document.getElementById("ext_re_house_type")?.value.trim() || "",
      land_doc: document.getElementById("ext_re_land_doc")?.value.trim() || "",
      has_water: !!document.getElementById("ext_re_water")?.checked,
      has_electric: !!document.getElementById("ext_re_electric")?.checked,
      rent_price: document.getElementById("ext_re_rent_price")?.value.trim() || "",
      rent_size: document.getElementById("ext_re_rent_size")?.value.trim() || "",
      max_family: document.getElementById("ext_re_max_family")?.value.trim() || "",
      bath_type: document.getElementById("ext_re_bath_type")?.value || "သီးသန့်သုံး",
      extra_notes
    };
  }

  if (catId === "owai") {
    const rates = [...document.querySelectorAll("#owaiRatesContainer .dyn-group")]
      .map((g) => ({ distance: g.querySelector(".ow-kilo")?.value.trim() || "", price: g.querySelector(".ow-price")?.value.trim() || "" }))
      .filter((x) => x.distance || x.price);
    return {
      waiting_fee: document.getElementById("ext_owai_wait")?.value.trim() || "",
      night_available: !!document.getElementById("ext_owai_night")?.checked,
      rates
    };
  }

  if (STORY_CATS.has(catId)) {
    const groups = [...document.querySelectorAll("#storyBlocksContainer .dyn-group")];
    const story_blocks = [];
    for (const g of groups) {
      const text = g.querySelector(".story-text")?.value.trim() || "";
      let image_url = g.querySelector(".story-img-url")?.value.trim() || "";
      const fileInp = g.querySelector(".story-file");
      if (fileInp && fileInp.files && fileInp.files[0]) {
        image_url = await uploadToImgBB(fileInp.files[0]);
      }
      if (text || image_url) {
        story_blocks.push({ text, image_url });
      }
    }
    return { story_blocks };
  }

  if (catId === "shop_dir") {
    const items = [...document.querySelectorAll("#shopItemsContainer .shop-item-txt")]
      .map((i) => i.value.trim())
      .filter(Boolean);
    return {
      shop_type: document.getElementById("ext_shop_type")?.value.trim() || "",
      hours: document.getElementById("ext_shop_hours")?.value.trim() || "",
      off_days: document.getElementById("ext_shop_off")?.value.trim() || "",
      items
    };
  }

  const services = [...document.querySelectorAll("#orgServicesContainer .org-srv-txt")]
    .map((i) => i.value.trim())
    .filter(Boolean);
  return {
    hours: document.getElementById("ext_org_hours")?.value.trim() || "",
    off_days: document.getElementById("ext_org_off")?.value.trim() || "",
    has_atm: !!document.getElementById("ext_bank_atm")?.checked,
    services
  };
}

// ==========================================
// 1. LISTINGS CRUD + SEARCH & FILTER
// ==========================================
let listingsCache = {};

function renderAdminListingsTable() {
  const wrap = document.getElementById("listingsTable");
  if (!wrap) return;

  const q = (document.getElementById("adminListingSearch")?.value || "").trim().toLowerCase();
  const cityFilter = document.getElementById("adminListingCityFilter")?.value || "all";
  const catFilter = document.getElementById("adminListingCatFilter")?.value || "all";

  const entries = Object.entries(listingsCache)
    .filter(([_id, item]) => {
      if (!item) return false;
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

  wrap.innerHTML =
    entries
      .map(([id, item]) => {
        const isHidden = !!item.is_hidden;
        const itemCity = item.city || "ဟင်္သာတ";
        return `
          <div class="item-row" style="${isHidden ? "opacity:0.65; background:#FEF2F2;" : ""}">
            <div class="row-left">
              <img src="${item.image_url || "/assets/logo.png"}" />
              <div>
                <b>${esc(item.name_mm || "")}</b>
                <small style="background:#EFF6FF; color:#0F3D6E; padding:1px 7px; border-radius:999px; font-weight:600;">🏙️ ${esc(itemCity)}</small>
                <small>(${esc(getCatLabel(item.category))})</small>
                ${isHidden ? `<span style="background:#FEE2E2; color:#B91C1C; padding:2px 7px; border-radius:999px; font-size:0.75rem; font-weight:700; margin-left:4px;">🙈 ဖျောက်ထားသည်</span>` : ""}
                <br>
                <small>${esc(item.phone || "")} • ${esc(item.address || "")}</small>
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
      })
      .join("") || "<p>ရှာဖွေမှုနှင့် ကိုက်ညီသော စာရင်းမရှိပါ။</p>";

  wrap.querySelectorAll("[data-toggle-hide]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.toggleHide;
      const cur = !!listingsCache[id]?.is_hidden;
      await update(ref(db, `listings/${id}`), { is_hidden: !cur });
    };
  });
  wrap.querySelectorAll("[data-del]").forEach((b) => {
    b.onclick = () => {
      if (confirm("ဖျက်မှာသေချာပါသလား?")) remove(ref(db, `listings/${b.dataset.del}`));
    };
  });
  wrap.querySelectorAll("[data-edit]").forEach((b) => {
    b.onclick = () => startEditListing(b.dataset.edit);
  });
}

onValue(ref(db, "listings"), (snap) => {
  listingsCache = snap.val() || {};
  renderAdminListingsTable();
});

document.getElementById("adminListingSearch")?.addEventListener("input", renderAdminListingsTable);
document.getElementById("adminListingCityFilter")?.addEventListener("change", renderAdminListingsTable);
document.getElementById("adminListingCatFilter")?.addEventListener("change", renderAdminListingsTable);

function startEditListing(id) {
  const item = listingsCache[id];
  if (!item) return;
  document.getElementById("editListingId").value = id;
  document.getElementById("listingFormTitle").textContent = "လိပ်စာ ပြင်ဆင်ရန်";
  document.getElementById("lCity").value = item.city || "ဟင်္သာတ";
  document.getElementById("lModule").value = item.module || "directory";
  renderCategoryUI(item.category || "ambulance");
  renderDynamicCategoryForm(item.category || "ambulance", item.extra || {});
  document.getElementById("lNameMm").value = item.name_mm || "";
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
  document.getElementById("cancelEditBtn").style.display = "inline-block";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetListingForm() {
  const prevCity = document.getElementById("lCity")?.value || "ဟင်္သာတ";
  const prevCat = document.getElementById("lCategory")?.value || "ambulance";
  document.getElementById("listingForm").reset();
  document.getElementById("editListingId").value = "";
  document.getElementById("lCity").value = prevCity;
  document.getElementById("lCategory").value = prevCat;
  document.getElementById("listingFormTitle").textContent = "လိပ်စာ / သတင်း / နေရာ အသစ်ထည့်ရန်";
  document.getElementById("cancelEditBtn").style.display = "none";
  setPhoneRows("");
  renderDynamicCategoryForm(prevCat, {});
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
    alert("အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ!");
  } catch (err) {
    alert("အမှားဖြစ်ပွားပါသည်: " + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "သိမ်းဆည်းမည်";
  }
};

// ==========================================
// 2. E-COMMERCE PRODUCTS CRUD + SEARCH
// ==========================================
let productsCache = {};

function renderAdminProductsTable() {
  const wrap = document.getElementById("productsTable");
  if (!wrap) return;
  const q = (document.getElementById("adminProductSearch")?.value || "").trim().toLowerCase();

  const entries = Object.entries(productsCache)
    .filter(([_id, p]) => {
      if (!p) return false;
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
        const cats = Array.isArray(p.categories) ? p.categories.join(", ") : p.category || "";
        return `
          <div class="item-row" style="${isHidden ? "opacity:0.65; background:#FEF2F2;" : ""}">
            <div class="row-left">
              <img src="${p.image_url || "/assets/logo.png"}" />
              <div>
                <b>${esc(p.name_mm)}</b> ${p.sku ? `<small>[${esc(p.sku)}]</small>` : ""} — ${Number(p.price).toLocaleString()} ကျပ်
                ${isHidden ? `<span style="background:#FEE2E2; color:#B91C1C; padding:2px 7px; border-radius:999px; font-size:0.75rem; font-weight:700;">🙈 ဖျောက်ထားသည်</span>` : ""}
                <br>
                <small>🏙️ ${esc(p.city || "ဟင်္သာတ")} • ${esc(cats)} • ${esc(p.shop_name || "")}</small>
              </div>
            </div>
            <div class="row-actions">
              <button class="btn ${isHidden ? "btn-success" : ""}" style="${!isHidden ? "background:#E2E8F0;" : ""}" data-toggle-phide="${id}">
                ${isHidden ? "👁️ ပြန်ပြ" : "🙈 ဖျောက်"}
              </button>
              <button class="btn btn-gold" data-editp="${id}">ပြင်</button>
              <button class="btn btn-danger" data-delp="${id}">ဖျက်</button>
            </div>
          </div>
        `;
      })
      .join("") || "<p>ပစ္စည်းမရှိသေးပါ။</p>";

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

onValue(ref(db, "products"), (snap) => {
  productsCache = snap.val() || {};
  renderAdminProductsTable();
});
document.getElementById("adminProductSearch")?.addEventListener("input", renderAdminProductsTable);

function startEditProduct(id) {
  const p = productsCache[id];
  if (!p) return;
  document.getElementById("editProductId").value = id;
  document.getElementById("productFormTitle").textContent = "🛒 ပစ္စည်းအချက်အလက် ပြင်ဆင်ရန်";
  document.getElementById("pCity").value = p.city || "ဟင်္သာတ";
  document.getElementById("pNameMm").value = p.name_mm || "";
  document.getElementById("pSku").value = p.sku || "";
  document.getElementById("pPrice").value = p.price || "";
  document.getElementById("pOriginalPrice").value = p.original_price || "";
  document.getElementById("pStockStatus").value = p.stock_status || "in_stock";
  document.getElementById("pShopName").value = p.shop_name || "";
  document.getElementById("pPhone").value = p.phone || "";
  document.getElementById("pImageUrl").value = p.image_url || "";
  document.getElementById("pGalleryUrls").value = Array.isArray(p.gallery) ? p.gallery.join(", ") : "";
  document.getElementById("pDesc").value = p.description || "";
  document.getElementById("pHidden").checked = !!p.is_hidden;
  const cats = Array.isArray(p.categories) ? p.categories : [p.category];
  document.querySelectorAll(".p-cat-check").forEach((chk) => {
    chk.checked = cats.includes(chk.value);
  });
  document.getElementById("cancelEditProductBtn").style.display = "inline-block";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetProductForm() {
  document.getElementById("productForm").reset();
  document.getElementById("editProductId").value = "";
  document.getElementById("productFormTitle").textContent = "🛒 ဈေးဝယ် ပစ္စည်းအသစ်တင်ရန် (E-commerce)";
  document.getElementById("cancelEditProductBtn").style.display = "none";
}
document.getElementById("cancelEditProductBtn")?.addEventListener("click", resetProductForm);

document.getElementById("productForm").onsubmit = async (e) => {
  e.preventDefault();
  const checkedCats = [...document.querySelectorAll(".p-cat-check:checked")].map((c) => c.value);
  const primaryCat = checkedCats[0] || "general";

  const file = document.getElementById("pImageFile").files[0];
  let imgUrl = document.getElementById("pImageUrl").value.trim();
  if (file) imgUrl = await uploadToImgBB(file);

  const gallery = (document.getElementById("pGalleryUrls")?.value || "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);

  const payload = {
    city: document.getElementById("pCity")?.value || "ဟင်္သာတ",
    name_mm: document.getElementById("pNameMm").value.trim(),
    sku: document.getElementById("pSku")?.value.trim() || "",
    shop_name: document.getElementById("pShopName").value.trim(),
    price: Number(document.getElementById("pPrice").value),
    original_price: Number(document.getElementById("pOriginalPrice")?.value || 0),
    stock_status: document.getElementById("pStockStatus")?.value || "in_stock",
    category: primaryCat,
    categories: checkedCats.length ? checkedCats : [primaryCat],
    phone: document.getElementById("pPhone").value.trim(),
    image_url: imgUrl,
    gallery,
    description: document.getElementById("pDesc").value.trim(),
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
  alert("ပစ္စည်း သိမ်းဆည်းပြီးပါပြီ!");
};

// ==========================================
// 3. E-COMMERCE ORDERS MANAGEMENT
// ==========================================
onValue(ref(db, "orders"), (snap) => {
  const wrap = document.getElementById("adminOrdersList");
  if (!wrap) return;
  const data = snap.val();
  if (!data) {
    wrap.innerHTML = "<p>မှာယူထားသော Order မရှိသေးပါ။</p>";
    return;
  }
  const entries = Object.entries(data).sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0));
  wrap.innerHTML = entries
    .map(([oid, o]) => {
      const itemsHtml = (o.items || [])
        .map((it) => `<li>${esc(it.name)} × ${it.qty} (${Number(it.price * it.qty).toLocaleString()} ကျပ်)</li>`)
        .join("");
      return `
        <div class="item-row" style="flex-direction:column; align-items:flex-start; gap:8px;">
          <div style="width:100%; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <div>
              <b>🧾 Order #${esc(oid.slice(-6).toUpperCase())}</b> — <span style="color:#0F3D6E; font-weight:700;">${Number(o.total || 0).toLocaleString()} ကျပ်</span>
              <small style="margin-left:8px; color:#64748B;">${o.ts ? new Date(o.ts).toLocaleString() : ""}</small>
            </div>
            <div style="display:flex; gap:6px; align-items:center;">
              <select data-order-status="${oid}" style="margin:0; padding:4px 8px;">
                <option value="pending" ${o.status === "pending" ? "selected" : ""}>🟡 အသစ် (Pending)</option>
                <option value="confirmed" ${o.status === "confirmed" ? "selected" : ""}>🔵 အတည်ပြုပြီး (Confirmed)</option>
                <option value="delivered" ${o.status === "delivered" ? "selected" : ""}>🟢 ပို့ဆောင်ပြီး (Delivered)</option>
                <option value="cancelled" ${o.status === "cancelled" ? "selected" : ""}>🔴 ပယ်ဖျက် (Cancelled)</option>
              </select>
              <button class="btn btn-danger" data-del-order="${oid}" style="padding:5px 10px;">ဖျက်</button>
            </div>
          </div>
          <div style="font-size:0.86rem; color:#334155;">
            👤 <b>ဝယ်သူ:</b> ${esc(o.customerName)} | 📞 <b>ဖုန်း:</b> ${esc(o.phone)} | 🏙️ <b>မြို့:</b> ${esc(o.city || "-")} | 📍 <b>လိပ်စာ:</b> ${esc(o.address)} | 💳 <b>ငွေချေမှု:</b> ${esc(o.paymentMethod || "COD")}
          </div>
          <ul style="margin:0; padding-left:18px; font-size:0.85rem;">${itemsHtml}</ul>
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

// ==========================================
// 4. BANNER, PAYWALL & EMERGENCY AMBULANCE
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
// 5. VOUCHER CODES
// ==========================================
onValue(ref(db, "vouchers"), (snap) => {
  const data = snap.val() || {};
  const wrap = document.getElementById("vouchersTable");
  wrap.innerHTML =
    Object.entries(data)
      .map(
        ([code, v]) => `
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
  `
      )
      .join("") || "<p>Code မရှိသေးပါ။</p>";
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
// 6. RATINGS VERIFICATION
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
  wrap.innerHTML =
    rows
      .map(
        (r) => `
      <div class="item-row" style="flex-direction:column; align-items:flex-start; gap:8px;">
        <div style="width:100%; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <div><b>${esc(r.placeName || r.placeId)}</b> — <span>${"⭐".repeat(Number(r.stars) || 0)}</span></div>
          <button class="btn btn-danger" data-delr-place="${r.placeId}" data-delr-id="${r.reviewId}">🗑️ ဖျက်မည်</button>
        </div>
        <div style="font-size:0.92rem;">💬 ${esc(r.comment || "")}</div>
        <div style="font-size:0.84rem; color:#475569;">
          👤 ${esc(r.name || "-")} | 📞 ${esc(r.phone || "-")} | 📍 ${esc(r.address || "-")}
        </div>
        ${
          r.proofUrl
            ? `<a href="${r.proofUrl}" target="_blank" style="color:var(--primary); font-weight:600; font-size:0.86rem;">📎 သက်သေပုံ ကြည့်ရန်</a>`
            : ""
        }
      </div>
    `
      )
      .join("") || "<p>Rating မရှိသေးပါ။</p>";

  wrap.querySelectorAll("[data-delr-place]").forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm("Rating ကို ဖျက်ပစ်မှာ သေချာပါသလား?")) return;
      await remove(ref(db, `ratings/${btn.dataset.delrPlace}/${btn.dataset.delrId}`));
    };
  });
});

// ==========================================
// 7. LIVE CHAT INBOX
// ==========================================
let selectedGuest = null;
let chatsCache = {};
onValue(ref(db, "chats"), (snap) => {
  chatsCache = snap.val() || {};
  const list = document.getElementById("chatUsersList");
  const ids = Object.keys(chatsCache)
    .filter((k) => k !== "_topics")
    .sort((a, b) => (chatsCache[b].lastUpdated || 0) - (chatsCache[a].lastUpdated || 0));
  list.innerHTML =
    ids
      .map((gid) => `<button class="chat-user-btn ${selectedGuest === gid ? "active" : ""}" data-gid="${gid}">👤 ${gid}</button>`)
      .join("") || "<p>Chat မရှိသေးပါ။</p>";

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
    <div style="margin-bottom:8px; text-align:${m.sender === "admin" ? "right" : "left"};">
      <span style="display:inline-block; padding:7px 11px; border-radius:10px; background:${m.sender === "admin" ? "#0F3D6E" : "#E2E8F0"}; color:${m.sender === "admin" ? "#fff" : "#000"};">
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
  await push(ref(db, `chats/${selectedGuest}/messages`), {
    sender: "admin",
    text,
    ts: Date.now()
  });
};