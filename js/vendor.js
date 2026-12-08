import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase, ref, onValue, push, set, update, remove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig, IMGBB_API_KEY } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

let currentUser = null;
let myVendorId = null;
let myVendorData = null;
let allProducts = {};
let allVendorOrders = {};
let ecomCategories = ["အစားအသောက်", "ဒေသထွက်ကုန်", "အဝတ်အထည်", "လျှပ်စစ်/ဖုန်းပစ္စည်း", "အထွေထွေပစ္စည်း"];

function esc(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

var uploadToImgBB = async function(file) {
  if (!file) return null;
  const fd = new FormData();
  fd.append("image", file);
  const res = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, { method: "POST", body: fd });
  const data = await res.json();
  if (data.success) return data.data.url;
  throw new Error("ImgBB Upload Failed");
}

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  document.getElementById("vLoginBox").style.display = user ? "none" : "block";
  document.getElementById("vDashboard").style.display = user ? "block" : "none";
  document.getElementById("vLogoutBtn").style.display = user ? "inline-block" : "none";
  document.getElementById("vBottomNav").style.display = user ? "flex" : "none";
  if (user) {
    document.getElementById("vCurrentUid").textContent = user.uid;
    bindVendorData(user);
  }
});

document.getElementById("vLoginForm").onsubmit = async (e) => {
  e.preventDefault();
  try {
    await signInWithEmailAndPassword(auth, document.getElementById("vEmail").value.trim(), document.getElementById("vPass").value);
  } catch (err) {
    document.getElementById("vLoginErr").textContent = `ဝင်မရပါ (${err.code}): ${err.message}`;
  }
};
document.getElementById("vLogoutBtn").onclick = () => signOut(auth);

document.querySelectorAll("[data-vtab]").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll("[data-vtab]").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === btn.dataset.vtab));
  };
});

onValue(ref(db, "settings/ecom_categories"), (snap) => {
  const val = snap.val();
  if (Array.isArray(val) && val.length) ecomCategories = val;
  renderVendorCatChips(null);
});

