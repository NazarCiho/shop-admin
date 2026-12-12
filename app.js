const SUPABASE_URL = "https://rqjlbslpnqnauymbvygf.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Svt8_atWtx3EHxI5gLOrfw_mZyhhMyA";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Векторные SVG-иконки для KPI карточек
const KPI_ICONS = {
  users: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  buyers: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`,
  stars: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  orders: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>`,
  gift: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>`,
  support: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
};

let state = {
  categories: [],
  items: [],
  users: [],
  purchases: [],
  admins: [],
  logs: [],
  tickets: [],
  selectedCatKey: null,
  activeTab: "dashboard",
  liveEnabled: true,
  lastSeenLogId: null,
  unreadLogs: 0,
  logTypeFilter: "all",
  logShowAllSteps: false,
  logSearch: "",
  supportFilter: "all",
  userSegment: "all",
  userSort: "last_active",
  userSearch: "",
  openedProfileUserId: null,
  profileLogFilter: "all",
};

// --- Toast ---
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add("hidden"), 3200);
}

// --- Форматирование пользователей и дат ---
function getUserMap() {
  const map = {};
  state.users.forEach((u) => {
    map[Number(u.user_id)] = u;
  });
  return map;
}

function getDisplayName(u, fallbackId) {
  if (!u) return `ID ${fallbackId}`;
  const full = [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
  if (full && u.username) return `${full} (@${u.username})`;
  if (full) return full;
  if (u.username) return `@${u.username}`;
  return `ID ${u.user_id}`;
}

function getShortName(u, fallbackId) {
  if (!u) return `ID ${fallbackId}`;
  const full = [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
  return full || (u.username ? `@${u.username}` : `ID ${u.user_id}`);
}

function renderAvatarHtml(u, sizeClass = "") {
  if (u && u.avatar_url) {
    return `<img src="${u.avatar_url}" class="avatar ${sizeClass}" alt="avatar" />`;
  }
  const name = u ? (u.first_name || u.username || String(u.user_id)) : "?";
  const letter = escapeHtml(name.replace(/^@/, "").charAt(0).toUpperCase() || "U");
  return `<div class="avatar-fallback ${sizeClass}">${letter}</div>`;
}

function formatDateTime(ts) {
  if (!ts) return "—";
  return new Date(ts * 1000).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatRelativeTime(ts) {
  if (!ts) return "нет данных";
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - ts);
  if (diff < 60) return "только что";
  if (diff < 3600) return `${Math.floor(diff / 60)} мин. назад`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ч. назад`;
  const days = Math.floor(diff / 86400);
  return `${days} дн. назад`;
}

function getActivityStatus(u) {
  const last = u.last_active_at || u.created_at || 0;
  const diff = Math.floor(Date.now() / 1000) - last;
  if (diff <= 86400) return { label: "Активен", cls: "ok", code: "active24" };
  if (diff <= 86400 * 7) return { label: "Недавно", cls: "gold", code: "recent" };
  return { label: "Спит >7д", cls: "ref", code: "sleeping" };
}

function getEventBadge(type) {
  const map = {
    register: { text: "Регистрация", cls: "ok" },
    screenshots: { text: "Скриншоты", cls: "purple" },
    support: { text: "Поддержка", cls: "blue" },
    purchase: { text: "Покупка ★", cls: "gold" },
    free_purchase: { text: "Бесплатный пак", cls: "ok" },
    admin_action: { text: "Админ", cls: "blue" },
    view_cat: { text: "Категория", cls: "neutral" },
    view_item: { text: "Просмотр", cls: "neutral" },
    buy_click: { text: "Клик оплаты", cls: "gold" },
    kruzhki: { text: "Кружки", cls: "purple" },
    nav: { text: "Навигация", cls: "neutral" },
  };
  const info = map[type] || { text: type, cls: "neutral" };
  return `<span class="badge ${info.cls}">${info.text}</span>`;
}

// --- Auth ---
async function checkSession() {
  const { data } = await sb.auth.getSession();
  if (data.session) {
    document.getElementById("auth-screen").classList.add("hidden");
    document.getElementById("app-screen").classList.remove("hidden");
    document.getElementById("admin-email-label").textContent = data.session.user.email;
    await loadAllData(true);
    startLivePolling();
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
    errEl.textContent = "Ошибка входа: " + error.message;
    return;
  }
  await checkSession();
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  await sb.auth.signOut();
  await checkSession();
});

// --- Tabs & Live Polling ---
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const target = btn.dataset.tab;
    state.activeTab = target;
    document.querySelectorAll(".tab-section").forEach((sec) => sec.classList.add("hidden"));
    document.getElementById(`tab-${target}`).classList.remove("hidden");

    if (target === "logs") {
      state.unreadLogs = 0;
      updateUnreadBadge();
    }
  });
});

function updateUnreadBadge() {
  const el = document.getElementById("logs-unread-badge");
  if (state.unreadLogs > 0) {
    el.textContent = `+${state.unreadLogs}`;
    el.classList.remove("hidden");
  } else {
    el.classList.add("hidden");
  }
}

function updateSupportBadge() {
  const openCount = state.tickets.filter((t) => t.status === "open").length;
  const el = document.getElementById("support-open-badge");
  if (openCount > 0) {
    el.textContent = openCount;
    el.classList.remove("hidden");
  } else {
    el.classList.add("hidden");
  }
}

document.getElementById("toggle-live-btn").addEventListener("click", () => {
  state.liveEnabled = !state.liveEnabled;
  const btn = document.getElementById("toggle-live-btn");
  const pill = document.getElementById("live-indicator");
  btn.textContent = `Live-режим: ${state.liveEnabled ? "ВКЛ" : "ВЫКЛ"}`;
  pill.classList.toggle("active", state.liveEnabled);
  pill.innerHTML = `<span class="live-dot"></span> ${state.liveEnabled ? "LIVE" : "PAUSE"}`;
});

function startLivePolling() {
  clearInterval(window._liveInterval);
  window._liveInterval = setInterval(async () => {
    if (!state.liveEnabled) return;
    const activeEl = document.activeElement;
    if (activeEl && activeEl.classList.contains("ticket-reply-input")) return;
    await loadAllData(false);
  }, 8000);
}

document.getElementById("refresh-all-btn").addEventListener("click", async () => {
  await loadAllData(false);
  showToast("Данные синхронизированы с Supabase");
});

