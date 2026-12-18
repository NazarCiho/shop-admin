// Pure queue logic is also used by the offline tests.
const queues = [
  ["all", "Все", "M3 5h18v14H3ZM3 13h5l2 3h4l2-3h5"],
  ["open", "Без ответа", "M12 3a9 9 0 1 1-9 9 9 9 0 0 1 9-9Zm0 4v5l4 2"],
  ["refund", "Возвраты", "M9 5 3 11l6 6M3 11h12a6 6 0 0 1 6 6v2"],
  ["failed", "Не доставлено", "M12 3 2 21h20ZM12 9v5m0 2v2"],
  ["answered", "Отвечено", "m3 12 5 5L20 5"],
];
function matchesQueue(t, key) {
  if (key === "all") return true;
  if (key === "failed") return t.delivery_status === "failed";
  if (key === "refund") return !!t.refund_purchase_id;
  return t.status === key;
}
function filterQueue(tickets, key, search, sort, names) {
  const q = search.trim().toLowerCase().replace(/^#/, "");
  return tickets.filter(t => matchesQueue(t,key) && (!q ||
    [t.id,t.user_id,t.refund_purchase_id,names[t.user_id],t.question_text,t.reply_text]
      .join(" ").toLowerCase().includes(q)))
    .sort((a,b) => {
      if (sort === "new") return b.id-a.id;
      if (sort === "old") return a.id-b.id;
      const priority = t => t.delivery_status === "failed" ? 0 : t.status === "open" ? 1 : 2;
      return priority(a)-priority(b) || (priority(a) === 2 ? b.id-a.id : a.id-b.id);
    });
}
function deliveryLabel(t) {
  return ({pending:"В очереди", sent:"Отправлено в Telegram", failed:"Не доставлено"})[t.delivery_status]
    || (t.status === "open" ? "Без ответа" : "Ответ записан");
}
if (typeof module !== "undefined") module.exports = {filterQueue,deliveryLabel,matchesQueue};

function createInbox() {
  const el = id => document.getElementById(id);
  const list = el("support-tickets-list"), detail = el("care-detail"), layout = el("care-layout");
  const query = el("care-query"), sort = el("care-sort"), stats = el("care-stats");
  const drafts = new Map(), pending = new Set();
  let selected = null, detailVersion = "", current = "all";
  const h = escapeHtml;
  const status = t => {
    const cls = t.delivery_status === "failed" ? "error" : t.status === "open" ? "waiting" :
      t.delivery_status === "pending" ? "pending" : "done";
    return `<span class="care-status ${cls}">${h(deliveryLabel(t))}</span>`;
  };
  function render() {
    const users = getUserMap(), names = Object.create(null);
    for (const t of state.tickets) names[t.user_id] = getDisplayName(users[t.user_id],t.user_id);
    const rows = filterQueue(state.tickets,current,query.value,sort.value,names);
    const t = rows.find(r=>r.id===selected) || rows[0];
    if (t?.id !== selected) layout.classList.remove("show-thread");
    selected = t?.id ?? null;
    const statsMarkup = queues.map(([key,label,path]) =>
      `<button type="button" data-group="${key}" aria-pressed="${current===key}">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" aria-hidden="true"><path d="${path}"/></svg>
        <span>${label}</span><b>${state.tickets.filter(x=>matchesQueue(x,key)).length}</b></button>`).join("");
    if (stats.innerHTML !== statsMarkup) stats.innerHTML = statsMarkup;
    el("care-count").textContent = "Найдено " + rows.length;
    const top = list.scrollTop;
    const focused = document.activeElement?.dataset?.case;
    list.innerHTML = rows.map(r => {
      const name = names[r.user_id];
      const mark = drafts.has(r.id) ? "Черновик" : r.refund_purchase_id ? "Возврат" : "";
      return `<button type="button" class="care-row" data-case="${Number(r.id)}" aria-pressed="${selected===r.id}">
        <span class="care-flex"><b>${h(name)}</b><small>${h(formatRelativeTime(r.created_at))}</small></span>
        <span class="care-preview">${h(r.question_text || "Без текста")}</span>
        <span class="care-flex"><small>#${Number(r.id)} ${mark}</small>${status(r)}</span>
      </button>`;
    }).join("") || '<div class="care-empty">Здесь нет обращений.<button type="button" class="btn secondary" data-reset>Сбросить фильтры</button></div>';
    if (state.moreTickets) {
      list.insertAdjacentHTML("beforeend", '<button type="button" class="btn secondary full" data-more>Загрузить ещё</button>');
    }
    list.scrollTop = top;
    if (focused) list.querySelector('[data-case="'+Number(focused)+'"]')?.focus({preventScroll:true});
    if (!t) {
      detailVersion = "";
      detail.innerHTML = '<div class="care-empty">Выбери другую очередь или измени запрос.</div>';
      return;
    }
    const order = t.refund_purchase_id && state.purchases.find(p =>
      p.id===t.refund_purchase_id && p.user_id===t.user_id);
    const name = names[t.user_id];
    const version = JSON.stringify([t, name, order?.refunded, pending.has(t.id)]);
    if (version === detailVersion) return;
    detailVersion = version;
    const busy = pending.has(t.id);
    const draft = drafts.get(t.id) || "";
    const orderNote = !order ? "Проверь платёж в боте" : order.refunded ? "Звёзды возвращены" :
      String(order.price) + " ★ · возврат не подтверждён";
    detail.innerHTML = `
      <div class="care-heading">
        <button type="button" data-back class="btn ghost">← К списку</button>
        <div class="care-flex"><small>Обращение #${Number(t.id)}</small>${status(t)}</div>
        <h3>${h(name)}</h3>
        <small>ID ${Number(t.user_id)} · ${h(formatDateTime(t.created_at))}</small>
      </div>
      <div class="care-body">
        ${t.refund_purchase_id ? `<div class="care-order"><b>Заказ #${Number(t.refund_purchase_id)}</b> · ${h(orderNote)}
          ${!order?.refunded ? "<p>Возврат подтверждается отдельно в Telegram. Ответ на обращение не возвращает звёзды.</p>" : ""}</div>` : ""}
        <div class="care-note"><small>Покупатель</small><p dir="auto">${h(t.question_text)}</p></div>
        ${t.reply_text ? `<div class="care-note mine"><small>Поддержка · ${h(formatDateTime(t.replied_at))}</small><p dir="auto">${h(t.reply_text)}</p></div>` : ""}
        ${t.delivery_status === "failed" ? '<p class="care-warning">Telegram не принял сообщение. Проверь связь с покупателем.</p>' : ""}
        ${draft && t.status!=="open" ? `<div class="care-note"><small>Неотправленный черновик</small><p>${h(draft)}</p></div>` : ""}
      </div>
      ${t.status==="open" ? `<form id="care-form" data-ticket="${Number(t.id)}">
        <label for="care-text">Ответ покупателю</label>
        <textarea id="care-text" rows="3" class="ticket-reply-input" maxlength="3000" required placeholder="Напиши ответ…" ${busy?"disabled":""}></textarea>
        <div class="care-flex"><small id="care-hint">Ctrl + Enter</small>
        <button class="btn primary" type="submit" ${busy?"disabled":""}>${busy?"Отправка…":"Отправить ответ"}</button></div>
      </form>` : ""}`;
    if (el("care-text")) el("care-text").value = draft;
  }
  function reset() {
    query.value=""; sort.value="priority"; current="all"; selected=null;
    layout.classList.remove("show-thread");
    render();
  }
  list.addEventListener("click",async e=>{
    if (e.target.closest("[data-reset]")) return reset();
    if (e.target.closest("[data-more]")) {
      state.ticketLimit+=200;
      return loadAllData(false);
    }
    const row=e.target.closest("[data-case]");
    if (!row) return;
    selected=Number(row.dataset.case);
    render();
    layout.classList.add("show-thread");
    if (matchMedia("(max-width: 760px)").matches) detail.querySelector("[data-back]").focus();
  });
  detail.addEventListener("click",e=>{
    if (!e.target.closest("[data-back]")) return;
    layout.classList.remove("show-thread");
    list.querySelector('[aria-pressed="true"]')?.focus();
  });
  stats.addEventListener("click",e=>{
    const button=e.target.closest("[data-group]");
    if (!button) return;
    current=button.dataset.group;
    selected=null;
    render();
    stats.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  });
  query.addEventListener("input",render);
  sort.addEventListener("change",render);
  el("care-refresh").addEventListener("click",()=>el("refresh-all-btn").click());
  detail.addEventListener("input",e=>{
    if (e.target.id!=="care-text") return;
    const value=e.target.value;
    if (value) drafts.set(selected,value); else drafts.delete(selected);
    el("care-hint").textContent = value.length+" / 3000";
  });
  detail.addEventListener("keydown",e=>{
    if (e.target.id==="care-text" && (e.ctrlKey || e.metaKey) && e.key==="Enter") {
      e.preventDefault(); e.target.form.requestSubmit();
    }
  });
  detail.addEventListener("submit",async e=>{
    e.preventDefault();
    const id = Number(e.target.dataset.ticket);
    const reply = el("care-text").value.trim();
    if (!reply || pending.has(id) || id!==selected) return;
    pending.add(id);
    render();
    try {
      const result = await sb.rpc("queue_support_reply",{p_ticket:id,p_reply:reply});
      if (result.error) throw result.error;
      if (result.data===id) {
        drafts.delete(id);
        const ticket = state.tickets.find(t=>t.id===id);
        if (ticket) Object.assign(ticket,{status:"answered",reply_text:reply,delivery_status:"pending",replied_at:Math.floor(Date.now()/1000)});
        showToast("Ответ в очереди Telegram");
      } else showToast("Обращение закрыто или недоступно. Повторный ответ не поставлен в очередь.");
      await loadAllData(false);
    } catch {
      showToast("Статус отправки неизвестен. Черновик сохранён в этой вкладке. Обнови данные.");
    } finally {
      pending.delete(id);
      render();
    }
  });
  return { render, clear:()=>{drafts.clear(); pending.clear(); reset();} };
}