function renderVendorCatChips(selected = null) {
  const wrap = document.getElementById("vCatChipsWrap");
  if (!wrap) return;
  const currentChecked = Array.isArray(selected)
    ? selected
    : [...wrap.querySelectorAll(".vp-cat-chk:checked")].map((c) => c.value);

  wrap.innerHTML =
    ecomCategories
      .map(
        (c, idx) => `
        <span class="chk-pill v-cat-pill" data-vcat-idx="${idx}" data-vcat-val="${esc(c)}" style="padding:4px 8px; display:inline-flex; align-items:center; gap:4px;">
          <label style="display:inline-flex; align-items:center; gap:5px; margin:0; cursor:pointer;">
            <input type="checkbox" class="vp-cat-chk" value="${esc(c)}" ${currentChecked.includes(c) ? "checked" : ""} />
            <span>${esc(c)}</span>
          </label>
          <button type="button" class="v-cat-edit-btn" style="background:none; border:none; cursor:pointer; font-size:0.78rem; padding:0 3px;" title="နာမည်ပြင်ရန်">✏️</button>
        </span>`
      )
      .join("") +
    `<button type="button" id="vAddNewCatChipBtn" class="btn-mini">➕ Category အသစ်ထည့်မည်</button>`;

  wrap.querySelectorAll(".v-cat-edit-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const pill = btn.closest(".v-cat-pill");
      if (!pill) return;
      const idx = Number(pill.dataset.vcatIdx);
      const oldVal = pill.dataset.vcatVal;
      const wasChecked = pill.querySelector(".vp-cat-chk")?.checked || false;

      pill.style.background = "#EFF6FF";
      pill.style.borderColor = "#0F3D6E";
      pill.innerHTML = `
        <input type="text" class="v-inline-cat-inp" value="${esc(oldVal)}" style="width:130px; min-width:95px; padding:3px 7px; margin:0; font-size:0.8rem; border:1px solid #93C5FD; border-radius:6px;" />
        <button type="button" class="v-inline-cat-save" style="background:#16A34A; color:#fff; border:none; border-radius:6px; padding:3px 7px; font-size:0.75rem; font-weight:700; cursor:pointer;">✓</button>
        <button type="button" class="v-inline-cat-cancel" style="background:#E2E8F0; color:#334155; border:none; border-radius:6px; padding:3px 7px; font-size:0.75rem; font-weight:700; cursor:pointer;">✕</button>
      `;
      const inp = pill.querySelector(".v-inline-cat-inp");
      inp.focus();
      inp.select();

      const saveEdit = async () => {
        const clean = inp.value.trim();
        const checkedNow = [...wrap.querySelectorAll(".vp-cat-chk:checked")].map((x) => x.value);
        if (!clean || clean === oldVal) {
          if (wasChecked && !checkedNow.includes(oldVal)) checkedNow.push(oldVal);
          renderVendorCatChips(checkedNow);
          return;
        }
        const copy = [...ecomCategories];
        copy[idx] = clean;
        ecomCategories = copy;
        if (wasChecked && !checkedNow.includes(clean)) checkedNow.push(clean);
        await update(ref(db, "settings"), { ecom_categories: copy });
        renderVendorCatChips(checkedNow);
      };

      pill.querySelector(".v-inline-cat-save").onclick = saveEdit;
      pill.querySelector(".v-inline-cat-cancel").onclick = () => {
        const checkedNow = [...wrap.querySelectorAll(".vp-cat-chk:checked")].map((x) => x.value);
        if (wasChecked && !checkedNow.includes(oldVal)) checkedNow.push(oldVal);
        renderVendorCatChips(checkedNow);
      };
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") { ev.preventDefault(); saveEdit(); }
        else if (ev.key === "Escape") { pill.querySelector(".v-inline-cat-cancel").click(); }
      });
    });
  });

  const addBtn = document.getElementById("vAddNewCatChipBtn");
  if (addBtn) {
    addBtn.addEventListener("click", (e) => {
      e.preventDefault();
      const creator = document.createElement("span");
      creator.className = "chk-pill";
      creator.style.cssText = "padding:4px 8px; background:#EFF6FF; border-color:#0F3D6E; display:inline-flex; align-items:center; gap:4px;";
      creator.innerHTML = `
        <input type="text" class="v-new-cat-inp" placeholder="ဥပမာ - 🍰 ကိတ်မုန့်" style="width:135px; min-width:95px; padding:3px 7px; margin:0; font-size:0.8rem; border:1px solid #93C5FD; border-radius:6px;" />
        <button type="button" class="v-new-cat-ok" style="background:#0F3D6E; color:#fff; border:none; border-radius:6px; padding:3px 8px; font-size:0.75rem; font-weight:700; cursor:pointer;">ထည့်</button>
        <button type="button" class="v-new-cat-no" style="background:#E2E8F0; color:#334155; border:none; border-radius:6px; padding:3px 7px; font-size:0.75rem; font-weight:700; cursor:pointer;">✕</button>
      `;
      addBtn.replaceWith(creator);
      const inp = creator.querySelector(".v-new-cat-inp");
      inp.focus();

      const commitNew = async () => {
        const clean = inp.value.trim();
        const checkedNow = [...wrap.querySelectorAll(".vp-cat-chk:checked")].map((x) => x.value);
        if (!clean) {
          renderVendorCatChips(checkedNow);
          return;
        }
        if (!ecomCategories.includes(clean)) {
          ecomCategories = [...ecomCategories, clean];
          await update(ref(db, "settings"), { ecom_categories: ecomCategories });
        }
        const merged = [...new Set([...checkedNow, clean])];
        renderVendorCatChips(merged);
      };

      creator.querySelector(".v-new-cat-ok").onclick = commitNew;
      creator.querySelector(".v-new-cat-no").onclick = () => {
        const checkedNow = [...wrap.querySelectorAll(".vp-cat-chk:checked")].map((x) => x.value);
        renderVendorCatChips(checkedNow);
      };
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") { ev.preventDefault(); commitNew(); }
      });
    });
  }
}