// --- Load All Data ---
async function loadAllData(isInitial = false) {
  const [catsRes, itemsRes, usersRes, purchRes, admRes, logsRes, ticketsRes] = await Promise.all([
    sb.from("categories").select("*").order("sort_order", { ascending: true }),
    sb.from("items").select("*").order("sort_order", { ascending: true }),
    sb.from("users").select("*").order("created_at", { ascending: false }),
    sb.from("purchases").select("*").order("id", { ascending: false }),
    sb.from("admins").select("*").order("created_at", { ascending: true }),
    sb.from("bot_logs").select("*").order("id", { ascending: false }).limit(500),
    sb.from("support_tickets").select("*").order("id", { ascending: false }).limit(200),
  ]);

  const newLogs = logsRes.data || [];
  if (newLogs.length > 0) {
    const topId = newLogs[0].id;
    if (isInitial || state.lastSeenLogId === null) {
      state.lastSeenLogId = topId;
    } else if (topId > state.lastSeenLogId) {
      const freshCount = newLogs.filter((l) => l.id > state.lastSeenLogId && l.is_major === 1).length;
      state.lastSeenLogId = topId;
      if (freshCount > 0 && state.activeTab !== "logs") {
        state.unreadLogs += freshCount;
        updateUnreadBadge();
        showToast(`Новых событий в боте: +${freshCount}`);
      }
    }
  }

  state.categories = catsRes.data || [];
  state.items = itemsRes.data || [];
  state.users = usersRes.data || [];
  state.purchases = purchRes.data || [];
  state.admins = admRes.data || [];
  state.logs = newLogs;
  state.tickets = ticketsRes.data || [];

  document.getElementById("users-count-badge").textContent = state.users.length;
  updateSupportBadge();

  if (!state.selectedCatKey && state.categories.length > 0) {
    state.selectedCatKey = state.categories[0].cat_key;
  }

  renderDashboard();
  renderGlobalLogs();
  renderSupportTickets();
  renderUserCards();
  renderCatalog();
  populateRefSelect();
  renderPurchases();
  renderAdminsTab();

  if (state.openedProfileUserId) {
    renderUserProfileModal(state.openedProfileUserId);
  }
}

// --- 1. Dashboard & Analytics ---
function buildSplineSvg(days) {
  const width = 560;
  const height = 205;
  const padL = 18;
  const padR = 18;
  const padT = 28;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxVal = Math.max(10, ...days.map((d) => d.stars));

  const pts = days.map((d, i) => {
    const x = padL + (plotW / Math.max(1, days.length - 1)) * i;
    const y = padT + plotH - (d.stars / maxVal) * plotH;
    return { x, y, ...d };
  });

  // Плавная кривая Безье
  let linePath = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = (p0.x + p1.x) / 2;
    linePath += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }

  const baselineY = padT + plotH;
  const areaPath = `${linePath} L ${pts[pts.length - 1].x} ${baselineY} L ${pts[0].x} ${baselineY} Z`;

  const gridLines = [0, 0.33, 0.66, 1]
    .map((ratio) => {
      const y = padT + plotH * ratio;
      return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" class="chart-grid-line" />`;
    })
    .join("");

  const pointsHtml = pts
    .map(
      (p) => `
      <g>
        ${
          p.stars > 0
            ? `<text x="${p.x}" y="${p.y - 12}" text-anchor="middle" class="chart-val-text">${p.stars}★</text>`
            : ""
        }
        <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#111319" stroke="#f59e0b" stroke-width="2.5" class="chart-dot">
          <title>${p.label}: ${p.stars} ★</title>
        </circle>
        <text x="${p.x}" y="${height - 6}" text-anchor="middle" class="chart-axis-text">${p.label}</text>
      </g>`
    )
    .join("");

  return `
    <svg viewBox="0 0 ${width} ${height}" class="spline-svg" preserveAspectRatio="none">
      <defs>
        <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.34" />
          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0.0" />
        </linearGradient>
      </defs>
      ${gridLines}
      <path d="${areaPath}" fill="url(#revGrad)" />
      <path d="${linePath}" fill="none" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round" />
      ${pointsHtml}
    </svg>`;
}

