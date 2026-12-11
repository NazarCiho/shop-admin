const SUPABASE_URL = "https://rqjlbslpnqnauymbvygf.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Svt8_atWtx3EHxI5gLOrfw_mZyhhMyA";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let state = {
  categories: [],
  items: [],
  users: [],
  purchases: [],
  admins: [],
  selectedCatKey: null,
};

// --- Toast ---
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add("hidden"), 3000);
}

// --- Auth ---
async function checkSession() {
  const { data } = await sb.auth.getSession();
  if (data.session) {
    document.getElementById("auth-screen").classList.add("hidden");
    document.getElementById("app-screen").classList.remove("hidden");
    document.getElementById("admin-email-label").textContent = data.session.user.email;
    await loadAllData();
  } else {
    document.getElementById("auth-screen").classList.remove("hidden");
    document.getElementById("app-screen").classList.add("hidden");
  }
}

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const errEl = document.getElementById("auth-error");
  errEl.textContent = "";

  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    errEl.textContent = "Помилка входу: " + error.message;
    return;
  }
  await checkSession();
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  await sb.auth.signOut();
  await checkSession();
});

// --- Tabs ---
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const target = btn.dataset.tab;
    document.querySelectorAll(".tab-section").forEach((sec) => sec.classList.add("hidden"));
    document.getElementById(`tab-${target}`).classList.remove("hidden");
  });
});

document.getElementById("refresh-all-btn").addEventListener("click", async () => {
  await loadAllData();
  showToast("✅ Дані синхронізовано з Supabase");
});

// --- Load All Data ---
async function loadAllData() {
  const [catsRes, itemsRes, usersRes, purchRes, admRes] = await Promise.all([
    sb.from("categories").select("*").order("sort_order", { ascending: true }),
    sb.from("items").select("*").order("sort_order", { ascending: true }),
    sb.from("users").select("*").order("created_at", { ascending: false }),
    sb.from("purchases").select("*").order("id", { ascending: false }),
    sb.from("admins").select("*").order("created_at", { ascending: true }),
  ]);

  state.categories = catsRes.data || [];
  state.items = itemsRes.data || [];
  state.users = usersRes.data || [];
  state.purchases = purchRes.data || [];
  state.admins = admRes.data || [];

  if (!state.selectedCatKey && state.categories.length > 0) {
    state.selectedCatKey = state.categories[0].cat_key;
  }

  renderDashboard();
  renderCatalog();
  populateRefSelect();
  renderUsersAndAdmins();
  renderPurchases();
}

// --- 1. Dashboard ---
function renderDashboard() {
  const now = Math.floor(Date.now() / 1000);
  const paidOrders = state.purchases.filter((p) => p.is_free === 0 && p.refunded === 0);
  const refundedOrders = state.purchases.filter((p) => p.refunded === 1);
  const freeOrders = state.purchases.filter((p) => p.is_free === 1);
  const totalStars = paidOrders.reduce((acc, p) => acc + (p.price || 0), 0);
  const refundedStars = refundedOrders.reduce((acc, p) => acc + (p.price || 0), 0);
  const uniqueBuyers = new Set(paidOrders.map((p) => p.user_id)).size;
  const activeKruzhki = state.users.filter((u) => (u.kruzhki_until || 0) > now).length;

  const cards = [
    { label: "Усього користувачів", val: state.users.length },
    { label: "Унікальних покупців", val: uniqueBuyers },
    { label: "Зароблено Stars", val: `${totalStars} ⭐️` },
    { label: "Повернуто Stars", val: `${refundedStars} ⭐️` },
    { label: "Оплачених замовлень", val: paidOrders.length },
    { label: "Видано безкоштовних паків", val: freeOrders.length },
    { label: "Активних підписок Кружки", val: activeKruzhki },
    { label: "Категорій / Товарів", val: `${state.categories.length} / ${state.items.length}` },
  ];

  document.getElementById("stats-cards").innerHTML = cards
    .map(
      (c) => `
      <div class="stat-card">
        <div class="stat-label">${c.label}</div>
        <div class="stat-value">${c.val}</div>
      </div>`
    )
    .join("");
}