function bindVendorData(user) {
  onValue(ref(db, "vendors"), (snap) => {
    const vendors = snap.val() || {};
    let foundId = null;
    let foundObj = null;
    for (const [vid, v] of Object.entries(vendors)) {
      if (v && (v.uid === user.uid || (v.email && v.email.toLowerCase() === (user.email || "").toLowerCase()))) {
        foundId = vid;
        foundObj = v;
        break;
      }
    }
    myVendorId = foundId;
    myVendorData = foundObj;

    document.getElementById("vUnassignedNotice").style.display = foundId ? "none" : "block";
    document.getElementById("vMainContent").style.display = foundId ? "block" : "none";

    if (foundObj) {
      document.getElementById("vendorHeaderTitle").textContent = `🏪 ${foundObj.shop_name || "Vendor Portal"}`;
      document.getElementById("vpName").value = foundObj.shop_name || "";
      document.getElementById("vpPhone").value = foundObj.phone || "";
      document.getElementById("vpCity").value = foundObj.city || "ဟင်္သာတ";
      document.getElementById("vpAddress").value = foundObj.address || "";
      document.getElementById("vpHours").value = foundObj.hours || "";
      document.getElementById("vpTgChatId").value = foundObj.telegram_chat_id || "";
    }
    renderVendorProducts();
    renderVendorOrders();
  });

  onValue(ref(db, "products"), (snap) => {
    allProducts = snap.val() || {};
    renderVendorProducts();
  });

  onValue(ref(db, "vendor_orders"), (snap) => {
    allVendorOrders = snap.val() || {};
    renderVendorOrders();
  });
}

document.getElementById("vProfileForm").onsubmit = async (e) => {
  e.preventDefault();
  if (!myVendorId) return;
  await update(ref(db, `vendors/${myVendorId}`), {
    shop_name: document.getElementById("vpName").value.trim(),
    phone: document.getElementById("vpPhone").value.trim(),
    city: document.getElementById("vpCity").value.trim() || "ဟင်္သာတ",
    address: document.getElementById("vpAddress").value.trim(),
    hours: document.getElementById("vpHours").value.trim(),
    telegram_chat_id: document.getElementById("vpTgChatId").value.trim()
  });
  alert("ဆိုင်အချက်အလက် သိမ်းဆည်းပြီးပါပြီ!");
};

function renderVendorProducts() {
  const wrap = document.getElementById("vProductsList");
  if (!wrap || !myVendorId) return;
  const q = (document.getElementById("vProductSearch")?.value || "").trim().toLowerCase();

  const mine = Object.entries(allProducts)
    .filter(([_id, p]) => p && p.vendor_id === myVendorId)
    .filter(([_id, p]) => !q || `${p.name_mm || ""} ${p.sku || ""}`.toLowerCase().includes(q))
    .sort((a, b) => (b[1].created_at || 0) - (a[1].created_at || 0));

  document.getElementById("vStatProducts").textContent = mine.length;

  wrap.innerHTML =
    mine
      .map(([id, p]) => {
        const st = p.approval_status || "approved";
        const badge =
          st === "pending"
            ? `<span class="v-badge-pending">⏳ Admin Approve စောင့်ဆိုင်းဆဲ</span>`
            : st === "rejected"
            ? `<span class="v-badge-rejected">❌ ငြင်းပယ်ခံရသည်</span>`
            : `<span class="v-badge-approved">✅ Website တွင် ပြသနေသည် (ကော်မရှင် ${p.commission_pct || 0}%)</span>`;
        const qty = Number(p.stock_qty ?? 0);
        return `
          <div class="item-row" style="flex-direction:column; align-items:stretch; gap:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <div class="row-left">
                <img src="${p.image_url || "/assets/logo.png"}" />
                <div>
                  <b>${esc(p.name_mm)}</b> ${p.sku ? `<small style="color:#64748B;">(${esc(p.sku)})</small>` : ""}<br>
                  <small style="color:#0F3D6E; font-weight:700;">${Number(p.price).toLocaleString()} ကျပ်</small> •
                  <small style="color:${qty > 0 ? "#16A34A" : "#DC2626"}; font-weight:700;">Stock: ${qty} ခု</small><br>
                  ${badge}
                </div>
              </div>
              <div class="row-actions">
                <button class="btn btn-gold" style="padding:5px 9px; font-size:0.76rem;" data-vedit="${id}">✏️ ပြင်</button>
                <button class="btn btn-danger" style="padding:5px 9px; font-size:0.76rem;" data-vdel="${id}">ဖျက်</button>
              </div>
            </div>
          </div>
        `;
      })
      .join("") || `<p style="color:#64748B; font-size:0.86rem; text-align:center;">ပစ္စည်း မတင်ရသေးပါ။ "➕ ပစ္စည်းအသစ်တင်မည်" ကိုနှိပ်ပါ။</p>`;

  wrap.querySelectorAll("[data-vedit]").forEach((b) => {
    b.onclick = () => openVendorProductEdit(b.dataset.vedit);
  });
  wrap.querySelectorAll("[data-vdel]").forEach((b) => {
    b.onclick = () => {
      if (confirm("ဤပစ္စည်းကို ဖျက်ပစ်မှာ သေချာပါသလား?")) remove(ref(db, `products/${b.dataset.vdel}`));
    };
  });
}