function renderDashboard() {
  const now = Math.floor(Date.now() / 1000);
  const paidOrders = state.purchases.filter((p) => p.is_free === 0 && p.refunded === 0);
  const refundedOrders = state.purchases.filter((p) => p.refunded === 1);
  const freeOrders = state.purchases.filter((p) => p.is_free === 1);
  const totalStars = paidOrders.reduce((acc, p) => acc + (p.price || 0), 0);
  const refundedStars = refundedOrders.reduce((acc, p) => acc + (p.price || 0), 0);
  const uniqueBuyers = new Set(paidOrders.map((p) => p.user_id)).size;
  const activeKruzhki = state.users.filter((u) => (u.kruzhki_until || 0) > now).length;
  const active24h = state.users.filter((u) => now - (u.last_active_at || u.created_at || 0) <= 86400).length;
  const convRate = state.users.length ? ((uniqueBuyers / state.users.length) * 100).toFixed(1) : "0";
  const openTickets = state.tickets.filter((t) => t.status === "open").length;

  const cards = [
    { label: "Заработано Stars", val: `${totalStars} ★`, sub: `Возвратов: ${refundedStars} ★`, accent: "gold", icon: KPI_ICONS.stars },
    { label: "Всего пользователей", val: state.users.length, sub: `Активных за 24ч: ${active24h}`, accent: "sky", icon: KPI_ICONS.users },
    { label: "Покупатели", val: uniqueBuyers, sub: `Конверсия: ${convRate}%`, accent: "emerald", icon: KPI_ICONS.buyers },
    { label: "Оплаченных заказов", val: paidOrders.length, sub: `Ср. чек: ${paidOrders.length ? Math.round(totalStars / paidOrders.length) : 0} ★`, accent: "emerald", icon: KPI_ICONS.orders },
    { label: "Бесплатные паки", val: freeOrders.length, sub: `Подписок Кружки: ${activeKruzhki}`, accent: "violet", icon: KPI_ICONS.gift },
    { label: "Открытых тикетов", val: openTickets, sub: openTickets > 0 ? "Требуют ответа" : "Очередь пуста", accent: "coral", icon: KPI_ICONS.support },
  ];

  document.getElementById("stats-cards").innerHTML = cards
    .map(
      (c) => `
      <div class="stat-card accent-${c.accent}">
        <div class="stat-top">
          <span class="stat-label">${c.label}</span>
          <span class="stat-icon ${c.accent}">${c.icon}</span>
        </div>
        <div class="stat-value">${c.val}</div>
        <div class="stat-sub">${c.sub}</div>
      </div>`
    )
    .join("");

  // График выручки за 7 дней
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const startTs = Math.floor(d.getTime() / 1000);
    const endTs = startTs + 86400;
    const sumStars = paidOrders
      .filter((p) => p.created_at >= startTs && p.created_at < endTs)
      .reduce((acc, p) => acc + (p.price || 0), 0);
    days.push({
      label: d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" }),
      stars: sumStars,
    });
  }
  const total7d = days.reduce((acc, d) => acc + d.stars, 0);
  document.getElementById("chart-7d-total").textContent = `${total7d} ★ за 7 дн.`;
  document.getElementById("revenue-chart").innerHTML = buildSplineSvg(days);

  // Воронка конверсии
  const totalUsersCount = state.users.length;
  const openedCatUsers = new Set(
    state.logs.filter((l) => l.event_type === "view_cat" || l.event_type === "view_item").map((l) => l.user_id)
  ).size;
  const clickedBuyUsers = new Set(
    state.logs.filter((l) => l.event_type === "buy_click" || l.event_type === "purchase").map((l) => l.user_id)
  ).size;

  const funnelSteps = [
    { name: "Запустили бота (/start)", count: totalUsersCount, color: "linear-gradient(90deg, #38bdf8, #818cf8)" },
    { name: "Смотрели каталог", count: Math.max(openedCatUsers, uniqueBuyers), color: "linear-gradient(90deg, #818cf8, #a78bfa)" },
    { name: "Нажали «Купить»", count: Math.max(clickedBuyUsers, uniqueBuyers), color: "linear-gradient(90deg, #f59e0b, #fb7185)" },
    { name: "Оплатили заказ", count: uniqueBuyers, color: "linear-gradient(90deg, #22c55e, #34d399)" },
  ];
  const baseFunnel = Math.max(1, totalUsersCount);
  document.getElementById("funnel-box").innerHTML = funnelSteps
    .map((s) => {
      const pct = Math.min(100, Math.round((s.count / baseFunnel) * 100));
      return `
        <div class="funnel-row">
          <div class="funnel-top">
            <span class="funnel-name">${s.name}</span>
            <span class="funnel-nums">${s.count} чел. · ${pct}%</span>
          </div>
          <div class="funnel-track"><div class="funnel-bar" style="width: ${pct}%; background: ${s.color};"></div></div>
        </div>`;
    })
    .join("");

  // Топ-5 товаров
  const itemSales = {};
  paidOrders.forEach((p) => {
    if (!itemSales[p.item_name]) itemSales[p.item_name] = { count: 0, stars: 0 };
    itemSales[p.item_name].count += 1;
    itemSales[p.item_name].stars += p.price || 0;
  });
  const topItems = Object.entries(itemSales)
    .sort((a, b) => b[1].stars - a[1].stars)
    .slice(0, 5);
  const maxItemStars = topItems.length ? Math.max(1, topItems[0][1].stars) : 1;

  document.getElementById("top-items-list").innerHTML =
    topItems.length > 0
      ? topItems
          .map(([name, st], i) => {
            const widthPct = Math.round((st.stars / maxItemStars) * 100);
            return `
            <div class="rank-item">
              <div class="rank-fill" style="width:${widthPct}%"></div>
              <div class="rank-left">
                <span class="rank-pos top-${i + 1}">${i + 1}</span>
                <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(name)}</span>
              </div>
              <div class="rank-right">
                <span class="badge gold">${st.count} шт. · ${st.stars} ★</span>
              </div>
            </div>`;
          })
          .join("")
      : "<p class='muted small'>Пока нет оплаченных заказов</p>";

  // Топ-5 рефоводов
  const userMap = getUserMap();
  const refCounts = {};
  state.users.forEach((u) => {
    if (u.referred_by) refCounts[u.referred_by] = (refCounts[u.referred_by] || 0) + 1;
  });
  const topRefs = Object.entries(refCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const maxRef = topRefs.length ? Math.max(1, topRefs[0][1]) : 1;

  document.getElementById("top-referrers-list").innerHTML =
    topRefs.length > 0
      ? topRefs
          .map(([uid, cnt], i) => {
            const u = userMap[Number(uid)];
            const widthPct = Math.round((cnt / maxRef) * 100);
            return `
            <div class="rank-item" style="cursor:pointer" onclick="openUserProfile(${uid})">
              <div class="rank-fill" style="width:${widthPct}%; background: linear-gradient(90deg, rgba(56,189,248,0.1), transparent);"></div>
              <div class="rank-left">
                <span class="rank-pos top-${i + 1}">${i + 1}</span>
                <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(getDisplayName(u, uid))}</span>
              </div>
              <div class="rank-right">
                <span class="badge blue">${cnt} реф.</span>
              </div>
            </div>`;
          })
          .join("")
      : "<p class='muted small'>Пока нет рефералов</p>";
}

// --- 2. Общие логи бота ---
document.querySelectorAll("#logs-type-pills .pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    document.querySelectorAll("#logs-type-pills .pill").forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    state.logTypeFilter = pill.dataset.type;
    renderGlobalLogs();
  });
});

document.getElementById("logs-show-all-steps").addEventListener("change", (e) => {
  state.logShowAllSteps = e.target.checked;
  renderGlobalLogs();
});

document.getElementById("logs-search").addEventListener("input", (e) => {
  state.logSearch = e.target.value.trim().toLowerCase();
  renderGlobalLogs();
});

function renderGlobalLogs() {
  const userMap = getUserMap();
  const feedEl = document.getElementById("global-logs-feed");

  let list = state.logs;
  if (!state.logShowAllSteps && state.logTypeFilter === "all") {
    list = list.filter((l) => l.is_major === 1);
  }
  if (state.logTypeFilter !== "all") {
    list = list.filter((l) => l.event_type === state.logTypeFilter);
  }
  if (state.logSearch) {
    list = list.filter((l) => {
      const u = userMap[Number(l.user_id)];
      const uStr = u ? `${u.user_id} ${u.username || ""} ${u.first_name || ""} ${u.last_name || ""}` : String(l.user_id);
      return (
        (l.title || "").toLowerCase().includes(state.logSearch) ||
        (l.details || "").toLowerCase().includes(state.logSearch) ||
        uStr.toLowerCase().includes(state.logSearch)
      );
    });
  }

  if (list.length === 0) {
    feedEl.innerHTML = "<p class='muted' style='padding: 24px; text-align:center;'>Логов по выбранному фильтру пока нет.</p>";
    return;
  }

  feedEl.innerHTML = list
    .slice(0, 120)
    .map((l) => {
      const u = userMap[Number(l.user_id)];
      const uLabel = getDisplayName(u, l.user_id);
      const hasDup = (l.details || "").includes("Дубликатов:");
      return `
        <div class="log-card ${hasDup ? "dup-alert" : ""}">
          <div class="log-left">
            <div style="cursor:pointer" onclick="openUserProfile(${l.user_id})">${renderAvatarHtml(u)}</div>
            <div class="log-body">
              <div class="log-title">${escapeHtml(l.title)}</div>
              <div class="log-meta">
                ${getEventBadge(l.event_type)}
                ${hasDup ? `<span class="badge ref">Дубликат!</span>` : ""}
                <a class="user-link" onclick="openUserProfile(${l.user_id})">${escapeHtml(uLabel)}</a>
                ${l.details ? `<span>· ${escapeHtml(l.details)}</span>` : ""}
              </div>
            </div>
          </div>
          <div class="muted small mono" style="white-space:nowrap; text-align:right;">
            <div>${formatRelativeTime(l.created_at)}</div>
            <div style="font-size:11px; opacity:0.7;">${formatDateTime(l.created_at)}</div>
          </div>
        </div>`;
    })
    .join("");
}