// --- 2. Catalog & Ordering ---
function renderCatalog() {
  const catList = document.getElementById("categories-list");
  catList.innerHTML = state.categories
    .map((c) => {
      const count = state.items.filter((i) => i.cat_key === c.cat_key).length;
      const active = c.cat_key === state.selectedCatKey ? "active" : "";
      return `
        <li class="cat-item ${active}" onclick="selectCategory('${c.cat_key}')">
          <span>📁 ${escapeHtml(c.title)}</span>
          <span class="muted">${count}</span>
        </li>`;
    })
    .join("");

  const currentCat = state.categories.find((c) => c.cat_key === state.selectedCatKey);
  const tbody = document.getElementById("items-tbody");

  if (!currentCat) {
    document.getElementById("current-cat-title").textContent = "Оберіть категорію";
    tbody.innerHTML = "";
    return;
  }

  document.getElementById("current-cat-title").textContent = `📁 ${currentCat.title}`;
  const catItems = state.items
    .filter((i) => i.cat_key === currentCat.cat_key)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  tbody.innerHTML = catItems
    .map((it, idx) => {
      let filesCount = 0;
      try {
        filesCount = JSON.parse(it.files_json || "[]").length;
      } catch {}
      const mediaBadge =
        filesCount > 0
          ? `<span class="badge ok">🎬 ${filesCount} шт.</span>`
          : `<span class="badge warn">⚠️ Немає</span>`;

      return `
        <tr>
          <td>
            <div class="pos-controls">
              <button class="btn small secondary" onclick="shiftItem('${it.id}', -1)" ${idx === 0 ? "disabled" : ""}>↑</button>
              <span class="pos-badge">#${idx + 1}</span>
              <button class="btn small secondary" onclick="shiftItem('${it.id}', 1)" ${idx === catItems.length - 1 ? "disabled" : ""}>↓</button>
            </div>
          </td>
          <td>
            <strong>${escapeHtml(it.name)}</strong>
            <div class="muted small">${escapeHtml(it.desc || "")}</div>
          </td>
          <td><strong>${it.price} ⭐️</strong></td>
          <td>${mediaBadge}</td>
          <td>
            <button class="btn small secondary" onclick="openEditItemModal('${it.id}')">✏️ Змінити</button>
            <button class="btn small danger-outline" onclick="deleteItem('${it.id}')">🗑</button>
          </td>
        </tr>`;
    })
    .join("");
}

window.selectCategory = (catKey) => {
  state.selectedCatKey = catKey;
  renderCatalog();
};

window.shiftItem = async (itemId, delta) => {
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return;
  const catItems = state.items
    .filter((i) => i.cat_key === item.cat_key)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  const oldIdx = catItems.findIndex((i) => i.id === itemId);
  const newIdx = oldIdx + delta;
  if (newIdx < 0 || newIdx >= catItems.length) return;

  const [moved] = catItems.splice(oldIdx, 1);
  catItems.splice(newIdx, 0, moved);

  await Promise.all(
    catItems.map((it, idx) => sb.from("items").update({ sort_order: idx }).eq("id", it.id))
  );
  await loadAllData();
  showToast(`✅ Позицію змінено на #${newIdx + 1}`);
};

async function reorderCategoryItems(catKey, targetItemId, desiredPos1Based) {
  const catItems = state.items
    .filter((i) => i.cat_key === catKey && i.id !== targetItemId)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  const targetItem = state.items.find((i) => i.id === targetItemId);
  if (!targetItem) return;

  const insertIdx = Math.max(0, Math.min(desiredPos1Based - 1, catItems.length));
  catItems.splice(insertIdx, 0, targetItem);

  await Promise.all(
    catItems.map((it, idx) => sb.from("items").update({ sort_order: idx }).eq("id", it.id))
  );
}

// Категорії CRUD
document.getElementById("btn-new-cat").addEventListener("click", async () => {
  const title = prompt("Введіть назву нової категорії:");
  if (!title || !title.trim()) return;
  const catKey = "cat_" + Math.random().toString(36).substring(2, 7);
  const nextOrder = state.categories.length;
  await sb.from("categories").insert({ cat_key: catKey, title: title.trim(), sort_order: nextOrder });
  state.selectedCatKey = catKey;
  await loadAllData();
  showToast("✅ Категорію створено");
});

document.getElementById("btn-rename-cat").addEventListener("click", async () => {
  const currentCat = state.categories.find((c) => c.cat_key === state.selectedCatKey);
  if (!currentCat) return;
  const title = prompt("Нова назва категорії:", currentCat.title);
  if (!title || !title.trim()) return;
  await sb.from("categories").update({ title: title.trim() }).eq("cat_key", currentCat.cat_key);
  await loadAllData();
  showToast("✅ Категорію перейменовано");
});

