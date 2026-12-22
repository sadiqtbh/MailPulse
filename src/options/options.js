import { ACCENT_COLORS, SIZE_PRESETS, THEMES } from "../shared/defaults.js";
import { playNotificationSound, SOUND_PRESETS } from "../shared/sound.js";
import { escapeHtml } from "../shared/utils.js";

const el = (id) => document.getElementById(id);
const isSidePanel = new URLSearchParams(window.location.search).get("mode") === "sidepanel";
let currentSettings = null;
let currentAccounts = [];

function flashSaved(text = "Saved") {
  el("saveBanner").textContent = text;
}

function resolveTheme(themePref) {
  if (themePref === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return themePref === "dark" ? "dark" : "light";
}

function applyThemeAndAccent() {
  if (!currentSettings) return;
  document.documentElement.setAttribute("data-theme", resolveTheme(currentSettings.theme));
  if (currentSettings.accentColor) {
    document.documentElement.style.setProperty("--accent", currentSettings.accentColor);
    document.documentElement.style.setProperty("--accent-soft", `${currentSettings.accentColor}1a`);
  }
}

async function saveSettings(patch) {
  const res = await chrome.runtime.sendMessage({ type: "UPDATE_SETTINGS", payload: patch });
  if (res?.ok) {
    currentSettings = res.settings;
    applyThemeAndAccent();
    flashSaved("Saved");
  }
}

function renderPresets() {
  const grid = el("presetGrid");
  grid.innerHTML = Object.entries(SIZE_PRESETS).map(([key, p]) => `
    <button class="choice-card ${currentSettings.sizePreset === key ? "active" : ""}" data-preset="${key}">
      <strong>${escapeHtml(p.label)}</strong>
      <span>${key === "custom" ? `${currentSettings.popupWidth} × ${currentSettings.popupHeight}` : `${p.width} × ${p.height}`}</span>
    </button>
  `).join("");

  grid.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const key = btn.dataset.preset;
      const preset = SIZE_PRESETS[key];
      const patch = { sizePreset: key };
      if (key !== "custom") {
        patch.popupWidth = preset.width;
        patch.popupHeight = preset.height;
      }
      await saveSettings(patch);
      syncResizeUI();
      renderPresets();
    });
  });
}

function syncResizeUI() {
  const w = currentSettings.popupWidth || 460;
  const h = currentSettings.popupHeight || 540;
  el("widthRange").value = w;
  el("heightRange").value = h;
  el("widthVal").textContent = w;
  el("heightVal").textContent = h;
}

function renderAppearanceControls() {
  // Theme segmented buttons
  el("themeGrid").innerHTML = Object.entries(THEMES).map(([k, t]) => `
    <button class="seg-btn ${(currentSettings.theme || "light") === k ? "active" : ""}" data-theme-choice="${k}">${escapeHtml(t.name)}</button>
  `).join("");
  el("themeGrid").querySelectorAll("[data-theme-choice]").forEach((b) => {
    b.addEventListener("click", async () => {
      await saveSettings({ theme: b.dataset.themeChoice });
      renderAppearanceControls();
    });
  });

  // Accent swatches
  el("accentGrid").innerHTML = ACCENT_COLORS.map((c) => `
    <button class="swatch ${(currentSettings.accentColor || "#1A73E8").toLowerCase() === c.hex.toLowerCase() ? "active" : ""}"
            data-accent="${c.hex}" title="${escapeHtml(c.name)}" style="background:${c.hex}"></button>
  `).join("");
  el("accentGrid").querySelectorAll("[data-accent]").forEach((b) => {
    b.addEventListener("click", async () => {
      await saveSettings({ accentColor: b.dataset.accent, badgeColor: b.dataset.accent });
      renderAppearanceControls();
    });
  });

  // Background styles
  const bgs = [
    { id: "default", name: "Default" },
    { id: "blur", name: "Blur" },
    { id: "glass", name: "Glass" },
    { id: "gradient", name: "Gradient" }
  ];
  el("bgStyleGrid").innerHTML = bgs.map((b) => `
    <button class="seg-btn ${(currentSettings.bgStyle || "default") === b.id ? "active" : ""}" data-bg="${b.id}">${b.name}</button>
  `).join("");
  el("bgStyleGrid").querySelectorAll("[data-bg]").forEach((b) => {
    b.addEventListener("click", async () => {
      await saveSettings({ bgStyle: b.dataset.bg });
      renderAppearanceControls();
    });
  });

  // Density
  const densities = [
    { id: "comfortable", name: "Comfortable" },
    { id: "cozy", name: "Cozy" },
    { id: "compact", name: "Compact" }
  ];
  el("densityGrid").innerHTML = densities.map((d) => `
    <button class="seg-btn ${(currentSettings.density || "comfortable") === d.id ? "active" : ""}" data-density="${d.id}">${d.name}</button>
  `).join("");
  el("densityGrid").querySelectorAll("[data-density]").forEach((b) => {
    b.addEventListener("click", async () => {
      await saveSettings({ density: b.dataset.density, compactMode: b.dataset.density === "compact" });
      renderAppearanceControls();
    });
  });
}