// --- 3. Поддержка (Тикеты) ---
document.querySelectorAll("#support-filter-pills .pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    document.querySelectorAll("#support-filter-pills .pill").forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    state.supportFilter = pill.dataset.sfilter;
    renderSupportTickets();
  });
});

function renderSupportTickets() {
  const userMap = getUserMap();
  const container = document.getElementById("support-tickets-list");

  let list = [...state.tickets];
  if (state.supportFilter !== "all") {
    list = list.filter((t) => t.status === state.supportFilter);
  }
  list.sort((a, b) => {
    if (a.status === "open" && b.status !== "open") return -1;
    if (a.status !== "open" && b.status === "open") return 1;
    return b.id - a.id;
  });

  if (list.length === 0) {
    container.innerHTML = "<div class='card'><p class='muted' style='text-align:center;'>Обращений в поддержку пока нет.</p></div>";
    return;
  }

  container.innerHTML = list
    .map((t) => {
      const u = userMap[Number(t.user_id)];
      const isOpen = t.status === "open";
      const statusBadge = isOpen
        ? `<span class="badge ref"><span class="status-dot"></span> Ожидает ответа</span>`
        : `<span class="badge ok"><span class="status-dot"></span> Отвечено</span>`;

      return `
        <div class="ticket-card ${isOpen ? "open" : "answered"}">
          <div class="ticket-top">
            <div class="ticket-user" onclick="openUserProfile(${t.user_id})">
              ${renderAvatarHtml(u)}
              <div>
                <div class="user-link">${escapeHtml(getDisplayName(u, t.user_id))}</div>
                <div class="muted small mono">Тикет #${t.id} · ${formatDateTime(t.created_at)} (${formatRelativeTime(t.created_at)})</div>
              </div>
            </div>
            <div style="display:flex; gap:8px; align-items:center;">
              ${statusBadge}
              <button class="btn small secondary" onclick="openDmModal(${t.user_id})">Написать лично</button>
            </div>
          </div>

          <div class="ticket-question">${escapeHtml(t.question_text)}</div>

          ${
            t.reply_text
              ? `<div class="ticket-reply-box">
                  <div class="muted small mono" style="margin-bottom:4px;">Ответ поддержки · ${formatDateTime(t.replied_at)}</div>
                  ${escapeHtml(t.reply_text)}
                </div>`
              : ""
          }

          ${
            isOpen
              ? `<div class="ticket-reply-form">
                  <textarea id="ticket-reply-input-${t.id}" class="ticket-reply-input" rows="2" placeholder="Напишите ответ пользователю..."></textarea>
                  <button class="btn primary" onclick="sendTicketReply(${t.id}, ${t.user_id})">Отправить ответ</button>
                </div>`
              : ""
          }
        </div>`;
    })
    .join("");
}

window.sendTicketReply = async (ticketId, userId) => {
  const inputEl = document.getElementById(`ticket-reply-input-${ticketId}`);
  const replyText = (inputEl?.value || "").trim();
  if (!replyText) {
    showToast("Введите текст ответа");
    return;
  }
  const now = Math.floor(Date.now() / 1000);

  await sb
    .from("support_tickets")
    .update({ status: "answered", reply_text: replyText, replied_by: 0, replied_at: now })
    .eq("id", ticketId);

  await sb.from("bot_outbox").insert({
    user_id: userId,
    message_text: replyText,
    kind: "ticket_reply",
    ticket_id: ticketId,
    status: "pending",
    created_at: now,
  });

  await sb.from("bot_logs").insert({
    user_id: userId,
    event_type: "support",
    is_major: 1,
    title: `Ответ на тикет #${ticketId} (ID ${userId}) через веб-панель`,
    details: replyText.slice(0, 120),
    created_at: now,
  });

  await loadAllData(false);
  showToast(`Ответ на тикет #${ticketId} отправлен в Telegram`);
};

// --- 4. Карточки пользователей ---
document.querySelectorAll("#users-segment-pills .pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    document.querySelectorAll("#users-segment-pills .pill").forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    state.userSegment = pill.dataset.seg;
    renderUserCards();
  });
});

document.getElementById("users-sort").addEventListener("change", (e) => {
  state.userSort = e.target.value;
  renderUserCards();
});

document.getElementById("users-filter").addEventListener("input", (e) => {
  state.userSearch = e.target.value.trim().toLowerCase();
  renderUserCards();
});