document.getElementById("btn-delete-cat").addEventListener("click", async () => {
  const currentCat = state.categories.find((c) => c.cat_key === state.selectedCatKey);
  if (!currentCat) return;
  if (!confirm(`Видалити категорію «${currentCat.title}» та всі товари в ній?`)) return;
  await sb.from("items").delete().eq("cat_key", currentCat.cat_key);
  await sb.from("categories").delete().eq("cat_key", currentCat.cat_key);
  state.selectedCatKey = null;
  await loadAllData();
  showToast("🗑 Категорію видалено");
});

// Товари CRUD + Модальне вікно
function fillCatSelect(selectedKey) {
  const sel = document.getElementById("edit-item-cat");
  sel.innerHTML = state.categories
    .map((c) => `<option value="${c.cat_key}" ${c.cat_key === selectedKey ? "selected" : ""}>${escapeHtml(c.title)}</option>`)
    .join("");
}

document.getElementById("btn-new-item").addEventListener("click", () => {
  if (!state.selectedCatKey) return alert("Спочатку створіть категорію!");
  document.getElementById("modal-title").textContent = "➕ Новий товар";
  document.getElementById("edit-item-id").value = "";
  fillCatSelect(state.selectedCatKey);
  document.getElementById("edit-item-name").value = "";
  document.getElementById("edit-item-price").value = 20;
  document.getElementById("edit-item-desc").value = "";
  const countInCat = state.items.filter((i) => i.cat_key === state.selectedCatKey).length;
  document.getElementById("edit-item-pos").value = countInCat + 1;
  document.getElementById("item-modal").classList.remove("hidden");
});

window.openEditItemModal = (itemId) => {
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return;
  const catItems = state.items
    .filter((i) => i.cat_key === item.cat_key)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const pos = catItems.findIndex((i) => i.id === itemId) + 1;

  document.getElementById("modal-title").textContent = "✏️ Редагування товару";
  document.getElementById("edit-item-id").value = item.id;
  fillCatSelect(item.cat_key);
  document.getElementById("edit-item-name").value = item.name;
  document.getElementById("edit-item-price").value = item.price;
  document.getElementById("edit-item-desc").value = item.desc || "";
  document.getElementById("edit-item-pos").value = pos;
  document.getElementById("item-modal").classList.remove("hidden");
};

document.getElementById("btn-close-modal").addEventListener("click", () => {
  document.getElementById("item-modal").classList.add("hidden");
});

document.getElementById("item-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("edit-item-id").value;
  const catKey = document.getElementById("edit-item-cat").value;
  const name = document.getElementById("edit-item-name").value.trim();
  const price = parseInt(document.getElementById("edit-item-price").value, 10);
  const desc = document.getElementById("edit-item-desc").value.trim() || name;
  const desiredPos = parseInt(document.getElementById("edit-item-pos").value, 10) || 1;

  let targetId = id;
  if (!id) {
    targetId = "itm_" + Math.random().toString(36).substring(2, 8);
    await sb.from("items").insert({
      id: targetId,
      cat_key: catKey,
      name,
      price,
      desc,
      preview: null,
      files_json: "[]",
      sort_order: 9999,
    });
  } else {
    await sb.from("items").update({ cat_key: catKey, name, price, desc }).eq("id", id);
  }

  state.selectedCatKey = catKey;
  await loadAllData();
  await reorderCategoryItems(catKey, targetId, desiredPos);
  await loadAllData();

  document.getElementById("item-modal").classList.add("hidden");
  showToast("✅ Товар збережено");
});

window.deleteItem = async (itemId) => {
  if (!confirm("Видалити цей товар?")) return;
  await sb.from("items").delete().eq("id", itemId);
  await loadAllData();
  showToast("🗑 Товар видалено");
};

// --- 3. Візуальне дерево рефералів ---
function populateRefSelect() {
  const select = document.getElementById("ref-user-select");
  const refCounts = {};
  state.users.forEach((u) => {
    if (u.referred_by) {
      refCounts[u.referred_by] = (refCounts[u.referred_by] || 0) + 1;
    }
  });

  const sorted = [...state.users].sort((a, b) => (refCounts[b.user_id] || 0) - (refCounts[a.user_id] || 0));
  select.innerHTML = sorted
    .map((u) => {
      const cnt = refCounts[u.user_id] || 0;
      return `<option value="${u.user_id}">ID: ${u.user_id} | Код: ${u.ref_code} (Запросив: ${cnt})</option>`;
    })
    .join("");

  if (sorted.length > 0 && !document.getElementById("ref-search-input").value) {
    renderReferralTree(sorted[0].user_id);
  }
}