document.getElementById("vProductSearch")?.addEventListener("input", renderVendorProducts);

function openVendorDrawer() {
  document.getElementById("vProductDrawer")?.classList.add("open");
}
function closeVendorDrawer() {
  document.getElementById("vProductDrawer")?.classList.remove("open");
}

document.getElementById("vOpenNewProductBtn").onclick = () => {
  document.getElementById("vProductForm").reset();
  document.getElementById("vpEditId").value = "";
  document.getElementById("vProductFormTitle").textContent = "🛒 ပစ္စည်းအသစ်တင်ရန်";
  renderVendorCatChips([]);
  if (typeof fill14Fields_vp === "function") fill14Fields_vp({});
  if (typeof fillTwoTierCategory_vp === "function") fillTwoTierCategory_vp({});
  openVendorDrawer();
};
document.getElementById("vCloseDrawerBtn").onclick = closeVendorDrawer;

function openVendorProductEdit(id) {
  const p = allProducts[id];
  if (!p) return;
  document.getElementById("vpEditId").value = id;
  document.getElementById("vProductFormTitle").textContent = "✏️ ပစ္စည်းပြင်ဆင်ရန် (ပြင်ပြီးလျှင် Admin ပြန်စစ်ပါမည်)";
  document.getElementById("vpProdName").value = p.name_mm || "";
  document.getElementById("vpProdSku").value = p.sku || "";
  document.getElementById("vpProdPrice").value = p.price || "";
  document.getElementById("vpProdOrigPrice").value = p.original_price || "";
  document.getElementById("vpProdStock").value = p.stock_qty ?? 10;
  document.getElementById("vpProdExpiry").value = p.expiry_date || "";
  document.getElementById("vpProdVariants").value = Array.isArray(p.variants) ? p.variants.join(", ") : "";
  document.getElementById("vpProdCod").value = p.cod_allowed === false ? "false" : "true";
  document.getElementById("vpProdImgUrl").value = p.image_url || "";
  document.getElementById("vpProdGalleryUrls").value = Array.isArray(p.gallery) ? p.gallery.join(", ") : "";
  document.getElementById("vpProdDesc").value = p.description || "";
  document.getElementById("vpProdHidden").checked = !!p.is_hidden;
  renderVendorCatChips(Array.isArray(p.categories) ? p.categories : []);
  if (typeof fill14Fields_vp === "function") fill14Fields_vp(p);
  if (typeof fillTwoTierCategory_vp === "function") fillTwoTierCategory_vp(p);
  openVendorDrawer();
}