function renderUserCards() {
  const now = Math.floor(Date.now() / 1000);

  const statsByUid = {};
  state.users.forEach((u) => {
    statsByUid[u.user_id] = { paidCount: 0, spentStars: 0, freeCount: 0, refsCount: 0 };
  });
  state.users.forEach((u) => {
    if (u.referred_by && statsByUid[u.referred_by]) {
      statsByUid[u.referred_by].refsCount += 1;
    }
  });
  state.purchases.forEach((p) => {
    if (!statsByUid[p.user_id]) return;
    if (p.refunded === 0 && p.is_free === 0) {
      statsByUid[p.user_id].paidCount += 1;
      statsByUid[p.user_id].spentStars += p.price || 0;
    } else if (p.is_free === 1) {
      statsByUid[p.user_id].freeCount += 1;
    }
  });

  let filtered = state.users.filter((u) => {
    const st = statsByUid[u.user_id];
    const act = getActivityStatus(u);

    if (state.userSegment === "active24" && act.code !== "active24") return false;
    if (state.userSegment === "sleeping" && act.code !== "sleeping") return false;
    if (state.userSegment === "buyers" && st.paidCount === 0) return false;
    if (state.userSegment === "referrers" && st.refsCount === 0) return false;
    if (state.userSegment === "kruzhki" && (u.kruzhki_until || 0) <= now) return false;

    if (state.userSearch) {
      const hay = `${u.user_id} ${u.username || ""} ${u.first_name || ""} ${u.last_name || ""} ${u.ref_code || ""}`.toLowerCase();
      if (!hay.includes(state.userSearch)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    const sa = statsByUid[a.user_id];
    const sbSt = statsByUid[b.user_id];
    if (state.userSort === "last_active") return (b.last_active_at || b.created_at || 0) - (a.last_active_at || a.created_at || 0);
    if (state.userSort === "newest") return (b.created_at || 0) - (a.created_at || 0);
    if (state.userSort === "spent") return sbSt.spentStars - sa.spentStars;
    if (state.userSort === "refs") return sbSt.refsCount - sa.refsCount;
    return 0;
  });

  const gridEl = document.getElementById("users-cards-grid");
  if (filtered.length === 0) {
    gridEl.innerHTML = "<p class='muted'>Пользователи не найдены.</p>";
    return;
  }

  gridEl.innerHTML = filtered
    .slice(0, 120)
    .map((u) => {
      const st = statsByUid[u.user_id];
      const act = getActivityStatus(u);
      const fullName = [u.first_name, u.last_name].filter(Boolean).join(" ").trim() || "Без имени";
      const nickLine = u.username ? `@${escapeHtml(u.username)} · ${u.user_id}` : `ID ${u.user_id}`;

      return `
        <div class="user-card" onclick="openUserProfile(${u.user_id})">
          <div class="user-card-top">
            ${renderAvatarHtml(u)}
            <div class="user-card-info">
              <div class="user-card-name">${escapeHtml(fullName)}</div>
              <div class="user-card-sub">${nickLine}</div>
            </div>
            <span class="badge ${act.cls}"><span class="status-dot"></span> ${act.label}</span>
          </div>

          <div class="user-card-metrics">
            <div>
              <div class="uc-metric-val">${st.paidCount}</div>
              <div class="uc-metric-lbl">Покупок</div>
            </div>
            <div>
              <div class="uc-metric-val" style="color:var(--gold);">${st.spentStars}★</div>
              <div class="uc-metric-lbl">Траты</div>
            </div>
            <div>
              <div class="uc-metric-val">${st.refsCount}</div>
              <div class="uc-metric-lbl">Рефералы</div>
            </div>
            <div>
              <div class="uc-metric-val">${u.free_packs || 0}</div>
              <div class="uc-metric-lbl">Free паки</div>
            </div>
          </div>

          <div class="user-card-footer mono">
            <span>Вход: ${new Date((u.created_at || 0) * 1000).toLocaleDateString("ru-RU")}</span>
            <span>Был: ${formatRelativeTime(u.last_active_at || u.created_at)}</span>
          </div>
        </div>`;
    })
    .join("");
}

// --- Полный профиль пользователя (Modal) ---
function closeUserProfile() {
  state.openedProfileUserId = null;
  document.getElementById("user-profile-modal").classList.add("hidden");
}

window.openUserProfile = (userId) => {
  state.openedProfileUserId = Number(userId);
  state.profileLogFilter = "all";
  document.querySelectorAll("#profile-log-filter .pill").forEach((p, idx) => {
    p.classList.toggle("active", idx === 0);
  });
  renderUserProfileModal(Number(userId));
  document.getElementById("user-profile-modal").classList.remove("hidden");
};

document.getElementById("btn-close-profile").addEventListener("click", closeUserProfile);

document.getElementById("user-profile-modal").addEventListener("click", (e) => {
  if (e.target.id === "user-profile-modal") closeUserProfile();
});

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!document.getElementById("dm-modal").classList.contains("hidden")) {
    document.getElementById("dm-modal").classList.add("hidden");
  } else if (!document.getElementById("item-modal").classList.contains("hidden")) {
    document.getElementById("item-modal").classList.add("hidden");
  } else if (!document.getElementById("user-profile-modal").classList.contains("hidden")) {
    closeUserProfile();
  }
});

document.querySelectorAll("#profile-log-filter .pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    document.querySelectorAll("#profile-log-filter .pill").forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    state.profileLogFilter = pill.dataset.pfilter;
    if (state.openedProfileUserId) renderUserProfileModal(state.openedProfileUserId);
  });
});