document.getElementById("btn-build-tree").addEventListener("click", () => {
  const raw = document.getElementById("ref-search-input").value.trim();
  if (raw) {
    const found = state.users.find(
      (u) => String(u.user_id) === raw || (u.ref_code || "").toLowerCase() === raw.toLowerCase()
    );
    if (!found) {
      showToast("❌ Користувача не знайдено");
      return;
    }
    document.getElementById("ref-user-select").value = found.user_id;
    renderReferralTree(found.user_id);
  } else {
    const uid = Number(document.getElementById("ref-user-select").value);
    if (uid) renderReferralTree(uid);
  }
});

document.getElementById("ref-user-select").addEventListener("change", (e) => {
  document.getElementById("ref-search-input").value = "";
  renderReferralTree(Number(e.target.value));
});

window.focusTreeUser = (uid) => {
  document.getElementById("ref-search-input").value = "";
  document.getElementById("ref-user-select").value = uid;
  renderReferralTree(uid);
};

function renderReferralTree(rootUserId) {
  const rootUser = state.users.find((u) => Number(u.user_id) === Number(rootUserId));
  const container = document.getElementById("ref-tree-container");
  const summaryEl = document.getElementById("ref-summary");

  if (!rootUser) {
    container.innerHTML = "<p class='muted'>Користувача не знайдено</p>";
    return;
  }

  // Підрахунок покупок для кожного користувача
  const userStats = {};
  state.purchases.forEach((p) => {
    if (p.is_free === 0 && p.refunded === 0 && p.item_id !== "kruzhki_sub") {
      if (!userStats[p.user_id]) userStats[p.user_id] = { count: 0, stars: 0 };
      userStats[p.user_id].count += 1;
      userStats[p.user_id].stars += p.price || 0;
    }
  });

  // Рекурсивна побудова гілок вниз (із захистом від циклів)
  const visited = new Set([Number(rootUserId)]);
  let totalDescendants = 0;
  let totalRefPaidPacks = 0;

  function buildSubtreeHtml(userId, depth = 0) {
    const children = state.users.filter(
      (u) => Number(u.referred_by) === Number(userId) && !visited.has(Number(u.user_id))
    );
    if (children.length === 0) return "";

    const itemsHtml = children
      .map((child) => {
        visited.add(Number(child.user_id));
        totalDescendants += 1;
        const st = userStats[child.user_id] || { count: 0, stars: 0 };
        if (depth === 0) totalRefPaidPacks += st.count;
        const subTree = buildSubtreeHtml(child.user_id, depth + 1);

        return `
          <li>
            <div class="node-card" onclick="focusTreeUser(${child.user_id})" title="Натисніть, щоб зробити коренем дерева">
              <div class="node-id">👤 ${child.user_id}</div>
              <div class="node-meta">Рівень ${depth + 1} • Код: ${child.ref_code}</div>
              <div class="node-meta">Куплено паків: <b>${st.count}</b> (${st.stars} ⭐️)</div>
            </div>
            ${subTree}
          </li>`;
      })
      .join("");

    return `<ul>${itemsHtml}</ul>`;
  }

  const rootStats = userStats[rootUser.user_id] || { count: 0, stars: 0 };
  const childrenTree = buildSubtreeHtml(rootUser.user_id, 0);

  // Хто запросив обраного користувача (вгору по ланцюжку)
  let upstreamHtml = "";
  if (rootUser.referred_by) {
    const parent = state.users.find((u) => Number(u.user_id) === Number(rootUser.referred_by));
    upstreamHtml = `
      <div style="text-align:center; margin-bottom: 14px;">
        <div class="node-card upstream-node" onclick="focusTreeUser(${rootUser.referred_by})">
          <div class="node-meta">⬆️ Запросив користувач:</div>
          <div class="node-id">ID ${rootUser.referred_by} ${parent ? `(${parent.ref_code})` : ""}</div>
        </div>
        <div style="color: var(--muted); font-size: 18px; margin-top: 4px;">↓</div>
      </div>`;
  }

  summaryEl.innerHTML = `
    <span class="badge ok">Усього в гілці: ${totalDescendants} чол.</span>
    <span class="badge warn">Оплачених паків 1-ї лінії: ${totalRefPaidPacks} (нагород: ${Math.floor(totalRefPaidPacks / 3)})</span>
    <span class="badge">Доступно free-паків: ${rootUser.free_packs || 0}</span>
  `;

  container.innerHTML = `
    ${upstreamHtml}
    <div class="tree">
      <ul>
        <li>
          <div class="node-card root-node">
            <div class="node-id">👑 ID ${rootUser.user_id}</div>
            <div class="node-meta">Код: ${rootUser.ref_code} • Free паків: ${rootUser.free_packs || 0}</div>
            <div class="node-meta">Особистих покупок: <b>${rootStats.count}</b> (${rootStats.stars} ⭐️)</div>
          </div>
          ${childrenTree}
        </li>
      </ul>
    </div>
    ${totalDescendants === 0 ? "<p class='muted' style='text-align:center; margin-top:16px;'>Цей користувач ще нікого не запросив.</p>" : ""}
  `;
}