document.getElementById("vProductForm").onsubmit = async (e) => {
  e.preventDefault();
  if (!myVendorId || !myVendorData) return;
  const btn = document.getElementById("vSaveProdBtn");
  btn.disabled = true;
  btn.textContent = "တင်နေပါသည်...";

  try {
    const file = document.getElementById("vpProdImgFile").files[0];
    let imgUrl = document.getElementById("vpProdImgUrl").value.trim();
    if (file) imgUrl = await uploadToImgBB(file);

    let gallery = (document.getElementById("vpProdGalleryUrls").value || "")
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);

    const multiFiles = document.getElementById("vpProdMultiFiles").files;
    if (multiFiles && multiFiles.length) {
      for (const mf of multiFiles) {
        const uploaded = await uploadToImgBB(mf);
        if (uploaded) gallery.push(uploaded);
      }
    }

    const cats = [...document.querySelectorAll(".vp-cat-chk:checked")].map((c) => c.value);
    const variants = (document.getElementById("vpProdVariants").value || "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    const stockQty = Number(document.getElementById("vpProdStock").value || 0);
    const editId = document.getElementById("vpEditId").value;
    const prevComm = editId ? Number(allProducts[editId]?.commission_pct ?? myVendorData.default_commission ?? 10) : Number(myVendorData.default_commission ?? 10);

    const payload = {
        ...collect14Fields_vp(),
        ...readTwoTierCategory_vp(),
      vendor_id: myVendorId,
      shop_name: myVendorData.shop_name || "Vendor Shop",
      city: myVendorData.city || "ဟင်္သာတ",
      phone: myVendorData.phone || "",
      name_mm: document.getElementById("vpProdName").value.trim(),
      sku: document.getElementById("vpProdSku").value.trim(),
      price: Number(document.getElementById("vpProdPrice").value),
      original_price: Number(document.getElementById("vpProdOrigPrice").value || 0),
      stock_qty: stockQty,
      stock_status: stockQty > 0 ? "in_stock" : "out_of_stock",
      expiry_date: document.getElementById("vpProdExpiry").value || "",
      variants,
      cod_allowed: document.getElementById("vpProdCod").value === "true",
      
      image_url: imgUrl,
      gallery,
      description: document.getElementById("vpProdDesc").value.trim(),
      is_hidden: document.getElementById("vpProdHidden").checked,
      commission_pct: prevComm,
      approval_status: "pending", // Must be approved by Admin before going live
      created_at: Date.now()
    };

    if (editId) {
      await update(ref(db, `products/${editId}`), payload);
    } else {
      await push(ref(db, "products"), payload);
    }
    closeVendorDrawer();
    alert("Admin ထံ ပေးပို့ပြီးပါပြီ! Admin မှ Approve နှိပ်ပေးပြီးသည်နှင့် Website ပေါ် တက်ပါမည်။");
  } catch (err) {
    alert("အမှားဖြစ်ပွားပါသည်: " + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Admin ထံ Approve တင်မည်";
  }
};

function renderVendorOrders() {
  const wrap = document.getElementById("vOrdersList");
  if (!wrap || !myVendorId) return;

  const myOrders = Object.entries(allVendorOrders)
    .filter(([_id, vo]) => vo && vo.vendor_id === myVendorId)
    .sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0));

  let grossSum = 0;
  let netSum = 0;
  let activeCount = 0;

  myOrders.forEach(([_id, vo]) => {
    if (vo.status !== "cancelled") {
      grossSum += Number(vo.gross_total || 0);
      netSum += Number(vo.vendor_net || 0);
    }
    if (vo.status === "pending" || vo.status === "packing") activeCount++;
  });

  document.getElementById("vStatOrders").textContent = myOrders.length;
  document.getElementById("vStatGross").textContent = `${grossSum.toLocaleString()} ကျပ်`;
  document.getElementById("vStatNet").textContent = `${netSum.toLocaleString()} ကျပ်`;

  const badge = document.getElementById("vBadgeOrders");
  if (badge) {
    badge.textContent = activeCount;
    badge.classList.toggle("show", activeCount > 0);
  }

  wrap.innerHTML =
    myOrders
      .map(([id, vo]) => {
        const itemsHtml = (vo.items || [])
          .map((it) => `<li>${esc(it.name)}${it.variant ? ` (${esc(it.variant)})` : ""} × ${it.qty} = ${Number(it.price * it.qty).toLocaleString()} ကျပ်</li>`)
          .join("");
        return `
          <div class="item-row" style="flex-direction:column; align-items:stretch; gap:6px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
              <b>🧾 Order #${esc(String(vo.master_order_id || id).slice(-6).toUpperCase())}</b>
              <select data-vo-status="${id}" style="margin:0; padding:4px 8px; font-size:0.78rem;">
                <option value="pending" ${vo.status === "pending" ? "selected" : ""}>🟡 အော်ဒါအသစ်</option>
                <option value="ready" ${vo.status === "ready" ? "selected" : ""}>📦 ထုပ်ပိုးပြီး (Ready)</option>
                <option value="picked_up" ${vo.status === "picked_up" ? "selected" : ""}>🛵 Delivery လာယူပြီး</option>
                <option value="settled" ${vo.status === "settled" ? "selected" : ""}>✅ ငွေရှင်းပြီး</option>
              </select>
            </div>
            <ul style="margin:0; padding-left:16px; font-size:0.82rem;">${itemsHtml}</ul>
            <div style="font-size:0.82rem; background:#F8FAFC; padding:6px 8px; border-radius:6px;">
              ရောင်းရငွေ: <b>${Number(vo.gross_total || 0).toLocaleString()} ကျပ်</b> |
              ဆိုင်ရမည့် အသားတင်ငွေ: <b style="color:#16A34A;">${Number(vo.vendor_net || 0).toLocaleString()} ကျပ်</b>
            </div>
          </div>
        `;
      })
      .join("") || `<p style="color:#64748B; font-size:0.86rem;">အော်ဒါ မရှိသေးပါ။</p>`;

  wrap.querySelectorAll("[data-vo-status]").forEach((sel) => {
    sel.onchange = async () => {
      await update(ref(db, `vendor_orders/${sel.dataset.voStatus}`), { status: sel.value });
    };
  });
}