function renderUserProfileModal(userId) {
  const userMap = getUserMap();
  const u = userMap[Number(userId)];
  if (!u) return;

  const now = Math.floor(Date.now() / 1000);
  const act = getActivityStatus(u);
  const fullName = [u.first_name, u.last_name].filter(Boolean).join(" ").trim() || "Без имени";
  const isAdm = state.admins.some((a) => Number(a.user_id) === Number(userId));

  const cooldownRem = Math.max(0, 86400 - (now - (u.last_free_request_at || 0)));
  const cooldownText =
    cooldownRem > 0
      ? `<span class="badge gold">Лимит Free: ${Math.floor(cooldownRem / 3600)}ч ${Math.floor((cooldownRem % 3600) / 60)}м</span>`
      : `<span class="badge ok">Free заявка открыта</span>`;

  document.getElementById("profile-header-box").innerHTML = `
    ${renderAvatarHtml(u, "lg")}
    <div>
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <h2 style="font-size:20px; letter-spacing:-0.02em;">${escapeHtml(fullName)}</h2>
        <span class="badge ${act.cls}"><span class="status-dot"></span> ${act.label}</span>
        ${isAdm ? `<span class="badge purple">Админ</span>` : ""}
        ${cooldownText}
      </div>
      <div class="muted small" style="margin-top:6px; display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
        ${u.username ? `<a href="https://t.me/${u.username}" target="_blank" class="user-link">@${escapeHtml(u.username)}</a>` : `<span>Без username</span>`}
        <span>· ID <code>${u.user_id}</code></span>
        <button class="btn small secondary" onclick="copyText('${u.user_id}')">Копировать ID</button>
      </div>
    </div>
  `;

  const referrer = u.referred_by ? userMap[Number(u.referred_by)] : null;
  const refParentHtml = u.referred_by
    ? `<a class="user-link" onclick="openUserProfile(${u.referred_by})">${escapeHtml(getDisplayName(referrer, u.referred_by))}</a>`
    : "Прямой переход";

  document.getElementById("profile-meta-bar").innerHTML = `
    <div><strong>Первый вход:</strong> <span class="mono">${formatDateTime(u.created_at)}</span></div>
    <div><strong>Активность:</strong> <span class="mono">${formatDateTime(u.last_active_at || u.created_at)}</span> (${formatRelativeTime(u.last_active_at || u.created_at)})</div>
    <div><strong>Пригласил:</strong> ${refParentHtml}</div>
    <div><strong>Реф-код:</strong> <code>${u.ref_code || "—"}</code></div>
  `;

  const userPurchases = state.purchases.filter((p) => Number(p.user_id) === Number(userId));
  const paidOrders = userPurchases.filter((p) => p.is_free === 0 && p.refunded === 0);
  const freeOrders = userPurchases.filter((p) => p.is_free === 1);
  const spentStars = paidOrders.reduce((acc, p) => acc + (p.price || 0), 0);
  const invitedCount = state.users.filter((x) => Number(x.referred_by) === Number(userId)).length;
  const kruzhkiActive = (u.kruzhki_until || 0) > now;
  const kruzhkiLabel = kruzhkiActive ? `До ${new Date(u.kruzhki_until * 1000).toLocaleDateString("ru-RU")}` : "Нет";

  document.getElementById("profile-stats-grid").innerHTML = `
    <div class="p-stat-box"><div class="p-stat-val">${paidOrders.length}</div><div class="p-stat-lbl">Платных покупок</div></div>
    <div class="p-stat-box"><div class="p-stat-val" style="color:var(--gold);">${spentStars} ★</div><div class="p-stat-lbl">Потрачено Stars</div></div>
    <div class="p-stat-box"><div class="p-stat-val">${freeOrders.length}</div><div class="p-stat-lbl">Забрано Free</div></div>
    <div class="p-stat-box"><div class="p-stat-val">${u.free_packs || 0}</div><div class="p-stat-lbl">Баланс Free</div></div>
    <div class="p-stat-box"><div class="p-stat-val">${invitedCount}</div><div class="p-stat-lbl">Рефералов</div></div>
    <div class="p-stat-box"><div class="p-stat-val" style="font-size:14px;">${kruzhkiLabel}</div><div class="p-stat-lbl">Кружки</div></div>
  `;

  document.getElementById("profile-actions-bar").innerHTML = `
    <button class="btn small primary" onclick="openDmModal(${u.user_id})">Написать лично</button>
    <button class="btn small secondary" onclick="grantFreePack(${u.user_id})">+1 Free пак</button>
    <button class="btn small secondary" onclick="grantKruzhkiDays(${u.user_id}, 30)">+30 дн. Кружки</button>
    ${cooldownRem > 0 ? `<button class="btn small secondary" onclick="resetFreeCooldown(${u.user_id})">Сбросить лимит 24ч</button>` : ""}
    <button class="btn small secondary" onclick="jumpToTreeFromProfile(${u.user_id})">В дереве рефералов</button>
    ${
      isAdm
        ? `<button class="btn small danger-outline" onclick="removeAdmin(${u.user_id})">Снять админку</button>`
        : `<button class="btn small secondary" onclick="makeUserAdmin(${u.user_id})">Назначить админом</button>`
    }
  `;

  let uLogs = state.logs.filter((l) => Number(l.user_id) === Number(userId));
  if (state.profileLogFilter === "major") {
    uLogs = uLogs.filter((l) => l.is_major === 1);
  } else if (state.profileLogFilter === "nav") {
    uLogs = uLogs.filter((l) => ["nav", "view_cat", "view_item", "kruzhki"].includes(l.event_type));
  } else if (state.profileLogFilter === "purchase") {
    uLogs = uLogs.filter((l) => ["purchase", "free_purchase", "buy_click"].includes(l.event_type));
  }

  const timelineEl = document.getElementById("profile-logs-list");
  if (uLogs.length === 0) {
    timelineEl.innerHTML = "<p class='muted small' style='padding:12px;'>Записей действий пока нет.</p>";
    return;
  }

  timelineEl.innerHTML = uLogs
    .map((l) => {
      const cls = l.event_type === "purchase" ? "purchase" : l.is_major === 1 ? "major" : "";
      return `
        <div class="timeline-item ${cls}">
          <div>
            ${getEventBadge(l.event_type)}
            <span style="margin-left:7px;">${escapeHtml(l.title)}</span>
            ${l.details ? `<span class="muted small"> — ${escapeHtml(l.details)}</span>` : ""}
          </div>
          <span class="muted small mono" style="white-space:nowrap;">${formatDateTime(l.created_at)}</span>
        </div>`;
    })
    .join("");
}

// --- Личное сообщение пользователю (DM Modal) ---
window.openDmModal = (userId) => {
  const userMap = getUserMap();
  const u = userMap[Number(userId)];
  document.getElementById("dm-target-uid").value = userId;
  document.getElementById("dm-recipient-label").textContent = `Получатель: ${getDisplayName(u, userId)} (ID ${userId})`;
  document.getElementById("dm-message-text").value = "";
  document.getElementById("dm-modal").classList.remove("hidden");
  document.getElementById("dm-message-text").focus();
};

document.getElementById("btn-close-dm").addEventListener("click", () => {
  document.getElementById("dm-modal").classList.add("hidden");
});

document.getElementById("dm-modal").addEventListener("click", (e) => {
  if (e.target.id === "dm-modal") document.getElementById("dm-modal").classList.add("hidden");
});

document.getElementById("dm-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const uid = Number(document.getElementById("dm-target-uid").value);
  const text = document.getElementById("dm-message-text").value.trim();
  if (!uid || !text) return;

  const now = Math.floor(Date.now() / 1000);
  await sb.from("bot_outbox").insert({
    user_id: uid,
    message_text: text,
    kind: "dm",
    status: "pending",
    created_at: now,
  });

  await sb.from("bot_logs").insert({
    user_id: uid,
    event_type: "admin_action",
    is_major: 1,
    title: `Личное сообщение пользователю ID ${uid} из веб-панели`,
    details: text.slice(0, 120),
    created_at: now,
  });

  document.getElementById("dm-modal").classList.add("hidden");
  await loadAllData(false);
  showToast(`Сообщение отправлено в Telegram (ID ${uid})`);
});

window.copyText = (txt) => {
  navigator.clipboard.writeText(String(txt));
  showToast(`Скопировано: ${txt}`);
};

window.resetFreeCooldown = async (uid) => {
  await sb.from("users").update({ last_free_request_at: 0 }).eq("user_id", uid);
  await loadAllData(false);
  showToast(`Лимит 24ч на Free пак сброшен для ${uid}`);
};

window.grantFreePack = async (uid) => {
  const u = state.users.find((x) => Number(x.user_id) === Number(uid));
  const nextVal = (u?.free_packs || 0) + 1;
  await sb.from("users").update({ free_packs: nextVal }).eq("user_id", uid);
  await sb.from("bot_logs").insert({
    user_id: uid,
    event_type: "admin_action",
    is_major: 1,
    title: `Администратор начислил +1 бесплатный пак пользователю ID ${uid}`,
    details: "Через веб-панель",
    created_at: Math.floor(Date.now() / 1000),
  });
  await loadAllData(false);
  showToast(`Начислен +1 пак для ${uid}`);
};

window.grantKruzhkiDays = async (uid, days) => {
  const now = Math.floor(Date.now() / 1000);
  const u = state.users.find((x) => Number(x.user_id) === Number(uid));
  const base = Math.max(now, u?.kruzhki_until || 0);
  await sb.from("users").update({ kruzhki_until: base + days * 86400 }).eq("user_id", uid);
  await sb.from("bot_logs").insert({
    user_id: uid,
    event_type: "admin_action",
    is_major: 1,
    title: `Администратор продлил подписку «Кружки» на ${days} дн. (ID ${uid})`,
    details: "Через веб-панель",
    created_at: now,
  });
  await loadAllData(false);
  showToast(`Подписка продлена на ${days} дней`);
};

