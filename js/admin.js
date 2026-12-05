import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase, ref, onValue, push, set, update, remove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig, IMGBB_API_KEY } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

// ==========================================
// AUTH & NAVIGATION (STICKY BOTTOM NAV + DRAWERS)
// ==========================================
let activeTabId = "tab-listings";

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

document.getElementById("openNewListingBtn")?.addEventListener("click", () => openListingDrawer(false));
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
// SUB-CATEGORIES MANAGEMENT (CAFE & SHOPS)
// ==========================================
const DEFAULT_SUBCATEGORIES = {
  cafe_drink: ["☕ Coffee", "🧋 Drink", "🍿 Snack"],
  shop_dir: ["💄 အလှကုန်", "🧴 လူသုံးကုန်", "📱 Phone", "👗 အဝတ်အထည်", "💊 ဆေးဆိုင်", "🎁 လက်ဆောင်/မုန့်"]
};

let subCategoriesMap = {
  cafe_drink: [...DEFAULT_SUBCATEGORIES.cafe_drink],
  shop_dir: [...DEFAULT_SUBCATEGORIES.shop_dir]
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
    shop_dir: Array.isArray(val.shop_dir) && val.shop_dir.length ? val.shop_dir : [...DEFAULT_SUBCATEGORIES.shop_dir]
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

  // In-place inline edit (no browser prompt / no new page)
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
          renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: getCheckedList() });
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
        renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: nextChecked });
      };

      pill.querySelector(".inline-sub-save").onclick = commitEdit;
      pill.querySelector(".inline-sub-cancel").onclick = () => {
        const restored = getCheckedList();
        if (wasChecked && !restored.includes(oldVal)) restored.push(oldVal);
        renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: restored });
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

  // Inline delete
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
      renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: nextChecked });
    });
  });

  // In-place inline add new sub-category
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
          renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: getCheckedList() });
          return;
        }
        const checkedNow = getCheckedList();
        const curList = subCategoriesMap[targetKey] || [...(DEFAULT_SUBCATEGORIES[targetKey] || [])];
        if (!curList.includes(clean)) {
          const nextList = [...curList, clean];
          subCategoriesMap[targetKey] = nextList;
          await set(ref(db, `settings/subcategories/${targetKey}`), nextList);
        }
        renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: [...new Set([...checkedNow, clean])] });
      };

      creator.querySelector(".inline-new-sub-ok").onclick = commitNew;
      creator.querySelector(".inline-new-sub-no").onclick = () => {
        renderDynamicCategoryForm(catId, { ...existingExtra, sub_types: getCheckedList() });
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

function renderDynamicCategoryForm(catId, existingExtra = {}) {
  const box = document.getElementById("dynamicCategoryFields");
  if (!box) return;

  const modSel = document.getElementById("lModule");
  if (modSel) {
    if (["jobs", "realestate", "news", "events"].includes(catId)) modSel.value = "community";
    else if (["pagoda", "attraction", "history"].includes(catId)) modSel.value = "guide";
    else modSel.value = "directory";
  }

  if (catId === "ambulance") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🚑 Ambulance အရေးပေါ် အချက်အလက်</h3>
        <div class="dyn-row">
          <input type="text" id="ext_amb_service" placeholder="ဝန်ဆောင်မှု (ဥပမာ - ၂၄ နာရီ အခမဲ့ လူနာတင်ယာဉ် / အောက်ဆီဂျင်)" value="${esc(existingExtra.service_type || "")}" />
        </div>
      </div>
    `;
    return;
  }

  if (catId === "hospital") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🏥 ဆေးရုံ / ဆေးခန်း အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <label class="chk-pill"><input type="checkbox" id="ext_hosp_24h" ${existingExtra.emergency_24h ? "checked" : ""} /> 🚨 ၂၄ နာရီ အရေးပေါ်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hosp_lab" ${existingExtra.has_lab ? "checked" : ""} /> 🧪 ဓာတ်ခွဲခန်း / X-Ray</label>
        </div>
        <div id="hospExtraContainer" style="margin-bottom:8px;"></div>
        <button type="button" class="btn-mini" id="addHospExtraBtn" style="margin-bottom:10px;">➕ အခြားဝန်ဆောင်မှု / အချက်အလက် ထပ်တိုးရန်</button>
        <div id="doctorsContainer"></div>
        <button type="button" class="btn-mini" id="addDoctorBtn">➕ ဆရာဝန် / ဆရာမ အချိန်ဇယား ထပ်တိုးရန်</button>
      </div>
    `;
    const addHospExtra = (txt = "") =>
      addRepeaterRow(
        "hospExtraContainer",
        `<div class="dyn-row"><input type="text" class="hosp-extra-item" placeholder="ဥပမာ - Ultrasound / ECG ရှိသည် / ဆေးဆိုင်တွဲလျက်ရှိသည်" value="${esc(txt)}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`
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
          <input type="text" class="doc-morning" placeholder="☀️ မနက်ပိုင်း ပြသချိန်" value="${esc(d.morning || "")}" />
          <input type="text" class="doc-evening" placeholder="🌙 ညနေပိုင်း ပြသချိန်" value="${esc(d.evening || "")}" />
          <input type="text" class="doc-off" placeholder="🚫 ပိတ်ရက်" value="${esc(d.off_days || "")}" />
        </div>
      `
      );
    (existingExtra.doctors?.length ? existingExtra.doctors : [{}]).forEach(addDoc);
    document.getElementById("addDoctorBtn").onclick = () => addDoc({});
    return;
  }

  if (catId === "bus") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🚌 ကားဂိတ် ခရီးစဉ်နှင့် ဈေးနှုန်းများ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <label class="chk-pill"><input type="checkbox" id="ext_bus_parcel" ${existingExtra.has_parcel ? "checked" : ""} /> 📦 ပါဆယ်တင်ပို့ပေးသည်</label>
        </div>
        <div id="busExtraContainer" style="margin-bottom:8px;"></div>
        <button type="button" class="btn-mini" id="addBusExtraBtn" style="margin-bottom:10px;">➕ အခြားဝန်ဆောင်မှု / အချက်အလက် ထပ်တိုးရန်</button>
        <div id="busRoutesContainer"></div>
        <button type="button" class="btn-mini" id="addBusRouteBtn">➕ ခရီးစဉ် / ကားလိုင်း ထပ်တိုးရန်</button>
      </div>
    `;
    const addBusExtra = (txt = "") =>
      addRepeaterRow(
        "busExtraContainer",
        `<div class="dyn-row"><input type="text" class="bus-extra-item" placeholder="ဥပမာ - အိမ်တိုင်ရာရောက် လာကြိုပေးသည် / Aircon ပါသည်" value="${esc(txt)}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`
      );
    (existingExtra.extra_notes || []).forEach(addBusExtra);
    document.getElementById("addBusExtraBtn").onclick = () => addBusExtra("");

    const addRoute = (r = {}) => {
      const rType = r.bus_type !== undefined ? r.bus_type : (existingExtra.bus_type || "");
      const rParcel = r.has_parcel !== undefined ? r.has_parcel : !!existingExtra.has_parcel;
      addRepeaterRow(
        "busRoutesContainer",
        `
        <div class="dyn-row">
          <input type="text" class="br-route" placeholder="ခရီးစဉ် (ဥပမာ - ဟင်္သာတ ⇄ ရန်ကုန်)" value="${esc(r.route || "")}" />
          <input type="text" class="br-price" placeholder="💰 လူ ၁ ဦး ဈေးနှုန်း" value="${esc(r.price || "")}" />
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
        <div class="dyn-row">
          <input type="text" class="br-times" placeholder="🕒 ကားထွက်ချိန်များ" value="${esc(r.times || "")}" />
          <input type="text" class="br-count" placeholder="🚐 တစ်နေ့ ထွက်သည့် အစီးရေ" value="${esc(r.daily_count || "")}" />
        </div>
        <div class="dyn-row">
          <input type="text" class="br-type" placeholder="🚌 ကားအမျိုးအစား (VIP / Express)" value="${esc(rType)}" />
          <label class="chk-pill"><input type="checkbox" class="br-parcel" ${rParcel ? "checked" : ""} /> 📦 ပါဆယ်တင်ပို့ပေးသည်</label>
        </div>
      `
      );
    };
    (existingExtra.routes?.length ? existingExtra.routes : [{}]).forEach(addRoute);
    document.getElementById("addBusRouteBtn").onclick = () => addRoute({});
    return;
  }

  if (catId === "restaurant") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🍜 စားသောက်ဆိုင် အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_rest_hours" placeholder="🕒 ဆိုင်ဖွင့်ချိန် - ပိတ်ချိန်" value="${esc(existingExtra.hours || "")}" />
          <input type="text" id="ext_rest_unplugged_info" placeholder="🎸 Unplugged ရှိသည့် နေ့/အချိန်" value="${esc(existingExtra.unplugged_schedule || "")}" />
        </div>
        <div class="dyn-row" style="margin-bottom:8px;">
          <label class="chk-pill"><input type="checkbox" id="ext_rest_bar" ${existingExtra.has_bar ? "checked" : ""} /> 🍸 Bar ပါသည်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_rest_unplugged" ${existingExtra.has_unplugged ? "checked" : ""} /> 🎸 Unplugged ပါသည်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_rest_private" ${existingExtra.has_private_room ? "checked" : ""} /> 🚪 VIP ခန်းပါသည်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_rest_delivery" ${existingExtra.has_delivery ? "checked" : ""} /> 🛵 Delivery</label>
        </div>
        <label><b>🍽️ စားကောင်းသည့် အစားအစာများနှင့် ဈေးနှုန်း</b></label>
        <div id="restFoodsContainer"></div>
        <button type="button" class="btn-mini" id="addRestFoodBtn" style="margin-bottom:8px;">➕ အစားအစာ ထပ်တိုးရန်</button>
        <label style="display:block;"><b>🍹 သောက်ကောင်းသည့် Drinks များနှင့် ဈေးနှုန်း</b></label>
        <div id="restDrinksContainer"></div>
        <button type="button" class="btn-mini" id="addRestDrinkBtn">➕ Drink ထပ်တိုးရန်</button>
      </div>
    `;
    const addFood = (f = {}) =>
      addRepeaterRow("restFoodsContainer", `<div class="dyn-row"><input type="text" class="menu-name" placeholder="အစားအစာ အမည်" value="${esc(f.name || "")}" /><input type="text" class="menu-price" placeholder="ဈေးနှုန်း (ကျပ်)" value="${esc(f.price || "")}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    const addDrink = (d = {}) =>
      addRepeaterRow("restDrinksContainer", `<div class="dyn-row"><input type="text" class="drink-name" placeholder="Drink အမည်" value="${esc(d.name || "")}" /><input type="text" class="drink-price" placeholder="ဈေးနှုန်း (ကျပ်)" value="${esc(d.price || "")}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    (existingExtra.foods?.length ? existingExtra.foods : [{}]).forEach(addFood);
    (existingExtra.drinks?.length ? existingExtra.drinks : [{}]).forEach(addDrink);
    document.getElementById("addRestFoodBtn").onclick = () => addFood({});
    document.getElementById("addRestDrinkBtn").onclick = () => addDrink({});
    return;
  }

  if (catId === "hotel") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🏨 Hotel / တည်းခိုခန်း အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_hotel_checkin" placeholder="🕒 Check-in / Check-out အချိန်" value="${esc(existingExtra.checkin_out || "")}" />
          <input type="text" id="ext_hotel_unplugged_info" placeholder="🎸 Unplugged ရှိသည့် နေ့/အချိန်" value="${esc(existingExtra.unplugged_schedule || "")}" />
        </div>
        <div class="dyn-row" style="margin-bottom:8px;">
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_pool" ${existingExtra.has_pool ? "checked" : ""} /> 🏊 ရေကူးကန်</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_bar" ${existingExtra.has_bar ? "checked" : ""} /> 🍸 Bar</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_unplugged" ${existingExtra.has_unplugged ? "checked" : ""} /> 🎸 Unplugged</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_parking" ${existingExtra.has_parking ? "checked" : ""} /> 🅿️ Car Parking</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_ev" ${existingExtra.has_ev ? "checked" : ""} /> ⚡ EV Charging</label>
          <label class="chk-pill"><input type="checkbox" id="ext_hotel_breakfast" ${existingExtra.has_breakfast ? "checked" : ""} /> 🍳 မနက်စာပါ</label>
        </div>
        <label><b>🛏️ အခန်းအမျိုးအစားနှင့် ဈေးနှုန်းများ</b></label>
        <div id="hotelRoomsContainer"></div>
        <button type="button" class="btn-mini" id="addHotelRoomBtn" style="margin-bottom:8px;">➕ အခန်းအမျိုးအစား ထပ်တိုးရန်</button>
        <label style="display:block;"><b>🍽️ အစားအစာ မီနူး</b></label>
        <div id="hotelFoodsContainer"></div>
        <button type="button" class="btn-mini" id="addHotelFoodBtn" style="margin-bottom:8px;">➕ အစားအစာ ထပ်တိုးရန်</button>
        <label style="display:block;"><b>🍹 Drinks မီနူး</b></label>
        <div id="hotelDrinksContainer"></div>
        <button type="button" class="btn-mini" id="addHotelDrinkBtn">➕ Drink ထပ်တိုးရန်</button>
      </div>
    `;
    const addRoom = (rm = {}) =>
      addRepeaterRow("hotelRoomsContainer", `<div class="dyn-row"><input type="text" class="rm-type" placeholder="အခန်း (၁ ဦး / ၂ ဦး / VIP)" value="${esc(rm.type || "")}" /><input type="text" class="rm-price-nopool" placeholder="ရေကူးကန် မပါ ဈေး" value="${esc(rm.price_no_pool || "")}" /><input type="text" class="rm-price-pool" placeholder="🏊 ရေကူးကန် အပါ ဈေး" value="${esc(rm.price_with_pool || "")}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    const addFood = (f = {}) =>
      addRepeaterRow("hotelFoodsContainer", `<div class="dyn-row"><input type="text" class="menu-name" placeholder="အစားအစာ အမည်" value="${esc(f.name || "")}" /><input type="text" class="menu-price" placeholder="ဈေးနှုန်း (ကျပ်)" value="${esc(f.price || "")}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    const addDrink = (d = {}) =>
      addRepeaterRow("hotelDrinksContainer", `<div class="dyn-row"><input type="text" class="drink-name" placeholder="Drink အမည်" value="${esc(d.name || "")}" /><input type="text" class="drink-price" placeholder="ဈေးနှုန်း (ကျပ်)" value="${esc(d.price || "")}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    (existingExtra.rooms?.length ? existingExtra.rooms : [{}]).forEach(addRoom);
    (existingExtra.foods?.length ? existingExtra.foods : [{}]).forEach(addFood);
    (existingExtra.drinks?.length ? existingExtra.drinks : [{}]).forEach(addDrink);
    document.getElementById("addHotelRoomBtn").onclick = () => addRoom({});
    document.getElementById("addHotelFoodBtn").onclick = () => addFood({});
    document.getElementById("addHotelDrinkBtn").onclick = () => addDrink({});
    return;
  }

  if (catId === "cafe_drink") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>☕ အစားအသောက်ဆိုင် အချက်အလက်များ</h3>
        <div id="cafeSubPillsWrap" class="dyn-row" style="margin-bottom:8px;"></div>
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
    renderModernSubCategoryPills({
      containerEl: document.getElementById("cafeSubPillsWrap"),
      targetKey: "cafe_drink",
      checkboxClass: "cafe-sub-chk",
      addBtnLabel: "➕ အမျိုးအစားသစ်",
      existingExtra,
      catId: "cafe_drink"
    });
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

  if (catId === "jobs") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>💼 အလုပ်အကိုင် ခေါ်ယူမှု အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_job_type" placeholder="အလုပ်အမျိုးအစား (Full-time / Part-time)" value="${esc(existingExtra.job_type || "")}" />
          <input type="text" id="ext_job_hours" placeholder="🕒 အလုပ်ချိန် & ပိတ်ရက်" value="${esc(existingExtra.work_hours || "")}" />
        </div>
        <label><b>📋 ခေါ်ယူသည့် ရာထူးနှင့် လစာနှုန်းထားများ</b></label>
        <div id="jobPositionsContainer"></div>
        <button type="button" class="btn-mini" id="addJobPosBtn" style="margin-bottom:8px;">➕ ရာထူး ထပ်တိုးရန်</button>
        <label style="display:block;"><b>🎯 ကျွမ်းကျင်ရမည့် Skills များ</b></label>
        <div id="jobSkillsContainer"></div>
        <button type="button" class="btn-mini" id="addJobSkillBtn">➕ Skill ထပ်တိုးရန်</button>
      </div>
    `;
    const addPos = (p = {}) =>
      addRepeaterRow("jobPositionsContainer", `<div class="dyn-row"><input type="text" class="job-role" placeholder="ရာထူးအမည်" value="${esc(p.role || "")}" /><input type="text" class="job-salary" placeholder="💰 လစာ" value="${esc(p.salary || "")}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    const addSkill = (s = "") =>
      addRepeaterRow("jobSkillsContainer", `<div class="dyn-row"><input type="text" class="job-skill" placeholder="လိုအပ်သည့် Skill" value="${esc(s)}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    (existingExtra.positions?.length ? existingExtra.positions : [{}]).forEach(addPos);
    (existingExtra.skills?.length ? existingExtra.skills : [""]).forEach(addSkill);
    document.getElementById("addJobPosBtn").onclick = () => addPos({});
    document.getElementById("addJobSkillBtn").onclick = () => addSkill("");
    return;
  }

  if (catId === "realestate") {
    const mode = existingExtra.re_mode || "sale";
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🏠 အိမ်ခြံမြေ အချက်အလက်များ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <select id="ext_re_mode">
            <option value="sale" ${mode === "sale" ? "selected" : ""}>🏷️ အိမ်ခြံမြေ အရောင်း</option>
            <option value="rent" ${mode === "rent" ? "selected" : ""}>🔑 အိမ် / အခန်း အငှား</option>
          </select>
        </div>
        <div id="reSaleSection" style="display:${mode === "sale" ? "block" : "none"};">
          <div class="dyn-row">
            <input type="text" id="ext_re_sale_price" placeholder="💰 ရောင်းဈေး" value="${esc(existingExtra.sale_price || "")}" />
            <input type="text" id="ext_re_sale_size" placeholder="📐 အလျား × အနံ ပေအကျယ်" value="${esc(existingExtra.sale_size || "")}" />
          </div>
          <div class="dyn-row">
            <input type="text" id="ext_re_house_type" placeholder="🏡 အိမ်အမျိုးအစား (RC / ပျဉ်ထောင်)" value="${esc(existingExtra.house_type || "")}" />
            <input type="text" id="ext_re_land_doc" placeholder="📄 မြေအမျိုးအစား (ဂရန် / ဘိုးဘွားပိုင်)" value="${esc(existingExtra.land_doc || "")}" />
          </div>
          <div class="dyn-row">
            <label class="chk-pill"><input type="checkbox" id="ext_re_water" ${existingExtra.has_water ? "checked" : ""} /> 🚰 ရေ ပါသည်</label>
            <label class="chk-pill"><input type="checkbox" id="ext_re_electric" ${existingExtra.has_electric ? "checked" : ""} /> ⚡ မီး ပါသည်</label>
          </div>
        </div>
        <div id="reRentSection" style="display:${mode === "rent" ? "block" : "none"};">
          <div class="dyn-row">
            <input type="text" id="ext_re_rent_price" placeholder="💰 တစ်လငှားရမ်းခ" value="${esc(existingExtra.rent_price || "")}" />
            <input type="text" id="ext_re_rent_size" placeholder="📐 အလျား × အနံ ပေအကျယ်" value="${esc(existingExtra.rent_size || "")}" />
          </div>
          <div class="dyn-row">
            <input type="text" id="ext_re_max_family" placeholder="👨‍👩‍👧‍👦 မိသားစုဦးရေ" value="${esc(existingExtra.max_family || "")}" />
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
      addRepeaterRow("reExtraContainer", `<div class="dyn-row"><input type="text" class="re-extra-item" placeholder="အပိုအချက်အလက်" value="${esc(txt)}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    (existingExtra.extra_notes || []).forEach(addExtra);
    document.getElementById("addReExtraBtn").onclick = () => addExtra("");
    return;
  }

  if (catId === "owai") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🛺 အိုးဝေ ခရီးစဉ်နှင့် စောင့်ဆိုင်းခ နှုန်းထားများ</h3>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_owai_wait" placeholder="⏱️ စောင့်ဆိုင်းခ (ဥပမာ - ၁၅ မိနစ် အခမဲ့)" value="${esc(existingExtra.waiting_fee || "")}" />
          <label class="chk-pill"><input type="checkbox" id="ext_owai_night" ${existingExtra.night_available ? "checked" : ""} /> 🌙 ညဘက် / အရေးပေါ်</label>
        </div>
        <div id="owaiRatesContainer"></div>
        <button type="button" class="btn-mini" id="addOwaiRateBtn">➕ Kilo / ခရီးစဉ် ဈေးနှုန်း ထပ်တိုးရန်</button>
      </div>
    `;
    const addRate = (rt = {}) =>
      addRepeaterRow("owaiRatesContainer", `<div class="dyn-row"><input type="text" class="ow-kilo" placeholder="အကွာအဝေး / နေရာ" value="${esc(rt.distance || "")}" /><input type="text" class="ow-price" placeholder="💰 ဈေးနှုန်း" value="${esc(rt.price || "")}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    (existingExtra.rates?.length ? existingExtra.rates : [{}]).forEach(addRate);
    document.getElementById("addOwaiRateBtn").onclick = () => addRate({});
    return;
  }

  if (STORY_CATS.has(catId)) {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>📖 စာတစ်ပိုဒ် ၊ ပုံတစ်ပုံ အလှည့်ကျ ဖော်ပြရန်</h3>
        <div id="storyBlocksContainer"></div>
        <button type="button" class="btn-mini" id="addStoryBlockBtn">➕ စာပိုဒ် + ပုံ အသစ် ထပ်တိုးရန်</button>
      </div>
    `;
    const addBlock = (blk = {}) =>
      addRepeaterRow(
        "storyBlocksContainer",
        `
        <div class="dyn-row" style="justify-content:space-between;">
          <b>📝 စာပိုဒ်နှင့် ပုံ</b>
          <button type="button" class="btn-del-mini" data-remove-group>✕</button>
        </div>
        <textarea class="story-text" rows="2" placeholder="စာပိုဒ် ရေးသားရန်...">${esc(blk.text || "")}</textarea>
        <div class="dyn-row" style="margin-top:6px;">
          <input type="file" class="story-file" accept="image/*" />
          <input type="url" class="story-img-url" placeholder="ပုံ Image URL" value="${esc(blk.image_url || "")}" />
        </div>
      `
      );
    (existingExtra.story_blocks?.length ? existingExtra.story_blocks : [{}]).forEach(addBlock);
    document.getElementById("addStoryBlockBtn").onclick = () => addBlock({});
    return;
  }

  if (catId === "shop_dir") {
    box.innerHTML = `
      <div class="dyn-box">
        <h3>🏪 ဆိုင် အချက်အလက်များ</h3>
        <label style="margin-bottom:6px;"><b>🏷️ ဆိုင်အမျိုးအစား ရွေးချယ်ရန် (✏️ နှိပ်ပြီး ချက်ချင်းပြင်နိုင်သည်)</b></label>
        <div id="shopSubPillsWrap" class="dyn-row" style="margin-bottom:8px;"></div>
        <div class="dyn-row" style="margin-bottom:8px;">
          <input type="text" id="ext_shop_type" placeholder="အခြားမှတ်ချက် (ဥပမာ - လက်လီ/လက္ကား)" value="${esc(existingExtra.shop_type || "")}" />
          <input type="text" id="ext_shop_hours" placeholder="🕒 ဖွင့်ချိန် - ပိတ်ချိန်" value="${esc(existingExtra.hours || "")}" />
          <input type="text" id="ext_shop_off" placeholder="🚫 ပိတ်ရက်" value="${esc(existingExtra.off_days || "")}" />
        </div>
        <div id="shopItemsContainer"></div>
        <button type="button" class="btn-mini" id="addShopItemBtn">➕ ရောင်းချသည့် ပစ္စည်း ထပ်တိုးရန်</button>
      </div>
    `;
    renderModernSubCategoryPills({
      containerEl: document.getElementById("shopSubPillsWrap"),
      targetKey: "shop_dir",
      checkboxClass: "shop-sub-chk",
      addBtnLabel: "➕ ဆိုင်အမျိုးအစားသစ်",
      existingExtra,
      catId: "shop_dir"
    });
    const addItem = (txt = "") =>
      addRepeaterRow("shopItemsContainer", `<div class="dyn-row"><input type="text" class="shop-item-txt" placeholder="အဓိက ရောင်းချသည့် ပစ္စည်း" value="${esc(txt)}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
    (existingExtra.items?.length ? existingExtra.items : [""]).forEach(addItem);
    document.getElementById("addShopItemBtn").onclick = () => addItem("");
    return;
  }

  box.innerHTML = `
    <div class="dyn-box">
      <h3>${catId === "bank" ? "🏦 Bank ဝန်ဆောင်မှုနှင့် အချိန်ဇယား" : catId === "gov_office" ? "🏛️ အစိုးရရုံး အချိန်ဇယားနှင့် ဌာနများ" : "📋 အသေးစိတ် အချက်အလက်များ"}</h3>
      <div class="dyn-row" style="margin-bottom:8px;">
        <input type="text" id="ext_org_hours" placeholder="🕒 ဖွင့်ချိန် - ပိတ်ချိန်" value="${esc(existingExtra.hours || "")}" />
        <input type="text" id="ext_org_off" placeholder="🚫 ပိတ်ရက်" value="${esc(existingExtra.off_days || "")}" />
        ${catId === "bank" ? `<label class="chk-pill"><input type="checkbox" id="ext_bank_atm" ${existingExtra.has_atm ? "checked" : ""} /> 💳 ၂၄ နာရီ ATM</label>` : ""}
      </div>
      <div id="orgServicesContainer"></div>
      <button type="button" class="btn-mini" id="addOrgServiceBtn">➕ ဝန်ဆောင်မှု / အချက်အလက် ထပ်တိုးရန်</button>
    </div>
  `;
  const addSrv = (txt = "") =>
    addRepeaterRow("orgServicesContainer", `<div class="dyn-row"><input type="text" class="org-srv-txt" placeholder="ဝန်ဆောင်မှု / အချက်အလက်" value="${esc(txt)}" /><button type="button" class="btn-del-mini" data-remove-group>✕</button></div>`);
  (existingExtra.services?.length ? existingExtra.services : [""]).forEach(addSrv);
  document.getElementById("addOrgServiceBtn").onclick = () => addSrv("");
}

document.getElementById("lCategory")?.addEventListener("change", (e) => {
  renderDynamicCategoryForm(e.target.value, {});
});

async function collectDynamicExtraData(catId) {
  if (catId === "ambulance") return { service_type: document.getElementById("ext_amb_service")?.value.trim() || "" };

  if (catId === "hospital") {
    const extra_notes = [...document.querySelectorAll("#hospExtraContainer .hosp-extra-item")].map((i) => i.value.trim()).filter(Boolean);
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
      extra_notes,
      doctors
    };
  }

  if (catId === "bus") {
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
    return {
      has_parcel: !!document.getElementById("ext_bus_parcel")?.checked,
      extra_notes,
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
    const skills = [...document.querySelectorAll("#jobSkillsContainer .job-skill")].map((i) => i.value.trim()).filter(Boolean);
    return {
      job_type: document.getElementById("ext_job_type")?.value.trim() || "",
      work_hours: document.getElementById("ext_job_hours")?.value.trim() || "",
      positions,
      skills
    };
  }

  if (catId === "realestate") {
    const extra_notes = [...document.querySelectorAll("#reExtraContainer .re-extra-item")].map((i) => i.value.trim()).filter(Boolean);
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
      if (text || image_url) story_blocks.push({ text, image_url });
    }
    return { story_blocks };
  }

  if (catId === "shop_dir") {
    const sub_types = [...document.querySelectorAll(".shop-sub-chk:checked")].map((c) => c.value);
    const items = [...document.querySelectorAll("#shopItemsContainer .shop-item-txt")].map((i) => i.value.trim()).filter(Boolean);
    return {
      sub_types,
      shop_type: document.getElementById("ext_shop_type")?.value.trim() || "",
      hours: document.getElementById("ext_shop_hours")?.value.trim() || "",
      off_days: document.getElementById("ext_shop_off")?.value.trim() || "",
      items
    };
  }

  const services = [...document.querySelectorAll("#orgServicesContainer .org-srv-txt")].map((i) => i.value.trim()).filter(Boolean);
  return {
    hours: document.getElementById("ext_org_hours")?.value.trim() || "",
    off_days: document.getElementById("ext_org_off")?.value.trim() || "",
    has_atm: !!document.getElementById("ext_bank_atm")?.checked,
    services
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
  renderDynamicCategoryForm(prevCat, {});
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

// ==========================================
// 2. E-COMMERCE PRODUCTS CRUD + QUICK STOCK/HIDE
// ==========================================
let productsCache = {};

function renderAdminProductsTable() {
  const wrap = document.getElementById("productsTable");
  if (!wrap) return;
  const q = (document.getElementById("adminProductSearch")?.value || "").trim().toLowerCase();

  const statEl = document.getElementById("statProducts");
  if (statEl) statEl.textContent = Object.keys(productsCache).length;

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
        const isOut = p.stock_status === "out_of_stock";
        return `
          <div class="item-row" style="${isHidden ? "opacity:0.65; background:#FEF2F2;" : ""}">
            <div class="row-left">
              <img src="${p.image_url || "/assets/logo.png"}" />
              <div style="min-width:0;">
                <b style="font-size:0.88rem;">${esc(p.name_mm)}</b><br>
                <small style="color:#0F3D6E; font-weight:700;">${Number(p.price).toLocaleString()} ကျပ်</small>
                <small style="color:${isOut ? "#DC2626" : "#16A34A"}; font-weight:700;"> • ${isOut ? "🔴 ကုန်ပြီ" : "🟢 Stock ရှိ"}</small>
              </div>
            </div>
            <div class="row-actions">
              <button class="btn" style="padding:5px 8px; font-size:0.74rem; background:${isOut ? "#FEE2E2" : "#DCFCE7"};" data-toggle-stock="${id}" title="Stock ပြောင်းရန်">
                ${isOut ? "🔴" : "🟢"}
              </button>
              <button class="btn" style="padding:5px 8px; font-size:0.74rem; background:#F1F5F9;" data-toggle-phide="${id}" title="ပြ/ဖျောက်">
                ${isHidden ? "👁️" : "🙈"}
              </button>
              <button class="btn btn-gold" style="padding:5px 9px; font-size:0.76rem;" data-editp="${id}">ပြင်</button>
              <button class="btn btn-danger" style="padding:5px 9px; font-size:0.76rem;" data-delp="${id}">ဖျက်</button>
            </div>
          </div>
        `;
      })
      .join("") || "<p style='color:#64748B; font-size:0.86rem;'>ပစ္စည်းမရှိသေးပါ။</p>";

  wrap.querySelectorAll("[data-toggle-stock]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.toggleStock;
      const next = productsCache[id]?.stock_status === "out_of_stock" ? "in_stock" : "out_of_stock";
      await update(ref(db, `products/${id}`), { stock_status: next });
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

onValue(ref(db, "products"), (snap) => {
  productsCache = snap.val() || {};
  renderAdminProductsTable();
});
document.getElementById("adminProductSearch")?.addEventListener("input", renderAdminProductsTable);

function startEditProduct(id) {
  const p = productsCache[id];
  if (!p) return;
  document.getElementById("editProductId").value = id;
  document.getElementById("productFormTitle").textContent = "✏️ ပစ္စည်းအချက်အလက် ပြင်ဆင်ရန်";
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
  openProductDrawer(true);
}

function resetProductForm() {
  document.getElementById("productForm").reset();
  document.getElementById("editProductId").value = "";
  document.getElementById("productFormTitle").textContent = "🛒 E-commerce ပစ္စည်းအသစ်တင်ရန်";
}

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
  closeProductDrawer();
  alert("ပစ္စည်း သိမ်းဆည်းပြီးပါပြီ!");
};

// ==========================================
// 3. E-COMMERCE ORDERS & LIVE BADGE
// ==========================================
let ordersCache = {};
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

  if (!wrap) return;
  if (!entries.length) {
    wrap.innerHTML = "<p style='color:#64748B; font-size:0.86rem;'>မှာယူထားသော Order မရှိသေးပါ။</p>";
    return;
  }

  wrap.innerHTML = entries
    .map(([oid, o]) => {
      const itemsHtml = (o.items || [])
        .map((it) => `<li>${esc(it.name)} × ${it.qty} (${Number(it.price * it.qty).toLocaleString()} ကျပ်)</li>`)
        .join("");
      return `
        <div class="item-row" style="flex-direction:column; align-items:flex-start; gap:6px;">
          <div style="width:100%; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
            <div>
              <b>🧾 #${esc(oid.slice(-6).toUpperCase())}</b> — <b style="color:#0F3D6E;">${Number(o.total || 0).toLocaleString()} ကျပ်</b>
            </div>
            <div style="display:flex; gap:5px; align-items:center;">
              <select data-order-status="${oid}" style="margin:0; padding:4px 8px; font-size:0.78rem;">
                <option value="pending" ${o.status === "pending" ? "selected" : ""}>🟡 အသစ်</option>
                <option value="confirmed" ${o.status === "confirmed" ? "selected" : ""}>🔵 အတည်ပြုပြီး</option>
                <option value="delivered" ${o.status === "delivered" ? "selected" : ""}>🟢 ပို့ပြီး</option>
                <option value="cancelled" ${o.status === "cancelled" ? "selected" : ""}>🔴 ပယ်ဖျက်</option>
              </select>
              <button class="btn btn-danger" data-del-order="${oid}" style="padding:4px 8px; font-size:0.76rem;">ဖျက်</button>
            </div>
          </div>
          <div style="font-size:0.82rem; color:#334155;">
            👤 ${esc(o.customerName)} | 📞 <a href="tel:${esc(o.phone)}">${esc(o.phone)}</a> | 🏙️ ${esc(o.city || "-")} | 📍 ${esc(o.address)} (${esc(o.paymentMethod || "COD")})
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

// ==========================================
// 4. BANNER, PAYWALL & VOUCHERS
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