// --- 4. Користувачі та Адміни ---
function renderUsersAndAdmins(filterText = "") {
  document.getElementById("admins-list").innerHTML = state.admins
    .map(
      (a) => `
      <div class="chip">
        <span>🛡 <strong>${a.user_id}</strong></span>
        <button onclick="removeAdmin(${a.user_id})" title="Видалити">✕</button>
      </div>`
    )
    .join("") || "<span class='muted small'>Додаткових адмінів ще немає (активний лише власник)</span>";

  const now = Math.floor(Date.now() / 1000);
  const q = filterText.toLowerCase();
  const filtered = state.users.filter(
    (u) => !q || String(u.user_id).includes(q) || (u.ref_code || "").toLowerCase().includes(q)
  );

  document.getElementById("users-tbody").innerHTML = filtered
    .slice(0, 100)
    .map((u) => {
      const kDate =
        (u.kruzhki_until || 0) > now
          ? new Date(u.kruzhki_until * 1000).toLocaleDateString("uk-UA")
          : "—";
      const refLink = u.referred_by
        ? `<a href="#" onclick="jumpToTree(${u.referred_by}); return false;">${u.referred_by}</a>`
        : "—";
      return `
        <tr>
          <td><strong>${u.user_id}</strong></td>
          <td><code>${u.ref_code}</code></td>
          <td>${refLink}</td>
          <td><strong>${u.free_packs || 0}</strong></td>
          <td>${kDate}</td>
          <td>
            <button class="btn small secondary" onclick="grantFreePack(${u.user_id})">+1 Free пак</button>
            <button class="btn small secondary" onclick="jumpToTree(${u.user_id})">🌳 Дерево</button>
          </td>
        </tr>`;
    })
    .join("");
}

document.getElementById("users-filter").addEventListener("input", (e) => {
  renderUsersAndAdmins(e.target.value.trim());
});

document.getElementById("btn-add-admin").addEventListener("click", async () => {
  const inp = document.getElementById("new-admin-id");
  const uid = Number(inp.value.trim());
  if (!uid) return;
  await sb.from("admins").upsert({ user_id: uid, added_by: 0, created_at: Math.floor(Date.now() / 1000) });
  inp.value = "";
  await loadAllData();
  showToast(`✅ Адміна ${uid} додано`);
});

window.removeAdmin = async (uid) => {
  await sb.from("admins").delete().eq("user_id", uid);
  await loadAllData();
  showToast(`🗑 Адміна ${uid} видалено`);
};

window.grantFreePack = async (uid) => {
  const u = state.users.find((x) => Number(x.user_id) === Number(uid));
  const nextVal = (u?.free_packs || 0) + 1;
  await sb.from("users").update({ free_packs: nextVal }).eq("user_id", uid);
  await loadAllData();
  showToast(`🎁 Нараховано +1 пак для ${uid}`);
};

window.jumpToTree = (uid) => {
  document.querySelector('[data-tab="ref-tree"]').click();
  focusTreeUser(uid);
};

// --- 5. Історія покупок ---
function renderPurchases() {
  document.getElementById("purchases-tbody").innerHTML = state.purchases
    .slice(0, 100)
    .map((p) => {
      const dt = new Date((p.created_at || 0) * 1000).toLocaleString("uk-UA");
      let statusBadge = `<span class="badge ok">Оплачено</span>`;
      if (p.refunded === 1) statusBadge = `<span class="badge ref">Повернено</span>`;
      else if (p.is_free === 1) statusBadge = `<span class="badge warn">Безкоштовно</span>`;

      return `
        <tr>
          <td>#${p.id}</td>
          <td class="muted small">${dt}</td>
          <td>${p.user_id}</td>
          <td>${escapeHtml(p.item_name)}</td>
          <td><strong>${p.price} ⭐️</strong></td>
          <td>${statusBadge}</td>
        </tr>`;
    })
    .join("");
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

checkSession();
