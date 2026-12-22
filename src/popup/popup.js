import { CATEGORY_TABS, LABELS } from "../shared/defaults.js";
import { ICONS } from "../shared/icons.js";
import {
  avatarColor,
  clamp,
  escapeHtml,
  extractOtp,
  formatRelativeTime,
  getInitials
} from "../shared/utils.js";

const isSidePanel = new URLSearchParams(window.location.search).get("mode") === "sidepanel";

const state = {
  settings: null,
  accounts: [],
  emails: [],
  syncNote: "",
  activeAccountId: "ALL",
  activeLabel: "INBOX",
  activeCategory: "INBOX",
  searchQuery: "",
  unreadOnly: false,
  selectedEmailId: null,
  openedEmailId: null
};

const el = (id) => document.getElementById(id);

function showToast(msg) {
  const toast = el("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.add("hidden"), 2200);
}

async function sendBg(msg) {
  return chrome.runtime.sendMessage(msg);
}

function resolveTheme(themePref) {
  if (themePref === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return themePref === "dark" ? "dark" : "light";
}

function applyAppearance() {
  const s = state.settings;
  if (!s) return;
  const resolved = resolveTheme(s.theme);
  document.documentElement.setAttribute("data-theme", resolved);

  if (s.accentColor) {
    document.documentElement.style.setProperty("--accent", s.accentColor);
    document.documentElement.style.setProperty("--accent-soft", `${s.accentColor}1a`);
  }

  el("btnThemeToggle").innerHTML = resolved === "dark" ? ICONS.sun : ICONS.moon;
  el("btnThemeToggle").title = resolved === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode";

  document.body.classList.toggle("density-cozy", s.density === "cozy");
  document.body.classList.toggle("density-compact", s.density === "compact" || Boolean(s.compactMode));
  document.body.classList.toggle("hide-avatars", s.showAvatars === false);
  document.body.classList.toggle("hide-preview", s.showPreview === false);
  document.body.classList.toggle("bg-glass", s.bgStyle === "glass" || s.bgStyle === "blur");
  document.body.classList.toggle("bg-gradient", s.bgStyle === "gradient");

  el("labelRail").classList.toggle("hidden", !s.showFolderSidebar);
  el("categoryTabsBar").classList.toggle("hidden", s.groupByCategory === false);

  if (isSidePanel) {
    document.body.classList.add("sidepanel-mode");
    el("resizeHandle").classList.add("hidden");
    el("btnSidePanel").classList.add("hidden");
  } else {
    const w = clamp(s.popupWidth || 460, 340, 800);
    const h = clamp(s.popupHeight || 540, 360, 600);
    document.documentElement.style.width = `${w}px`;
    document.documentElement.style.height = `${h}px`;
    document.body.style.width = `${w}px`;
    document.body.style.height = `${h}px`;
    el("resizeHandle").classList.toggle("hidden", s.enableDragResize === false);
  }
}

function getVisibleEmails() {
  const enabledIds = new Set(state.accounts.filter((a) => a.enabled).map((a) => a.id));
  const q = state.searchQuery.trim().toLowerCase();

  return state.emails.filter((mail) => {
    if (!enabledIds.has(mail.accountId)) return false;
    if (state.activeAccountId !== "ALL" && mail.accountId !== state.activeAccountId) return false;

    if (state.activeLabel === "STARRED") {
      if (!mail.starred || mail.labels.includes("TRASH")) return false;
    } else if (!mail.labels.includes(state.activeLabel)) {
      return false;
    }

    if (state.activeLabel === "INBOX" && state.settings?.groupByCategory !== false && state.activeCategory !== "INBOX") {
      const cat = (mail.category || "PRIMARY").toUpperCase();
      if (cat !== state.activeCategory) return false;
    }

    if (state.unreadOnly && !mail.unread) return false;

    if (q) {
      const hay = `${mail.fromName} ${mail.fromEmail} ${mail.subject} ${mail.snippet}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderAccountHero() {
  const enabled = state.accounts.filter((a) => a.enabled);
  const activeAcc = enabled.find((a) => a.id === state.activeAccountId);

  const scopedEmails = state.emails.filter(
    (e) =>
      enabled.some((a) => a.id === e.accountId) &&
      (state.activeAccountId === "ALL" || e.accountId === state.activeAccountId) &&
      !e.labels.includes("TRASH") &&
      !e.labels.includes("ARCHIVE")
  );
  const unreadCount = scopedEmails.filter((e) => e.unread).length;

  const setAccAvatar = (acc) => {
    const box = el("activeAccAvatar");
    if (acc?.avatarUrl) {
      box.innerHTML = `<img src="${escapeHtml(acc.avatarUrl)}" alt="" />`;
      box.style.background = "transparent";
    } else {
      box.textContent = acc ? getInitials(acc.name || acc.email) : (enabled.length > 1 ? String(enabled.length) : "M");
      box.style.background = acc?.color || "var(--accent)";
    }
  };

  if (enabled.length === 0) {
    setAccAvatar(null);
    el("activeAccEmail").textContent = "No Gmail signed in";
    el("activeAccStats").textContent = "Sign into Gmail in Chrome";
  } else if (activeAcc) {
    setAccAvatar(activeAcc);
    el("activeAccEmail").textContent = activeAcc.email;
    el("activeAccStats").textContent = `${unreadCount} unread • ${scopedEmails.length} total`;
  } else {
    setAccAvatar(enabled.length === 1 ? enabled[0] : null);
    el("activeAccEmail").textContent = enabled.length === 1 ? enabled[0].email : "All Accounts";
    el("activeAccStats").textContent = `${unreadCount} unread • ${scopedEmails.length} total`;
  }

  const menu = el("accountMenu");
  let menuHtml = `
    <button class="account-menu-item ${state.activeAccountId === "ALL" ? "active" : ""}" data-acc="ALL">
      <span style="display:flex;align-items:center;gap:8px"><span class="acc-dot" style="background:var(--accent)"></span>All Accounts</span>
      <span>${state.emails.filter((e) => e.unread && !e.labels.includes("TRASH") && !e.labels.includes("ARCHIVE")).length}</span>
    </button>
  `;
  for (const acc of enabled) {
    const c = state.emails.filter((e) => e.accountId === acc.id && e.unread && !e.labels.includes("TRASH") && !e.labels.includes("ARCHIVE")).length;
    menuHtml += `
      <button class="account-menu-item ${state.activeAccountId === acc.id ? "active" : ""}" data-acc="${escapeHtml(acc.id)}">
        <span style="display:flex;align-items:center;gap:8px;overflow:hidden"><span class="acc-dot" style="background:${escapeHtml(acc.color)}"></span><span style="overflow:hidden;text-overflow:ellipsis">${escapeHtml(acc.email)}</span></span>
        <span>${c}</span>
      </button>
    `;
  }
  menu.innerHTML = menuHtml;
  menu.querySelectorAll("[data-acc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeAccountId = btn.dataset.acc;
      menu.classList.add("hidden");
      renderAll();
    });
  });
}

function renderCategoryTabs() {
  const bar = el("categoryTabsBar");
  const enabledIds = new Set(state.accounts.filter((a) => a.enabled).map((a) => a.id));
  const inboxEmails = state.emails.filter(
    (e) =>
      enabledIds.has(e.accountId) &&
      (state.activeAccountId === "ALL" || e.accountId === state.activeAccountId) &&
      e.labels.includes("INBOX")
  );

  bar.innerHTML = CATEGORY_TABS.map((tab) => {
    const count =
      tab.id === "INBOX"
        ? inboxEmails.length
        : inboxEmails.filter((e) => (e.category || "PRIMARY").toUpperCase() === tab.id).length;
    const icon = tab.id === "INBOX" ? ICONS.mailUnread : tab.id === "SOCIAL" ? ICONS.users : ICONS.tag;
    return `
      <button class="cat-tab ${state.activeCategory === tab.id ? "active" : ""}" data-cat="${tab.id}">
        ${icon}
        <span>${escapeHtml(tab.name)} (${count})</span>
      </button>
    `;
  }).join("");

  bar.querySelectorAll(".cat-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeCategory = btn.dataset.cat;
      state.activeLabel = "INBOX";
      renderEmailList();
      renderCategoryTabs();
    });
  });
}

function renderLabels() {
  const rail = el("labelRail");
  rail.innerHTML = LABELS.map((lbl) => {
    const count = state.emails.filter((e) => {
      if (lbl.id === "STARRED") return e.starred && !e.labels.includes("TRASH");
      return e.labels.includes(lbl.id);
    }).length;
    return `
      <div class="label-item ${state.activeLabel === lbl.id ? "active" : ""}"
           data-label="${lbl.id}" data-droppable="${lbl.droppable}">
        <span>${escapeHtml(lbl.name)}</span>
        <span class="label-count">${count}</span>
      </div>
    `;
  }).join("");

  rail.querySelectorAll(".label-item").forEach((item) => {
    const labelId = item.dataset.label;
    item.addEventListener("click", () => {
      state.activeLabel = labelId;
      state.openedEmailId = null;
      renderAll();
    });

    if (item.dataset.droppable === "true") {
      item.addEventListener("dragover", (e) => {
        e.preventDefault();
        item.classList.add("drop-target");
      });
      item.addEventListener("dragleave", () => item.classList.remove("drop-target"));
      item.addEventListener("drop", async (e) => {
        e.preventDefault();
        item.classList.remove("drop-target");
        const emailId = e.dataTransfer.getData("text/plain");
        if (!emailId) return;
        const res = await sendBg({ type: "EMAIL_ACTION", action: "moveLabel", emailId, label: labelId });
        if (res?.ok) {
          state.emails = res.emails;
          renderAll();
          showToast(`Moved to ${labelId}`);
        }
      });
    }
  });
}

function renderEmailList() {
  const inboxView = el("inboxView");
  const detailView = el("emailDetailView");
  const listEl = el("emailListView");

  if (state.openedEmailId) {
    inboxView.classList.add("hidden");
    detailView.classList.remove("hidden");
    renderEmailDetail();
    return;
  }

  detailView.classList.add("hidden");
  inboxView.classList.remove("hidden");

  if (state.accounts.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <strong>No signed-in Gmail accounts found</strong>
        <p>Sign into Gmail in Chrome and MailPulse will automatically load your accounts.</p>
        <div style="display:flex;gap:8px;margin-top:4px">
          <button id="btnSignInGmail" class="btn btn-primary btn-sm">Sign in to Gmail</button>
          <button id="btnRetrySync" class="btn btn-ghost btn-sm">Refresh</button>
        </div>
      </div>
    `;
    el("btnSignInGmail")?.addEventListener("click", () => {
      chrome.tabs.create({ url: "https://accounts.google.com/ServiceLogin?service=mail" });
    });
    el("btnRetrySync")?.addEventListener("click", syncNow);
    return;
  }

  const visible = getVisibleEmails();
  if (visible.length === 0) {
    const note = state.syncNote
      ? `<p style="font-size:12px;max-width:300px">${escapeHtml(state.syncNote)}</p>
         <button id="btnOpenGmailTab" class="btn btn-primary btn-sm">Open Gmail</button>`
      : `<p>No emails in ${escapeHtml(state.activeCategory)}.</p>`;
    listEl.innerHTML = `<div class="empty-state">${note}</div>`;
    el("btnOpenGmailTab")?.addEventListener("click", () => {
      chrome.tabs.create({ url: "https://mail.google.com/mail/u/0/#inbox" });
    });
    return;
  }

  const otpEnabled = state.settings?.otpAutoExtract !== false;

  listEl.innerHTML = visible.map((mail) => {
    const otp = otpEnabled ? extractOtp(mail.subject, mail.body || mail.snippet) : null;
    const isSelected = state.selectedEmailId === mail.id;
    const domain = (mail.fromEmail.split("@")[1] || "").toLowerCase();
    const isPersonal = /^(gmail\.com|googlemail\.com|outlook\.com|hotmail\.com|yahoo\.com|icloud\.com|proton\.me|protonmail\.com)$/.test(domain);
    const initials = escapeHtml(getInitials(mail.fromName));
    const avatarInner = domain && !isPersonal
      ? `<img class="brand-avatar" src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64" alt="${initials}" />`
      : initials;
    const avatarBg = domain && !isPersonal ? "var(--bg-subtle)" : avatarColor(mail.fromEmail || mail.fromName);

    return `
      <div class="email-card ${mail.unread ? "unread" : ""} ${isSelected ? "selected" : ""}"
           data-id="${escapeHtml(mail.id)}" draggable="true">
        <span class="read-dot" title="${mail.unread ? "Unread" : "Read"}"></span>
        <div class="avatar" style="background:${avatarBg};border:1px solid var(--border)">${avatarInner}</div>
        <div class="email-body-col">
          <div class="email-top-row">
            <span class="sender-name">${escapeHtml(mail.fromName)}</span>
          </div>
          <div class="email-subject">${escapeHtml(mail.subject)}</div>
          <div class="email-snippet">${escapeHtml(mail.snippet)}</div>
          ${otp ? `<button class="otp-pill" data-otp="${escapeHtml(otp)}" title="Copy code">${ICONS.key}<span>Copy ${escapeHtml(otp)}</span></button>` : ""}
        </div>
        <div class="email-right-col">
          <span class="email-time">${escapeHtml(formatRelativeTime(mail.date))}</span>
          <button class="star-btn ${mail.starred ? "starred" : ""}" data-act="toggleStar" title="Star">${mail.starred ? ICONS.starFilled : ICONS.star}</button>
        </div>
        <div class="hover-actions">
          <button class="btn-icon" data-act="${mail.unread ? "markRead" : "markUnread"}" title="${mail.unread ? "Mark Read" : "Mark Unread"}">${mail.unread ? ICONS.mailOpen : ICONS.mailUnread}</button>
          <button class="btn-icon" data-act="archive" title="Archive">${ICONS.archive}</button>
          <button class="btn-icon danger" data-act="trash" title="Delete">${ICONS.trash}</button>
        </div>
      </div>
    `;
  }).join("");

  listEl.querySelectorAll(".brand-avatar").forEach((img) => {
    img.addEventListener("error", () => {
      const parent = img.parentElement;
      if (parent) {
        parent.style.background = avatarColor(img.alt);
        parent.textContent = img.alt;
      }
    });
  });

  listEl.querySelectorAll(".email-card").forEach((card) => {
    const emailId = card.dataset.id;

    card.addEventListener("dragstart", (e) => {
      card.classList.add("dragging");
      e.dataTransfer.setData("text/plain", emailId);
      e.dataTransfer.effectAllowed = "move";
    });
    card.addEventListener("dragend", () => card.classList.remove("dragging"));

    card.addEventListener("click", async (e) => {
      const otpBtn = e.target.closest(".otp-pill");
      if (otpBtn) {
        e.stopPropagation();
        await navigator.clipboard.writeText(otpBtn.dataset.otp);
        showToast(`Copied: ${otpBtn.dataset.otp}`);
        return;
      }

      const actBtn = e.target.closest("[data-act]");
      if (actBtn) {
        e.stopPropagation();
        await performEmailAction(actBtn.dataset.act, emailId);
        return;
      }

      const mail = state.emails.find((m) => m.id === emailId);
      if (state.settings?.openEmailMode === "tab" && mail?.link) {
        chrome.tabs.create({ url: mail.link });
        return;
      }

      state.selectedEmailId = emailId;
      state.openedEmailId = emailId;
      if (mail?.unread) {
        await performEmailAction("markRead", emailId);
      } else {
        renderEmailList();
      }
      if (mail && (!mail.fullLoaded || (!mail.bodyHtml && mail.body === mail.snippet))) {
        const fullRes = await sendBg({ type: "FETCH_FULL_EMAIL", emailId });
        if (fullRes?.ok && state.openedEmailId === emailId) {
          let parsedBody = fullRes.body;
          let bodyHtml = fullRes.bodyHtml || "";
          if (fullRes.rawHtml) {
            try {
              const doc = new DOMParser().parseFromString(fullRes.rawHtml, "text/html");
              doc.querySelectorAll("script, style").forEach((n) => n.remove());
              doc.querySelectorAll("*").forEach((node) => {
                for (const attr of [...node.attributes]) {
                  if (attr.name.startsWith("on")) node.removeAttribute(attr.name);
                }
              });
              const msgs = doc.querySelectorAll("table.message td[colspan='2'], .maincontent");
              const lastMsg = msgs[msgs.length - 1];
              if (lastMsg) {
                bodyHtml = lastMsg.innerHTML;
                const domText = lastMsg.innerText?.trim();
                if (domText && domText.length >= (parsedBody || "").length) {
                  parsedBody = domText;
                }
              }
            } catch { /* keep parsedBody */ }
          }
          state.emails = fullRes.emails.map((e) =>
            e.id === emailId ? { ...e, body: parsedBody, bodyHtml, fullLoaded: true } : e
          );
          renderEmailDetail();
        }
      }
    });
  });
}

function renderEmailDetail() {
  const mail = state.emails.find((m) => m.id === state.openedEmailId);
  if (!mail) {
    state.openedEmailId = null;
    renderEmailList();
    return;
  }

  const otp = state.settings?.otpAutoExtract !== false ? extractOtp(mail.subject, mail.body || mail.snippet) : null;
  el("detailUnread").innerHTML = ICONS.mailUnread;
  el("detailArchive").innerHTML = ICONS.archive;
  el("detailTrash").innerHTML = ICONS.trash;
  el("detailOpenGmail").innerHTML = ICONS.external;

  const bodyInner = mail.bodyHtml
    ? `<iframe id="detailHtmlFrame" class="detail-html-frame" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>`
    : `<div class="detail-body">${escapeHtml(mail.body || mail.snippet)}</div>`;

  el("detailContent").innerHTML = `
    <div class="detail-subject-row">
      <div class="detail-subject">${escapeHtml(mail.subject)}<span class="inbox-tag">Inbox</span></div>
      <button id="detailStarBtn" class="star-btn ${mail.starred ? "starred" : ""}" title="Star">${mail.starred ? ICONS.starFilled : ICONS.star}</button>
    </div>
    <div class="detail-sender-row">
      <div class="detail-sender-left">
        <div class="avatar" style="background:${avatarColor(mail.fromEmail || mail.fromName)}">${escapeHtml(getInitials(mail.fromName))}</div>
        <div class="detail-sender-meta">
          <div><strong>${escapeHtml(mail.fromName)}</strong> ${mail.fromEmail ? `&lt;${escapeHtml(mail.fromEmail)}&gt;` : ""}</div>
          <div class="to-me">to me</div>
        </div>
      </div>
      <span class="email-time">${escapeHtml(formatRelativeTime(mail.date))}</span>
    </div>
    ${otp ? `<div style="margin-bottom:10px"><button id="detailOtpBtn" class="otp-pill">${ICONS.key}<span>Copy Code: ${escapeHtml(otp)}</span></button></div>` : ""}
    <div class="detail-body-card">${bodyInner}</div>
    ${!mail.fullLoaded ? `<div style="margin-top:8px;font-size:11.5px;color:var(--text-muted)">Loading full email...</div>` : ""}
  `;

  if (mail.bodyHtml) {
    const frame = el("detailHtmlFrame");
    frame.srcdoc = `<!DOCTYPE html><html><head><base target="_blank"><style>body{margin:10px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:13px;line-height:1.5;color:#111827;word-break:break-word}img{max-width:100%;height:auto}a{color:#1a73e8}</style></head><body>${mail.bodyHtml}</body></html>`;
  }

  el("detailStarBtn")?.addEventListener("click", () => performEmailAction("toggleStar", mail.id));
  el("detailOtpBtn")?.addEventListener("click", async () => {
    await navigator.clipboard.writeText(otp);
    showToast(`Copied: ${otp}`);
  });
}

async function performEmailAction(action, emailId, extra = {}) {
  const res = await sendBg({ type: "EMAIL_ACTION", action, emailId, ...extra });
  if (res?.ok) {
    state.emails = res.emails;
    renderAll();
  }
}

function renderAll() {
  applyAppearance();
  renderAccountHero();
  renderCategoryTabs();
  renderLabels();
  renderEmailList();
}

async function syncNow() {
  const btn = el("btnSync");
  btn?.classList.add("spinning");
  showToast("Refreshing Gmail accounts...");
  try {
    const res = await sendBg({ type: "SYNC_NOW" });
    if (res?.ok) {
      state.accounts = res.accounts;
      state.emails = res.emails;
      state.syncNote = res.syncNote || "";
      renderAll();
      showToast(
        res.accounts.length > 0
          ? `Synced ${res.accounts.length} account(s) • ${res.emails.length} emails`
          : "No logged-in Gmail accounts found"
      );
    }
  } finally {
    btn?.classList.remove("spinning");
  }
}

function openComposeModal(prefill = {}) {
  const select = el("composeFrom");
  const enabled = state.accounts.filter((a) => a.enabled);
  if (enabled.length === 0) {
    chrome.tabs.create({ url: "https://mail.google.com/mail/?view=cm&fs=1" });
    return;
  }
  select.innerHTML = enabled
    .map((a) => `<option value="${escapeHtml(a.feedIndex ?? 0)}">${escapeHtml(a.email)}</option>`)
    .join("");
  if (state.settings?.defaultComposeAccount) {
    const def = enabled.find((a) => a.email === state.settings.defaultComposeAccount);
    if (def) select.value = String(def.feedIndex ?? 0);
  }
  el("composeTo").value = prefill.to || "";
  el("composeSubject").value = prefill.subject || "";
  el("composeBody").value = prefill.body || "";
  el("composeModal").classList.remove("hidden");
  el("composeTo").focus();
}

function setupDragResize() {
  const handle = el("resizeHandle");
  const pill = el("resizeSizePill");
  let resizing = false;
  let startX = 0;
  let startY = 0;
  let startW = 460;
  let startH = 540;

  handle.addEventListener("pointerdown", (e) => {
    if (isSidePanel) return;
    resizing = true;
    startX = e.clientX;
    startY = e.clientY;
    startW = document.documentElement.clientWidth;
    startH = document.documentElement.clientHeight;
    handle.setPointerCapture(e.pointerId);
    pill.classList.remove("hidden");
    pill.textContent = `${startW} × ${startH}`;
  });

  handle.addEventListener("pointermove", (e) => {
    if (!resizing) return;
    const w = clamp(Math.round(startW + (e.clientX - startX)), 340, 800);
    const h = clamp(Math.round(startH + (e.clientY - startY)), 360, 600);
    document.documentElement.style.width = `${w}px`;
    document.documentElement.style.height = `${h}px`;
    document.body.style.width = `${w}px`;
    document.body.style.height = `${h}px`;
    pill.textContent = `${w} × ${h}`;
  });

  handle.addEventListener("pointerup", async (e) => {
    if (!resizing) return;
    resizing = false;
    handle.releasePointerCapture(e.pointerId);
    pill.classList.add("hidden");
    const w = document.documentElement.clientWidth;
    const h = document.documentElement.clientHeight;
    const res = await sendBg({
      type: "UPDATE_SETTINGS",
      payload: { sizePreset: "custom", popupWidth: w, popupHeight: h }
    });
    if (res?.ok) state.settings = res.settings;
    showToast(`Resized to ${w} × ${h}`);
  });
}

function setupEvents() {
  el("btnAccountDropdown").addEventListener("click", (e) => {
    e.stopPropagation();
    el("accountMenu").classList.toggle("hidden");
  });
  document.addEventListener("click", () => el("accountMenu")?.classList.add("hidden"));

  el("searchInput").addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderEmailList();
  });

  el("btnUnreadFilter").addEventListener("click", () => {
    state.unreadOnly = !state.unreadOnly;
    el("btnUnreadFilter").classList.toggle("active", state.unreadOnly);
    renderEmailList();
  });

  el("btnThemeToggle").addEventListener("click", async () => {
    const cur = resolveTheme(state.settings?.theme);
    const nextTheme = cur === "dark" ? "light" : "dark";
    const res = await sendBg({ type: "UPDATE_SETTINGS", payload: { theme: nextTheme } });
    if (res?.ok) {
      state.settings = res.settings;
      applyAppearance();
    }
  });

  el("btnSync").addEventListener("click", syncNow);

  el("btnSidePanel").addEventListener("click", async () => {
    const win = await chrome.windows.getCurrent();
    if (chrome.sidePanel && win?.id) {
      await chrome.sidePanel.setOptions({ path: "src/popup/popup.html?mode=sidepanel", enabled: true });
      await chrome.sidePanel.open({ windowId: win.id });
      window.close();
    }
  });

  el("btnSettings").addEventListener("click", async () => {
    if (isSidePanel) {
      window.location.href = chrome.runtime.getURL("src/options/options.html?mode=sidepanel");
      return;
    }
    const win = await chrome.windows.getCurrent();
    if (chrome.sidePanel && win?.id) {
      await chrome.sidePanel.setOptions({ path: "src/options/options.html?mode=sidepanel", enabled: true });
      await chrome.sidePanel.open({ windowId: win.id });
      window.close();
    } else {
      chrome.runtime.openOptionsPage();
    }
  });

  el("btnOpenMailBottom").addEventListener("click", () => {
    const acc = state.accounts.find((a) => a.id === state.activeAccountId);
    const idx = acc?.feedIndex ?? 0;
    chrome.tabs.create({ url: `https://mail.google.com/mail/u/${idx}/#inbox` });
  });

  el("btnMarkAllRead").addEventListener("click", async () => {
    const visible = getVisibleEmails().filter((m) => m.unread);
    for (const m of visible) {
      await sendBg({ type: "EMAIL_ACTION", action: "markRead", emailId: m.id });
    }
    const fresh = await sendBg({ type: "GET_STATE" });
    if (fresh?.ok) {
      state.emails = fresh.emails;
      renderAll();
    }
    showToast(`Marked ${visible.length} as read`);
  });

  el("btnBackList").addEventListener("click", () => {
    state.openedEmailId = null;
    renderEmailList();
  });

  el("detailOpenGmail").addEventListener("click", () => {
    const mail = state.emails.find((m) => m.id === state.openedEmailId);
    chrome.tabs.create({ url: mail?.link || "https://mail.google.com/mail/u/0/#inbox" });
  });

  el("detailUnread").addEventListener("click", async () => {
    await performEmailAction("markUnread", state.openedEmailId);
    state.openedEmailId = null;
    renderEmailList();
  });
  el("detailArchive").addEventListener("click", async () => {
    await performEmailAction("archive", state.openedEmailId);
    state.openedEmailId = null;
    showToast("Archived");
  });
  el("detailTrash").addEventListener("click", async () => {
    await performEmailAction("trash", state.openedEmailId);
    state.openedEmailId = null;
    showToast("Moved to Trash");
  });

  el("btnReplyEmail").addEventListener("click", () => {
    const mail = state.emails.find((m) => m.id === state.openedEmailId);
    if (!mail) return;
    openComposeModal({
      to: mail.fromEmail || "",
      subject: mail.subject.startsWith("Re:") ? mail.subject : `Re: ${mail.subject}`
    });
  });

  el("btnForwardEmail").addEventListener("click", () => {
    const mail = state.emails.find((m) => m.id === state.openedEmailId);
    if (!mail) return;
    openComposeModal({
      subject: mail.subject.startsWith("Fwd:") ? mail.subject : `Fwd: ${mail.subject}`,
      body: `\n\n---------- Forwarded message ---------\nFrom: ${mail.fromName} <${mail.fromEmail}>\nSubject: ${mail.subject}\n\n${mail.body || mail.snippet}`
    });
  });

  el("btnCompose").addEventListener("click", () => openComposeModal());
  el("btnCloseCompose").addEventListener("click", () => el("composeModal").classList.add("hidden"));
  el("btnCancelCompose").addEventListener("click", () => el("composeModal").classList.add("hidden"));
  el("btnSendCompose").addEventListener("click", () => {
    const idx = el("composeFrom").value || 0;
    const to = encodeURIComponent(el("composeTo").value.trim());
    const su = encodeURIComponent(el("composeSubject").value.trim());
    const body = encodeURIComponent(el("composeBody").value);
    chrome.tabs.create({ url: `https://mail.google.com/mail/u/${idx}/?view=cm&fs=1&to=${to}&su=${su}&body=${body}` });
    el("composeModal").classList.add("hidden");
  });

  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      if (e.key === "Escape") document.activeElement.blur();
      return;
    }
    if (e.key === "c") {
      e.preventDefault();
      openComposeModal();
    } else if (e.key === "/") {
      e.preventDefault();
      el("searchInput").focus();
    } else if (e.key === "Escape") {
      el("composeModal").classList.add("hidden");
      el("accountMenu").classList.add("hidden");
      if (state.openedEmailId) {
        state.openedEmailId = null;
        renderEmailList();
      }
    }
  });

  setupDragResize();
}

async function init() {
  setupEvents();
  const res = await sendBg({ type: "GET_STATE" });
  if (res?.ok) {
    state.settings = res.settings;
    state.accounts = res.accounts;
    state.emails = res.emails;
    state.syncNote = res.syncNote || "";
    if (state.settings?.defaultView === "unread") {
      state.unreadOnly = true;
      el("btnUnreadFilter").classList.add("active");
    }
    renderAll();
    if (res.pendingMailto) {
      openComposeModal(res.pendingMailto);
      await sendBg({ type: "CLEAR_PENDING_MAILTO" });
    }
  }
  const fresh = await sendBg({ type: "SYNC_NOW" });
  if (fresh?.ok) {
    state.accounts = fresh.accounts;
    state.emails = fresh.emails;
    state.syncNote = fresh.syncNote || "";
    renderAll();
  }
}

init();