function renderAccounts() {
  const list = el("accountsList");
  const composeSelect = el("defaultComposeAccount");

  if (currentAccounts.length === 0) {
    list.innerHTML = `<div class="acc-row"><span style="color:var(--muted)">No signed-in Gmail accounts detected in Chrome yet.</span></div>`;
    composeSelect.innerHTML = `<option value="">None</option>`;
    return;
  }

  list.innerHTML = currentAccounts.map((acc) => `
    <div class="acc-row">
      <div>
        <strong>${escapeHtml(acc.email)}</strong>
        <div style="font-size:12px;color:var(--muted)">${acc.fullCount || 0} unread • Chrome session /u/${acc.feedIndex ?? 0}</div>
      </div>
      <input type="checkbox" class="switch acc-toggle" data-id="${escapeHtml(acc.id)}" ${acc.enabled ? "checked" : ""} />
    </div>
  `).join("");

  list.querySelectorAll(".acc-toggle").forEach((sw) => {
    sw.addEventListener("change", async () => {
      const res = await chrome.runtime.sendMessage({ type: "TOGGLE_ACCOUNT", accountId: sw.dataset.id });
      if (res?.ok) {
        currentAccounts = res.accounts;
        flashSaved("Account updated");
      }
    });
  });

  composeSelect.innerHTML = currentAccounts
    .map((a) => `<option value="${escapeHtml(a.email)}">${escapeHtml(a.email)}</option>`)
    .join("");
  composeSelect.value = currentSettings.defaultComposeAccount || currentAccounts[0]?.email || "";
}

function bindToggle(id, key) {
  const node = el(id);
  if (!node) return;
  node.checked = Boolean(currentSettings[key]);
  node.addEventListener("change", () => saveSettings({ [key]: node.checked }));
}

function bindValue(id, key, transform = (v) => v) {
  const node = el(id);
  if (!node) return;
  node.value = currentSettings[key] ?? "";
  node.addEventListener("change", () => saveSettings({ [key]: transform(node.value) }));
}

function setupTabs() {
  document.querySelectorAll(".nav-link[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-link[data-tab]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const target = btn.dataset.tab;
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
      el(`tab-${target}`)?.classList.remove("hidden");
    });
  });
}

async function init() {
  setupTabs();
  const res = await chrome.runtime.sendMessage({ type: "GET_STATE" });
  if (!res?.ok) return;
  currentSettings = res.settings;
  currentAccounts = res.accounts;

  applyThemeAndAccent();
  renderPresets();
  syncResizeUI();
  renderAppearanceControls();
  renderAccounts();

  const onSliderInput = () => {
    el("widthVal").textContent = el("widthRange").value;
    el("heightVal").textContent = el("heightRange").value;
  };
  const onSliderChange = async () => {
    await saveSettings({
      sizePreset: "custom",
      popupWidth: Number(el("widthRange").value),
      popupHeight: Number(el("heightRange").value)
    });
    renderPresets();
  };
  el("widthRange").addEventListener("input", onSliderInput);
  el("heightRange").addEventListener("input", onSliderInput);
  el("widthRange").addEventListener("change", onSliderChange);
  el("heightRange").addEventListener("change", onSliderChange);

  el("soundPreset").innerHTML = Object.entries(SOUND_PRESETS)
    .map(([k, v]) => `<option value="${k}">${escapeHtml(v.label)}</option>`)
    .join("");
  bindValue("soundPreset", "soundPreset");

  el("btnTestSound").addEventListener("click", () => {
    playNotificationSound(el("soundPreset").value, currentSettings.soundVolume || 0.7);
  });

  el("btnTestVoice").addEventListener("click", () => {
    if (chrome.tts) {
      chrome.tts.speak("New email received in MailPulse.", {
        rate: currentSettings.ttsRate || 1.05
      });
    }
  });

  bindValue("defaultView", "defaultView");
  bindValue("pollIntervalSec", "pollIntervalSec", Number);
  bindValue("openEmailMode", "openEmailMode");
  bindValue("defaultComposeAccount", "defaultComposeAccount");
  bindToggle("showBadgeCount", "showBadgeCount");
  bindToggle("showFolderSidebar", "showFolderSidebar");
  bindToggle("otpAutoExtract", "otpAutoExtract");
  bindToggle("mailtoIntercept", "mailtoIntercept");
  bindToggle("enableDragResize", "enableDragResize");
  bindToggle("unifiedInbox", "unifiedInbox");
  bindToggle("showAvatars", "showAvatars");
  bindToggle("showPreview", "showPreview");
  bindToggle("groupByCategory", "groupByCategory");
  bindToggle("desktopNotifications", "desktopNotifications");
  bindToggle("soundEnabled", "soundEnabled");
  bindToggle("ttsEnabled", "ttsEnabled");
  bindToggle("dndEnabled", "dndEnabled");
  bindValue("dndStart", "dndStart");
  bindValue("dndEnd", "dndEnd");

  el("btnRefreshAccounts").addEventListener("click", async () => {
    const r = await chrome.runtime.sendMessage({ type: "SYNC_NOW" });
    if (r?.ok) {
      currentAccounts = r.accounts;
      renderAccounts();
      flashSaved(`Found ${currentAccounts.length} account(s)`);
    }
  });

  el("btnOpenGmailLogin").addEventListener("click", () => {
    chrome.tabs.create({ url: "https://accounts.google.com/AddSession?service=mail" });
  });

  if (isSidePanel) {
    el("btnBackToInbox")?.classList.remove("hidden");
    el("btnBackToInbox")?.addEventListener("click", () => {
      window.location.href = chrome.runtime.getURL("src/popup/popup.html?mode=sidepanel");
    });
  }
}

init();