window.makeUserAdmin = async (uid) => {
  await sb.from("admins").upsert({ user_id: uid, added_by: 0, created_at: Math.floor(Date.now() / 1000) });
  await loadAllData(false);
  showToast(`Пользователь ${uid} назначен админом`);
};

window.jumpToTreeFromProfile = (uid) => {
  closeUserProfile();
  document.querySelector('[data-tab="ref-tree"]').click();
  focusTreeUser(uid);
};

// --- 5. Catalog & Ordering ---
function renderCatalog() {
  const catList = document.getElementById("categories-list");
  catList.innerHTML = state.categories
    .map((c) => {
      const count = state.items.filter((i) => i.cat_key === c.cat_key).length;
      const active = c.cat_key === state.selectedCatKey ? "active" : "";
      return `
        <li class="cat-item ${active}" onclick="selectCategory('${c.cat_key}')">
          <span>${escapeHtml(c.title)}</span>
          <span class="nav-count">${count}</span>
        </li>`;
    })
    .join("");

  const currentCat = state.categories.find((c) => c.cat_key === state.selectedCatKey);
  const tbody = document.getElementById("items-tbody");

  if (!currentCat) {
    document.getElementById("current-cat-title").textContent = "Выберите категорию";
    tbody.innerHTML = "";
    return;
  }

  document.getElementById("current-cat-title").textContent = currentCat.title;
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
          ? `<span class="badge ok">${filesCount} файлов</span>`
          : `<span class="badge gold">Нет медиа</span>`;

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
          <td class="mono"><strong style="color:var(--gold);">${it.price} ★</strong></td>
          <td>${mediaBadge}</td>
          <td>
            <div style="display:flex; gap:6px;">
              <button class="btn small secondary" onclick="openEditItemModal('${it.id}')">Изменить</button>
              <button class="btn small danger-outline" onclick="deleteItem('${it.id}')">Удалить</button>
            </div>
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
  await loadAllData(false);
  showToast(`Позиция изменена на #${newIdx + 1}`);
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

document.getElementById("btn-new-cat").addEventListener("click", async () => {
  const title = prompt("Введите название новой категории:");
  if (!title || !title.trim()) return;
  const catKey = "cat_" + Math.random().toString(36).substring(2, 7);
  const nextOrder = state.categories.length;
  await sb.from("categories").insert({ cat_key: catKey, title: title.trim(), sort_order: nextOrder });
  state.selectedCatKey = catKey;
  await loadAllData(false);
  showToast("Категория создана");
});

document.getElementById("btn-rename-cat").addEventListener("click", async () => {
  const currentCat = state.categories.find((c) => c.cat_key === state.selectedCatKey);
  if (!currentCat) return;
  const title = prompt("Новое название категории:", currentCat.title);
  if (!title || !title.trim()) return;
  await sb.from("categories").update({ title: title.trim() }).eq("cat_key", currentCat.cat_key);
  await loadAllData(false);
  showToast("Категория переименована");
});

document.getElementById("btn-delete-cat").addEventListener("click", async () => {
  const currentCat = state.categories.find((c) => c.cat_key === state.selectedCatKey);
  if (!currentCat) return;
  if (!confirm(`Удалить категорию «${currentCat.title}» и все товары в ней?`)) return;
  await sb.from("items").delete().eq("cat_key", currentCat.cat_key);
  await sb.from("categories").delete().eq("cat_key", currentCat.cat_key);
  state.selectedCatKey = null;
  await loadAllData(false);
  showToast("Категория удалена");
});

function fillCatSelect(selectedKey) {
  const sel = document.getElementById("edit-item-cat");
  sel.innerHTML = state.categories
    .map((c) => `<option value="${c.cat_key}" ${c.cat_key === selectedKey ? "selected" : ""}>${escapeHtml(c.title)}</option>`)
    .join("");
}

document.getElementById("btn-new-item").addEventListener("click", () => {
  if (!state.selectedCatKey) return alert("Сначала создайте категорию!");
  document.getElementById("modal-title").textContent = "Новый товар";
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

  document.getElementById("modal-title").textContent = "Редактирование товара";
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
  await loadAllData(false);
  await reorderCategoryItems(catKey, targetId, desiredPos);
  await loadAllData(false);

  document.getElementById("item-modal").classList.add("hidden");
  showToast("Товар сохранён");
});

window.deleteItem = async (itemId) => {
  if (!confirm("Удалить этот товар?")) return;
  await sb.from("items").delete().eq("id", itemId);
  await loadAllData(false);
  showToast("Товар удалён");
};

// --- 6. Визуальное дерево рефералов ---
function populateRefSelect() {
  const select = document.getElementById("ref-user-select");
  const curVal = select.value;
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
      return `<option value="${u.user_id}">${escapeHtml(getDisplayName(u, u.user_id))} | Код: ${u.ref_code} (Пригласил: ${cnt})</option>`;
    })
    .join("");

  if (curVal && sorted.some((u) => String(u.user_id) === String(curVal))) {
    select.value = curVal;
  } else if (sorted.length > 0 && !document.getElementById("ref-search-input").value) {
    renderReferralTree(sorted[0].user_id);
  }
}