// ==========================================
// DYNAMIC IMGBB API KEY + AUTO IMAGE COMPRESSION (VENDOR)
// ==========================================
let vendorDynamicImgbbKey = (typeof IMGBB_API_KEY !== "undefined" && IMGBB_API_KEY && !IMGBB_API_KEY.includes("YOUR_")) ? IMGBB_API_KEY : "";

onValue(ref(db, "settings/imgbb_api_key"), (snap) => {
  const k = (snap.val() || "").trim();
  if (k) vendorDynamicImgbbKey = k;
});

async function vCompressImage(file, maxDim = 1280, quality = 0.82) {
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
  const activeKey = vendorDynamicImgbbKey || (typeof IMGBB_API_KEY !== "undefined" ? IMGBB_API_KEY : "");
  if (!activeKey || activeKey.includes("YOUR_")) {
    throw new Error("Admin ဘက်မှ ImgBB API Key မထည့်ရသေးပါ။ ခေတ္တ Image URL ဖြင့် တင်နိုင်ပါသည်။");
  }
  const optimized = await vCompressImage(file);
  const fd = new FormData();
  fd.append("image", optimized, file.name || "upload.jpg");
  const res = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(activeKey)}`, { method: "POST", body: fd });
  const data = await res.json();
  if (data.success) return data.data.url;
  throw new Error(data.error?.message || "ImgBB Upload Failed");
};


// ==========================================
// 14 EXTENDED PRODUCT ATTRIBUTES (VP)
// ==========================================
function collect14Fields_vp() {
  const g = (id) => (document.getElementById("vp" + id)?.value || "").trim();
  const addonsRaw = g("Addons");
  const addons = addonsRaw
    ? addonsRaw.split(",").map((item) => {
        const parts = item.split(":");
        return { name: (parts[0] || "").trim(), price: Math.max(0, Number((parts[1] || "0").replace(/[^0-9]/g, ""))) };
      }).filter((a) => a.name)
    : [];
  const handling_tags = [...document.querySelectorAll(".vp-htag:checked")].map((c) => c.value);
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

function fill14Fields_vp(p = {}) {
  const s = (id, val) => { const el = document.getElementById("vp" + id); if (el) el.value = val ?? ""; };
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
  document.querySelectorAll(".vp-htag").forEach((c) => { c.checked = tags.includes(c.value); });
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
// TWO-TIER MAIN + SUB-CATEGORY TREE ENGINE (VP)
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

function syncSubCatDropdown_vp(selectedMain, selectedSub = "") {
  const mainSel = document.getElementById("vpMainCatSelect");
  const subSel = document.getElementById("vpSubCatSelect");
  if (!mainSel || !subSel) return;
  const keys = Object.keys(window.__ecomCategoryTree || {});
  const mainVal = selectedMain && window.__ecomCategoryTree[selectedMain] ? selectedMain : (window.__ecomCategoryTree[mainSel.value] ? mainSel.value : keys[0] || "အစားအသောက်");
  mainSel.innerHTML = keys.map((k) => `<option value="${k}" ${k === mainVal ? "selected" : ""}>${k}</option>`).join("");
  const subs = Array.isArray(window.__ecomCategoryTree[mainVal]) ? window.__ecomCategoryTree[mainVal] : [];
  subSel.innerHTML = `<option value="">-- ကဏ္ဍခွဲ မရွေးပါ (ပင်မကဏ္ဍအားလုံး) --</option>` +
    subs.map((s) => `<option value="${s}" ${s === selectedSub ? "selected" : ""}>${s}</option>`).join("");
}

function readTwoTierCategory_vp() {
  const main = (document.getElementById("vpMainCatSelect")?.value || "အစားအသောက်").trim();
  const sub = (document.getElementById("vpSubCatSelect")?.value || "").trim();
  const categories = sub ? [main, sub] : [main];
  return {
    main_category: main,
    sub_category: sub,
    category: main,
    categories
  };
}

function fillTwoTierCategory_vp(p = {}) {
  const tree = window.__ecomCategoryTree || window.__DEFAULT_CATEGORY_TREE;
  const rawCats = Array.isArray(p.categories) ? p.categories : p.category ? [p.category] : [];
  let main = p.main_category || "";
  let sub = p.sub_category || "";

  if (!main) {
    // Infer main & sub from legacy categories array (e.g. ["ကိတ်မုန့်"] -> main="အစားအသောက်", sub="ကိတ်မုန့်")
    for (const c of rawCats) {
      if (tree[c]) { main = c; break; }
    }
    for (const c of rawCats) {
      if (!tree[c]) {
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
  if (!main) main = "အစားအသောက်";
  syncSubCatDropdown_vp(main, sub);
}

(function initTwoTier_vp() {
  const mainSel = document.getElementById("vpMainCatSelect");
  syncSubCatDropdown_vp(mainSel?.value || "အစားအသောက်", "");
  mainSel?.addEventListener("change", () => syncSubCatDropdown_vp(mainSel.value, ""));

  const quickAddBtn = document.getElementById("vpAddSubCatBtn");
  const quickAddInp = document.getElementById("vpNewSubCatInput");
  quickAddBtn?.addEventListener("click", async () => {
    const main = mainSel?.value || "အစားအသောက်";
    const val = (quickAddInp?.value || "").trim();
    if (!val) return;
    const cur = Array.isArray(window.__ecomCategoryTree[main]) ? window.__ecomCategoryTree[main] : [];
    if (!cur.includes(val)) {
      window.__ecomCategoryTree[main] = [...cur, val];
      await set(ref(db, "settings/ecom_category_tree"), window.__ecomCategoryTree);
    }
    syncSubCatDropdown_vp(main, val);
    if (quickAddInp) quickAddInp.value = "";
  });

    function renderAdminTreeManager() {}

  onValue(ref(db, "settings/ecom_category_tree"), (snap) => {
    const val = snap.val();
    if (val && typeof val === "object") {
      window.__ecomCategoryTree = val;
    } else {
      set(ref(db, "settings/ecom_category_tree"), window.__DEFAULT_CATEGORY_TREE).catch(() => {});
    }
    const curMain = document.getElementById("vpMainCatSelect")?.value || "အစားအသောက်";
    const curSub = document.getElementById("vpSubCatSelect")?.value || "";
    syncSubCatDropdown_vp(curMain, curSub);
    renderAdminTreeManager();
  });
})();