document.getElementById("btn-build-tree").addEventListener("click", () => {
  const raw = document.getElementById("ref-search-input").value.trim().replace(/^@/, "");
  if (raw) {
    const found = state.users.find(
      (u) =>
        String(u.user_id) === raw ||
        (u.ref_code || "").toLowerCase() === raw.toLowerCase() ||
        (u.username || "").toLowerCase() === raw.toLowerCase()
    );
    if (!found) {
      showToast("Пользователь не найден");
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
    container.innerHTML = "<p class='muted'>Пользователь не найден</p>";
    return;
  }

  const userStats = {};
  state.purchases.forEach((p) => {
    if (p.is_free === 0 && p.refunded === 0 && p.item_id !== "kruzhki_sub") {
      if (!userStats[p.user_id]) userStats[p.user_id] = { count: 0, stars: 0 };
      userStats[p.user_id].count += 1;
      userStats[p.user_id].stars += p.price || 0;
    }
  });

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
            <div class="node-card" onclick="focusTreeUser(${child.user_id})">
              ${renderAvatarHtml(child, "sm")}
              <div class="node-id">${escapeHtml(getShortName(child, child.user_id))}</div>
              <div class="node-meta">${child.username ? `@${escapeHtml(child.username)} · ` : ""}${child.user_id}</div>
              <div class="node-meta">L${depth + 1} · Куплено: <b>${st.count}</b> (${st.stars}★)</div>
              <button class="btn small secondary" style="margin-top:4px;" onclick="event.stopPropagation(); openUserProfile(${child.user_id})">Профиль</button>
            </div>
            ${subTree}
          </li>`;
      })
      .join("");

    return `<ul>${itemsHtml}</ul>`;
  }

  const rootStats = userStats[rootUser.user_id] || { count: 0, stars: 0 };
  const childrenTree = buildSubtreeHtml(rootUser.user_id, 0);

  let upstreamHtml = "";
  if (rootUser.referred_by) {
    const parent = state.users.find((u) => Number(u.user_id) === Number(rootUser.referred_by));
    upstreamHtml = `
      <div style="text-align:center; margin-bottom: 14px;">
        <div class="node-card upstream-node" onclick="focusTreeUser(${rootUser.referred_by})">
          <div class="node-meta">Пригласил:</div>
          <div class="node-id">${escapeHtml(getDisplayName(parent, rootUser.referred_by))}</div>
        </div>
        <div style="color: var(--muted); font-size: 16px; margin-top: 4px;">↓</div>
      </div>`;
  }

  summaryEl.innerHTML = `
    <span class="badge ok">Всего в ветке: ${totalDescendants} чел.</span>
    <span class="badge gold">Оплаченных паков 1-й линии: ${totalRefPaidPacks} (наград: ${Math.floor(totalRefPaidPacks / 3)})</span>
    <span class="badge blue">Доступно free-паков: ${rootUser.free_packs || 0}</span>
  `;

  container.innerHTML = `
    ${upstreamHtml}
    <div class="tree">
      <ul>
        <li>
          <div class="node-card root-node">
            ${renderAvatarHtml(rootUser)}
            <div class="node-id">${escapeHtml(getShortName(rootUser, rootUser.user_id))}</div>
            <div class="node-meta">${rootUser.username ? `@${escapeHtml(rootUser.username)} · ` : ""}${rootUser.user_id}</div>
            <div class="node-meta">Покупок: <b>${rootStats.count}</b> (${rootStats.stars}★)</div>
            <button class="btn small primary" style="margin-top:4px;" onclick="openUserProfile(${rootUser.user_id})">Открыть профиль</button>
          </div>
          ${childrenTree}
        </li>
      </ul>
    </div>
    ${totalDescendants === 0 ? "<p class='muted small' style='text-align:center; margin-top:16px;'>Этот пользователь пока никого не пригласил.</p>" : ""}
  `;
}

// --- 7. История покупок ---
document.getElementById("purchases-search").addEventListener("input", () => renderPurchases());

function renderPurchases() {
  const userMap = getUserMap();
  const q = document.getElementById("purchases-search").value.trim().toLowerCase();

  const filtered = state.purchases.filter((p) => {
    if (!q) return true;
    const u = userMap[Number(p.user_id)];
    const uStr = u ? `${u.user_id} ${u.username || ""} ${u.first_name || ""} ${u.last_name || ""}` : String(p.user_id);
    return (p.item_name || "").toLowerCase().includes(q) || uStr.toLowerCase().includes(q);
  });

  document.getElementById("purchases-tbody").innerHTML = filtered
    .slice(0, 150)
    .map((p) => {
      const dt = formatDateTime(p.created_at);
      const u = userMap[Number(p.user_id)];
      let statusBadge = `<span class="badge ok">Оплачено</span>`;
      if (p.refunded === 1) statusBadge = `<span class="badge ref">Возврат</span>`;
      else if (p.is_free === 1) statusBadge = `<span class="badge purple">Бесплатно</span>`;

      return `
        <tr>
          <td class="mono muted">#${p.id}</td>
          <td class="muted small mono">${dt}</td>
          <td>
            <div style="display:flex; align-items:center; gap:9px; cursor:pointer;" onclick="openUserProfile(${p.user_id})">
              ${renderAvatarHtml(u, "sm")}
              <div>
                <div class="user-link">${escapeHtml(getShortName(u, p.user_id))}</div>
                <div class="muted mono" style="font-size:11px;">${u?.username ? `@${escapeHtml(u.username)} · ` : ""}${p.user_id}</div>
              </div>
            </div>
          </td>
          <td>${escapeHtml(p.item_name)}</td>
          <td class="mono"><strong style="color:var(--gold);">${p.price} ★</strong></td>
          <td>${statusBadge}</td>
        </tr>`;
    })
    .join("");
}

// --- 8. Администраторы ---
function renderAdminsTab() {
  const userMap = getUserMap();
  document.getElementById("admins-list").innerHTML =
    state.admins
      .map((a) => {
        const u = userMap[Number(a.user_id)];
        return `
        <div class="admin-card">
          <div style="display:flex; align-items:center; gap:10px; cursor:pointer;" onclick="openUserProfile(${a.user_id})">
            ${renderAvatarHtml(u)}
            <div>
              <strong>${escapeHtml(getShortName(u, a.user_id))}</strong>
              <div class="muted small mono">ID ${a.user_id}</div>
            </div>
          </div>
          <button class="btn small danger-outline" onclick="removeAdmin(${a.user_id})">Удалить</button>
        </div>`;
      })
      .join("") || "<p class='muted small'>Дополнительных админов нет (активен только владелец)</p>";
}

document.getElementById("btn-add-admin").addEventListener("click", async () => {
  const inp = document.getElementById("new-admin-id");
  const uid = Number(inp.value.trim());
  if (!uid) return;
  await sb.from("admins").upsert({ user_id: uid, added_by: 0, created_at: Math.floor(Date.now() / 1000) });
  inp.value = "";
  await loadAllData(false);
  showToast(`Админ ${uid} добавлен`);
});

window.removeAdmin = async (uid) => {
  await sb.from("admins").delete().eq("user_id", uid);
  await loadAllData(false);
  showToast(`Админ ${uid} удалён`);
};

// --- Экспорт CSV ---
function downloadCsv(filename, rows) {
  const csvContent = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
}

document.getElementById("btn-export-users").addEventListener("click", () => {
  const header = ["User ID", "Username", "First Name", "Last Name", "Ref Code", "Referred By", "Free Packs", "Created At", "Last Active"];
  const rows = state.users.map((u) => [
    u.user_id,
    u.username || "",
    u.first_name || "",
    u.last_name || "",
    u.ref_code || "",
    u.referred_by || "",
    u.free_packs || 0,
    formatDateTime(u.created_at),
    formatDateTime(u.last_active_at || u.created_at),
  ]);
  downloadCsv("tg_shop_users.csv", [header, ...rows]);
});

document.getElementById("btn-export-purchases").addEventListener("click", () => {
  const userMap = getUserMap();
  const header = ["ID", "Date", "User ID", "User", "Item", "Price Stars", "Is Free", "Refunded"];
  const rows = state.purchases.map((p) => [
    p.id,
    formatDateTime(p.created_at),
    p.user_id,
    getDisplayName(userMap[Number(p.user_id)], p.user_id),
    p.item_name,
    p.price,
    p.is_free,
    p.refunded,
  ]);
  downloadCsv("tg_shop_purchases.csv", [header, ...rows]);
});

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

checkSession();
