import { DEFAULT_SETTINGS } from "../shared/defaults.js";
import { extractOtp, isDndActive } from "../shared/utils.js";

const POLL_ALARM = "mailpulse-poll";
const ACCOUNT_COLORS = ["#2563EB", "#7C3AED", "#059669", "#D97706", "#DC2626"];
const LEGACY_DEMO_ACCOUNTS = new Set(["acc_personal", "acc_work", "acc_team"]);

function stripLegacyDemoData(accounts = [], emails = []) {
  const cleanAccounts = accounts.filter((a) => a && !LEGACY_DEMO_ACCOUNTS.has(a.id) && a.provider !== "demo");
  const cleanEmails = emails.filter((e) => e && !LEGACY_DEMO_ACCOUNTS.has(e.accountId));
  return { cleanAccounts, cleanEmails };
}

async function getState() {
  const data = await chrome.storage.local.get([
    "settings",
    "accounts",
    "emails",
    "pendingMailto",
    "lastSync",
    "syncNote"
  ]);
  const { cleanAccounts, cleanEmails } = stripLegacyDemoData(data.accounts, data.emails);

  if (
    (data.accounts && cleanAccounts.length !== data.accounts.length) ||
    (data.emails && cleanEmails.length !== data.emails.length)
  ) {
    await chrome.storage.local.set({ accounts: cleanAccounts, emails: cleanEmails });
  }

  return {
    settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) },
    accounts: cleanAccounts,
    emails: cleanEmails,
    pendingMailto: data.pendingMailto || null,
    lastSync: data.lastSync || null,
    syncNote: data.syncNote || ""
  };
}

async function ensureInitialized() {
  const data = await chrome.storage.local.get(["settings", "accounts", "emails"]);
  const updates = {};
  if (!data.settings) updates.settings = DEFAULT_SETTINGS;
  const { cleanAccounts, cleanEmails } = stripLegacyDemoData(data.accounts, data.emails);
  updates.accounts = cleanAccounts;
  updates.emails = cleanEmails;
  await chrome.storage.local.set(updates);

  await syncLoggedInGmailAccounts(false);
  await schedulePollAlarm();
}

async function schedulePollAlarm() {
  const { settings } = await getState();
  const periodMinutes = Math.max(0.5, (settings.pollIntervalSec || 30) / 60);
  await chrome.alarms.clear(POLL_ALARM);
  chrome.alarms.create(POLL_ALARM, { periodInMinutes: periodMinutes });
}

async function updateBadge() {
  const { settings, accounts, emails } = await getState();
  const enabledIds = new Set(accounts.filter((a) => a.enabled).map((a) => a.id));
  const unreadCount = emails.filter(
    (e) =>
      e.unread &&
      enabledIds.has(e.accountId) &&
      !e.labels.includes("TRASH") &&
      !e.labels.includes("ARCHIVE")
  ).length;

  if (settings.showBadgeCount && unreadCount > 0) {
    await chrome.action.setBadgeText({ text: unreadCount > 99 ? "99+" : String(unreadCount) });
    await chrome.action.setBadgeBackgroundColor({ color: settings.badgeColor || "#2563EB" });
  } else {
    await chrome.action.setBadgeText({ text: "" });
  }
}

function decodeXmlEntities(str = "") {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseAtomFeed(xmlText, feedIndex) {
  if (!xmlText || !xmlText.includes("<feed")) return null;

  const feedTitleMatch = xmlText.match(/<title[^>]*>([\s\S]*?)<\/title>/);
  const feedTitle = feedTitleMatch ? decodeXmlEntities(feedTitleMatch[1].trim()) : "";
  const emailMatch = feedTitle.match(/[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}/);
  const accountEmail = emailMatch ? emailMatch[0].toLowerCase() : null;
  if (!accountEmail) return null;

  const fullCountMatch = xmlText.match(/<fullcount>(\d+)<\/fullcount>/);
  const fullCount = fullCountMatch ? Number(fullCountMatch[1]) : 0;

  const entries = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;
  while ((match = entryRegex.exec(xmlText)) !== null) {
    const block = match[1];
    const tag = (name) => {
      const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`));
      return m ? decodeXmlEntities(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim()) : "";
    };
    const linkMatch = block.match(/<link[^>]+href="([^"]+)"/);
    const link = linkMatch ? decodeXmlEntities(linkMatch[1]) : `https://mail.google.com/mail/u/${feedIndex}/#inbox`;
    const id = tag("id") || `atom_${feedIndex}_${Date.now()}_${Math.random()}`;
    const msgIdFromLink = (link.match(/message_id=([0-9a-fA-F]+)/) || [])[1];
    const decIdMatch = id.match(/(\d{10,})/);
    const messageId = msgIdFromLink || (decIdMatch ? BigInt(decIdMatch[1]).toString(16) : "");
    const subject = tag("title") || "(No Subject)";
    const snippet = tag("summary");
    const date = tag("issued") || tag("modified") || new Date().toISOString();
    const authorBlock = tag("author");
    const fromName = (authorBlock.match(/<name>([\s\S]*?)<\/name>/) || [])[1] || "Gmail Sender";
    const fromEmail = (authorBlock.match(/<email>([\s\S]*?)<\/email>/) || [])[1] || "";

    entries.push({
      id,
      messageId,
      accountId: `gmail_${accountEmail}`,
      feedIndex,
      link,
      fromName: decodeXmlEntities(fromName),
      fromEmail: decodeXmlEntities(fromEmail),
      subject,
      snippet,
      body: snippet,
      date,
      unread: true,
      starred: false,
      labels: ["INBOX"]
    });
  }

  return { accountEmail, fullCount, entries };
}

function decodeQuotedPrintable(str) {
  const bytes = [];
  const cleaned = str.replace(/=\r?\n/g, "");
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
      bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(cleaned.charCodeAt(i));
    }
  }
  try {
    return new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(bytes));
  } catch {
    return cleaned;
  }
}

function decodeBase64Utf8(b64) {
  try {
    const bin = atob(b64.replace(/\s+/g, ""));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } catch {
    return "";
  }
}

function stripHtmlToText(html) {
  return decodeXmlEntities(
    html
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<\/div>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

function extractReadableBodyFromMime(raw) {
  if (!raw) return "";
  // Check if Gmail wrapped it in <pre>
  const preMatch = raw.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
  const mime = preMatch ? decodeXmlEntities(preMatch[1]) : raw;

  // Look for text/plain part
  const plainMatch = mime.match(/Content-Type:\s*text\/plain[^\r\n]*(?:\r?\n[^\r\n]+)*?\r?\n\r?\n([\s\S]*?)(?:\r?\n--[A-Za-z0-9'()+_,\-./:=? ]+|$)/i);
  if (plainMatch) {
    const headerBlock = plainMatch[0].split(/\r?\n\r?\n/)[0];
    let body = plainMatch[1].trim();
    if (/Content-Transfer-Encoding:\s*base64/i.test(headerBlock)) {
      body = decodeBase64Utf8(body) || body;
    } else if (/Content-Transfer-Encoding:\s*quoted-printable/i.test(headerBlock)) {
      body = decodeQuotedPrintable(body);
    }
    if (body) return body;
  }

  // Fallback to text/html part
  const htmlMatch = mime.match(/Content-Type:\s*text\/html[^\r\n]*(?:\r?\n[^\r\n]+)*?\r?\n\r?\n([\s\S]*?)(?:\r?\n--[A-Za-z0-9'()+_,\-./:=? ]+|$)/i);
  if (htmlMatch) {
    const headerBlock = htmlMatch[0].split(/\r?\n\r?\n/)[0];
    let body = htmlMatch[1].trim();
    if (/Content-Transfer-Encoding:\s*base64/i.test(headerBlock)) {
      body = decodeBase64Utf8(body) || body;
    } else if (/Content-Transfer-Encoding:\s*quoted-printable/i.test(headerBlock)) {
      body = decodeQuotedPrintable(body);
    }
    return stripHtmlToText(body);
  }

  // Single-part plain email (headers followed by blank line)
  const splitIdx = mime.search(/\r?\n\r?\n/);
  if (splitIdx > 0 && !mime.trimStart().startsWith("<")) {
    return mime.slice(splitIdx).trim();
  }
  return "";
}

const ikCache = new Map();

function extractBalancedArray(str, startIdx) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = startIdx; i < str.length; i++) {
    const ch = str[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "[") depth++;
    else if (ch === "]") {
      depth--;
      if (depth === 0) return str.slice(startIdx, i + 1);
    }
  }
  return null;
}

function parseTbThreadsFromHtml(html, accountEmail, feedIndex) {
  const results = [];
  if (!html) return results;
  let searchFrom = 0;
  while (true) {
    const idx = html.indexOf('["tb",', searchFrom);
    if (idx === -1) break;
    searchFrom = idx + 6;
    const rawArr = extractBalancedArray(html, idx);
    if (!rawArr) continue;
    try {
      const tb = JSON.parse(rawArr);
      const rows = Array.isArray(tb[2]) ? tb[2] : [];
      for (const row of rows) {
        if (!Array.isArray(row) || typeof row[0] !== "string") continue;
        const threadId = row[0];
        // Find labels array (e.g. ["^all","^i","^u"])
        const labelArr = row.find((c) => Array.isArray(c) && c.some((v) => typeof v === "string" && v.startsWith("^"))) || [];
        const unread = labelArr.includes("^u");
        const starred = labelArr.includes("^t");
        // Extract string fields for sender, subject, snippet
        const strFields = row.filter((c) => typeof c === "string");
        const subject = stripHtmlToText(strFields[4] || strFields[3] || "(No Subject)") || "(No Subject)";
        const snippet = stripHtmlToText(strFields[5] || strFields[4] || "");
        const fromRaw = stripHtmlToText(strFields[3] || strFields[2] || "Gmail");
        const fromName = fromRaw.replace(/<[^>]+>/g, "").trim() || "Gmail";
        // Find numeric timestamp (13-digit ms)
        const ts = row.find((c) => typeof c === "number" && c > 1_000_000_000_000);
        const date = ts ? new Date(ts).toISOString() : new Date().toISOString();

        results.push({
          id: `th_${accountEmail}_${threadId}`,
          messageId: threadId,
          accountId: `gmail_${accountEmail}`,
          feedIndex,
          link: `https://mail.google.com/mail/u/${feedIndex}/#inbox/${threadId}`,
          fromName,
          fromEmail: "",
          subject,
          snippet,
          body: snippet,
          date,
          unread,
          starred,
          labels: ["INBOX"]
        });
      }
    } catch {
      // Ignore malformed chunk
    }
  }
  return results;
}

async function fetchGmailPageAndThreads(feedIndex, knownEmail = null) {
  try {
    const res = await fetch(`https://mail.google.com/mail/u/${feedIndex}/`, {
      credentials: "include",
      cache: "no-store"
    });
    if (!res.ok || res.url.includes("accounts.google.com")) return null;
    const html = await res.text();
    const ikMatch =
      html.match(/"ik"\s*:\s*"([a-f0-9]{6,20})"/i) ||
      html.match(/\bik=([a-f0-9]{6,20})\b/i) ||
      html.match(/GLOBALS=\[[\s\S]{0,1500}?,"([a-f0-9]{8,16})"/i);
    if (ikMatch) ikCache.set(feedIndex, ikMatch[1]);

    const emailMatch = html.match(/["']([\w.+-]+@(?:gmail\.com|googlemail\.com|[\w.-]+\.[a-zA-Z]{2,}))["']/i);
    const accountEmail = (knownEmail || (emailMatch ? emailMatch[1] : null))?.toLowerCase() || null;
    if (!accountEmail) return null;

    const avatarMatch = html.match(/https:\/\/lh3\.googleusercontent\.com\/a\/[A-Za-z0-9_=-]+/);
    const avatarUrl = avatarMatch ? avatarMatch[0] : "";

    const threads = parseTbThreadsFromHtml(html, accountEmail, feedIndex);
    return { accountEmail, avatarUrl, threads };
  } catch {
    return null;
  }
}

async function getGmailIk(feedIndex) {
  if (ikCache.has(feedIndex)) return ikCache.get(feedIndex);
  try {
    const res = await fetch(`https://mail.google.com/mail/u/${feedIndex}/`, {
      credentials: "include",
      cache: "no-store"
    });
    if (!res.ok || res.url.includes("accounts.google.com")) return null;
    const html = await res.text();
    const m =
      html.match(/"ik"\s*:\s*"([a-f0-9]{6,20})"/i) ||
      html.match(/\bik=([a-f0-9]{6,20})\b/i) ||
      html.match(/GLOBALS=\[[\s\S]{0,1500}?,"([a-f0-9]{8,16})"/i);
    if (m) {
      ikCache.set(feedIndex, m[1]);
      return m[1];
    }
  } catch { /* ignore */ }
  return null;
}

function extractRawHtmlBody(html) {
  if (!html) return "";
  const msgIdx = html.search(/<table[^>]*class=["']?message["']?[^>]*>/i);
  if (msgIdx === -1) return "";
  const afterMsg = html.slice(msgIdx);
  const bodyStartMatch = afterMsg.match(/<td[^>]*colspan=["']?2["']?[^>]*>([\s\S]*)/i);
  if (!bodyStartMatch) return "";
  let bodyHtml = bodyStartMatch[1];
  const endMarker = bodyHtml.search(/<\/body>|<script[^>]*>\s*function\s+Print/i);
  if (endMarker > 0) bodyHtml = bodyHtml.slice(0, endMarker);
  return bodyHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .trim();
}

function extractBodyFromPrintView(html) {
  const bodyHtml = extractRawHtmlBody(html);
  return bodyHtml ? stripHtmlToText(bodyHtml) : "";
}

async function fetchFullEmailBody(email) {
  if (!email?.messageId) return { body: email?.body || email?.snippet || "", rawHtml: "" };
  const feedIndex = email.feedIndex ?? 0;
  const ik = await getGmailIk(feedIndex);
  const ikParam = ik ? `&ik=${encodeURIComponent(ik)}` : "";

  // 1. Try Gmail Print View (cleanest full HTML/text body)
  try {
    const ptUrl = `https://mail.google.com/mail/u/${feedIndex}/?ui=2${ikParam}&view=pt&search=all&th=${encodeURIComponent(email.messageId)}`;
    const res = await fetch(ptUrl, { credentials: "include", cache: "no-store" });
    if (res.ok && !res.url.includes("accounts.google.com")) {
      const html = await res.text();
      const parsed = extractBodyFromPrintView(html);
      if (parsed) return { body: parsed, rawHtml: html };
      if (html.includes("maincontent") || html.includes("message")) {
        return { body: stripHtmlToText(html), rawHtml: html };
      }
    }
  } catch { /* fallback below */ }

  // 2. Fallback: Show Original (view=om)
  try {
    const omUrl = `https://mail.google.com/mail/u/${feedIndex}/?ui=2${ikParam}&view=om&th=${encodeURIComponent(email.messageId)}`;
    const res = await fetch(omUrl, { credentials: "include", cache: "no-store" });
    if (res.ok && !res.url.includes("accounts.google.com")) {
      const text = await res.text();
      const parsed = extractReadableBodyFromMime(text);
      if (parsed) return { body: parsed, rawHtml: "" };
    }
  } catch { /* ignore */ }

  return { body: email.body || email.snippet || "", rawHtml: "" };
}

async function detectEmailFromGmailHtml(feedIndex) {
  try {
    const res = await fetch(`https://mail.google.com/mail/u/${feedIndex}/`, {
      credentials: "include",
      cache: "no-store"
    });
    if (!res.ok || res.url.includes("accounts.google.com")) return null;
    const html = await res.text();
    const m = html.match(/["']([\w.+-]+@(?:gmail\.com|googlemail\.com|[\w.-]+\.[a-zA-Z]{2,}))["']/i);
    return m ? m[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

async function getChromeProfileEmail() {
  if (!chrome.identity?.getProfileUserInfo) return null;
  try {
    const info = await chrome.identity.getProfileUserInfo({ accountStatus: "ANY" });
    return info?.email ? info.email.toLowerCase() : null;
  } catch {
    return null;
  }
}

async function syncLoggedInGmailAccounts(notifyNew = true, tabBridgePayloads = []) {
  const { settings, accounts: prevAccounts, emails: prevEmails } = await getState();
  const maxProbe = settings.maxAccountProbe || 5;

  const prevAccountMap = new Map(prevAccounts.map((a) => [a.id, a]));
  const prevEmailMap = new Map(prevEmails.map((e) => [e.id, e]));

  const discoveredAccounts = [];
  const seenEmails = new Set();
  const freshEmails = [];
  let newNotifications = 0;
  let atomBlockedStatus = null;

  for (let idx = 0; idx < maxProbe; idx++) {
    const url = `https://mail.google.com/mail/u/${idx}/feed/atom`;
    try {
      const res = await fetch(url, {
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/atom+xml, application/xml, text/xml, */*" }
      });
      if (res.ok && !res.url.includes("accounts.google.com")) {
        const xml = await res.text();
        const parsed = parseAtomFeed(xml, idx);
        if (parsed && !seenEmails.has(parsed.accountEmail)) {
          seenEmails.add(parsed.accountEmail);
          const accId = `gmail_${parsed.accountEmail}`;
          const existingAcc = prevAccountMap.get(accId);
          discoveredAccounts.push({
            id: accId,
            name: existingAcc?.name || parsed.accountEmail.split("@")[0],
            email: parsed.accountEmail,
            feedIndex: idx,
            color: existingAcc?.color || ACCOUNT_COLORS[discoveredAccounts.length % ACCOUNT_COLORS.length],
            enabled: existingAcc ? existingAcc.enabled : true,
            fullCount: parsed.fullCount
          });

          // Also fetch ALL inbox threads (both read & unread) from Gmail's web session
          const pageData = await fetchGmailPageAndThreads(idx, parsed.accountEmail);
          if (pageData?.avatarUrl) {
            discoveredAccounts[discoveredAccounts.length - 1].avatarUrl = pageData.avatarUrl;
          } else if (existingAcc?.avatarUrl) {
            discoveredAccounts[discoveredAccounts.length - 1].avatarUrl = existingAcc.avatarUrl;
          }
          const seenMsgIds = new Set();

          for (const item of parsed.entries) {
            seenMsgIds.add(item.messageId);
            const prev = prevEmailMap.get(item.id);
            if (prev) {
              freshEmails.push({
                ...item,
                unread: prev.unread,
                starred: prev.starred,
                labels: prev.labels,
                body: prev.body || item.body,
                fullLoaded: prev.fullLoaded || false
              });
            } else {
              freshEmails.push(item);
              if (notifyNew && (existingAcc ? existingAcc.enabled : true)) {
                newNotifications++;
                await notifyNewEmail(item, settings);
              }
            }
          }

          if (pageData?.threads?.length) {
            for (const th of pageData.threads) {
              if (seenMsgIds.has(th.messageId)) continue;
              const prev = prevEmailMap.get(th.id);
              freshEmails.push(
                prev
                  ? {
                      ...th,
                      starred: prev.starred,
                      labels: prev.labels,
                      body: prev.body || th.body,
                      fullLoaded: prev.fullLoaded || false
                    }
                  : th
              );
            }
          }
          continue;
        }
      } else if (idx === 0) {
        atomBlockedStatus = res.url.includes("accounts.google.com") ? "login_required" : `http_${res.status}`;
      }

      // Fallback: detect logged-in Gmail account & all threads from Gmail web session HTML
      const pageData = await fetchGmailPageAndThreads(idx);
      if (pageData && !seenEmails.has(pageData.accountEmail)) {
        seenEmails.add(pageData.accountEmail);
        const accId = `gmail_${pageData.accountEmail}`;
        const existingAcc = prevAccountMap.get(accId);
        discoveredAccounts.push({
          id: accId,
          name: pageData.accountEmail.split("@")[0],
          email: pageData.accountEmail,
          feedIndex: idx,
          color: existingAcc?.color || ACCOUNT_COLORS[discoveredAccounts.length % ACCOUNT_COLORS.length],
          enabled: existingAcc ? existingAcc.enabled : true,
          fullCount: pageData.threads.filter((t) => t.unread).length
        });
        for (const th of pageData.threads) {
          freshEmails.push(th);
        }
      }
    } catch {
      // Network error or offline
    }
  }

  // Final fallback: Chrome signed-in profile email
  if (discoveredAccounts.length === 0) {
    const profileEmail = await getChromeProfileEmail();
    if (profileEmail) {
      const accId = `gmail_${profileEmail}`;
      const existingAcc = prevAccountMap.get(accId);
      discoveredAccounts.push({
        id: accId,
        name: profileEmail.split("@")[0],
        email: profileEmail,
        feedIndex: 0,
        color: ACCOUNT_COLORS[0],
        enabled: existingAcc ? existingAcc.enabled : true,
        fullCount: 0
      });
    }
  }

  const orderMap = new Map(prevAccounts.map((a, i) => [a.id, i]));
  discoveredAccounts.sort((a, b) => {
    const ia = orderMap.has(a.id) ? orderMap.get(a.id) : 999;
    const ib = orderMap.has(b.id) ? orderMap.get(b.id) : 999;
    return ia - ib;
  });

  // Merge live Gmail tab bridge results first (includes both read & unread latest emails)
  const seenBridgeKeys = new Set(freshEmails.map((e) => `${e.accountId}:${e.messageId || e.subject}`));
  for (const payload of tabBridgePayloads) {
    if (!payload?.accountEmail || !Array.isArray(payload.emails)) continue;
    const accId = `gmail_${payload.accountEmail}`;
    if (!seenEmails.has(payload.accountEmail)) {
      seenEmails.add(payload.accountEmail);
      const existingAcc = prevAccountMap.get(accId);
      discoveredAccounts.push({
        id: accId,
        name: payload.accountEmail.split("@")[0],
        email: payload.accountEmail,
        feedIndex: payload.feedIndex ?? 0,
        avatarUrl: payload.avatarUrl || existingAcc?.avatarUrl || "",
        color: existingAcc?.color || ACCOUNT_COLORS[discoveredAccounts.length % ACCOUNT_COLORS.length],
        enabled: existingAcc ? existingAcc.enabled : true,
        fullCount: payload.emails.filter((e) => e.unread).length
      });
    } else if (payload.avatarUrl) {
      const targetAcc = discoveredAccounts.find((a) => a.id === accId);
      if (targetAcc) targetAcc.avatarUrl = payload.avatarUrl;
    }
    for (const item of payload.emails) {
      const key = `${item.accountId}:${item.messageId || item.subject}`;
      if (seenBridgeKeys.has(key)) continue;
      seenBridgeKeys.add(key);
      const prev = prevEmailMap.get(item.id);
      freshEmails.push({
        ...item,
        fromBridge: true,
        body: prev?.fullLoaded ? prev.body : item.body,
        bodyHtml: prev?.bodyHtml || "",
        fullLoaded: prev?.fullLoaded || false,
        labels: prev?.labels || ["INBOX"]
      });
    }
  }

  // Preserve any previously synced read/all emails from the Gmail DOM bridge
  for (const prev of prevEmails) {
    if (prev.fromBridge) {
      const key = `${prev.accountId}:${prev.messageId || prev.subject}`;
      if (!seenBridgeKeys.has(key)) {
        seenBridgeKeys.add(key);
        freshEmails.push(prev);
      }
    }
  }

  freshEmails.sort((a, b) => new Date(b.date) - new Date(a.date));

  let syncNote = "";
  if (discoveredAccounts.length === 0) {
    syncNote = "No signed-in Gmail accounts detected in Chrome.";
  } else if (freshEmails.length === 0 && atomBlockedStatus) {
    syncNote = `Connected (${discoveredAccounts.map((a) => a.email).join(", ")}), but Gmail feed returned ${atomBlockedStatus}. Open Gmail once to refresh your session.`;
  } else if (freshEmails.length === 0) {
    syncNote = `Connected to ${discoveredAccounts.map((a) => a.email).join(", ")} — 0 unread emails in Inbox.`;
  }

  await chrome.storage.local.set({
    accounts: discoveredAccounts,
    emails: freshEmails,
    lastSync: new Date().toISOString(),
    syncNote
  });
  await updateBadge();

  return {
    accounts: discoveredAccounts,
    emails: freshEmails,
    newCount: newNotifications,
    syncNote
  };
}

async function notifyNewEmail(email, settings) {
  if (isDndActive(settings)) return;

  const otp = settings.otpAutoExtract ? extractOtp(email.subject, email.body || email.snippet) : null;
  const title = otp ? `${email.fromName} • Code: ${otp}` : email.fromName;
  const message = `${email.subject}\n${email.snippet || ""}`.slice(0, 180);

  if (settings.desktopNotifications) {
    chrome.notifications.create(`mailpulse_${email.id}`, {
      type: "basic",
      iconUrl: chrome.runtime.getURL("assets/icons/icon128.png"),
      title,
      message,
      buttons: [{ title: "Mark as Read" }, { title: "Archive" }],
      priority: 1
    });
  }

  if (settings.ttsEnabled && chrome.tts) {
    chrome.tts.speak(`New email from ${email.fromName}. ${email.subject}`, {
      rate: settings.ttsRate || 1.0,
      enqueue: true
    });
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await ensureInitialized();
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "mailpulse-sidepanel",
      title: "Open MailPulse Side Panel",
      contexts: ["all"]
    });
    chrome.contextMenus.create({
      id: "mailpulse-compose",
      title: "Compose with MailPulse",
      contexts: ["all"]
    });
  });
});

chrome.runtime.onStartup.addListener(ensureInitialized);

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "mailpulse-sidepanel" && tab?.windowId) {
    await chrome.sidePanel.open({ windowId: tab.windowId });
  } else if (info.menuItemId === "mailpulse-compose") {
    await chrome.storage.local.set({
      pendingMailto: { to: "", subject: "", body: info.selectionText || "" }
    });
    if (tab?.windowId) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
    }
  }
});

chrome.notifications.onButtonClicked.addListener(async (notifId, btnIdx) => {
  if (!notifId.startsWith("mailpulse_")) return;
  const emailId = notifId.replace("mailpulse_", "");
  const { emails } = await getState();
  const updated = emails.map((e) => {
    if (e.id !== emailId) return e;
    if (btnIdx === 0) return { ...e, unread: false };
    if (btnIdx === 1) return { ...e, unread: false, labels: ["ARCHIVE"] };
    return e;
  });
  await chrome.storage.local.set({ emails: updated });
  await updateBadge();
  chrome.notifications.clear(notifId);
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === POLL_ALARM) {
    await syncLoggedInGmailAccounts(true);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    const state = await getState();

    switch (msg.type) {
      case "GET_STATE": {
        sendResponse({ ok: true, ...state });
        break;
      }

      case "GMAIL_BRIDGE_SYNC": {
        const { accountEmail, feedIndex, avatarUrl, emails: bridgeEmails } = msg;
        if (!accountEmail || !Array.isArray(bridgeEmails)) {
          sendResponse({ ok: false });
          break;
        }
        const accId = `gmail_${accountEmail}`;
        let accounts = [...state.accounts];
        const existingAccIdx = accounts.findIndex((a) => a.id === accId);
        if (existingAccIdx === -1) {
          accounts.push({
            id: accId,
            name: accountEmail.split("@")[0],
            email: accountEmail,
            feedIndex: feedIndex ?? 0,
            avatarUrl: avatarUrl || "",
            color: ACCOUNT_COLORS[accounts.length % ACCOUNT_COLORS.length],
            enabled: true,
            fullCount: bridgeEmails.filter((e) => e.unread).length
          });
        } else if (avatarUrl) {
          accounts[existingAccIdx] = { ...accounts[existingAccIdx], avatarUrl };
        }

        const existingMap = new Map(state.emails.map((e) => [e.id, e]));
        const byMsgKey = new Map();
        for (const e of state.emails) {
          byMsgKey.set(`${e.accountId}:${e.messageId || e.subject}`, e);
        }

        for (const item of bridgeEmails) {
          const prev = existingMap.get(item.id) || byMsgKey.get(`${item.accountId}:${item.messageId || item.subject}`);
          const merged = {
            ...item,
            fromBridge: true,
            body: prev?.fullLoaded ? prev.body : item.body,
            bodyHtml: prev?.bodyHtml || "",
            fullLoaded: prev?.fullLoaded || false,
            labels: prev?.labels || ["INBOX"]
          };
          existingMap.set(merged.id, merged);
        }

        const mergedEmails = Array.from(existingMap.values()).sort(
          (a, b) => new Date(b.date) - new Date(a.date)
        );
        await chrome.storage.local.set({ accounts, emails: mergedEmails, syncNote: "" });
        await updateBadge();
        sendResponse({ ok: true });
        break;
      }

      case "SYNC_NOW": {
        let tabBridgePayloads = [];
        try {
          const gmailTabs = await chrome.tabs.query({ url: "https://mail.google.com/*" });
          const responses = await Promise.all(
            gmailTabs.map((t) =>
              chrome.tabs.sendMessage(t.id, { type: "REQUEST_GMAIL_SYNC" }).catch(() => null)
            )
          );
          tabBridgePayloads = responses.filter((r) => r?.ok && r.accountEmail);
        } catch { /* ignore */ }
        const res = await syncLoggedInGmailAccounts(false, tabBridgePayloads);
        sendResponse({ ok: true, ...res });
        break;
      }

      case "FETCH_FULL_EMAIL": {
        const target = state.emails.find((e) => e.id === msg.emailId);
        if (!target) {
          sendResponse({ ok: false, error: "Email not found" });
          break;
        }
        const { body: fullBody, rawHtml } = await fetchFullEmailBody(target);
        const bodyHtmlMatch = rawHtml ? extractRawHtmlBody(rawHtml) : "";
        const emails = state.emails.map((e) =>
          e.id === target.id
            ? {
                ...e,
                body: fullBody || e.body,
                bodyHtml: bodyHtmlMatch || e.bodyHtml || "",
                fullLoaded: Boolean(fullBody && fullBody !== e.snippet)
              }
            : e
        );
        await chrome.storage.local.set({ emails });
        sendResponse({ ok: true, body: fullBody, bodyHtml: bodyHtmlMatch, rawHtml, emails });
        break;
      }

      case "UPDATE_SETTINGS": {
        const nextSettings = { ...state.settings, ...(msg.payload || {}) };
        await chrome.storage.local.set({ settings: nextSettings });
        await updateBadge();
        await schedulePollAlarm();
        sendResponse({ ok: true, settings: nextSettings });
        break;
      }

      case "EMAIL_ACTION": {
        const { action, emailId, label } = msg;
        const emails = state.emails.map((e) => {
          if (e.id !== emailId) return e;
          switch (action) {
            case "markRead":
              return { ...e, unread: false };
            case "markUnread":
              return { ...e, unread: true };
            case "toggleStar":
              return { ...e, starred: !e.starred };
            case "archive":
              return { ...e, unread: false, labels: ["ARCHIVE"] };
            case "trash":
              return { ...e, unread: false, labels: ["TRASH"] };
            case "moveLabel":
              if (label === "STARRED") return { ...e, starred: true };
              if (label === "ARCHIVE") return { ...e, unread: false, labels: ["ARCHIVE"] };
              if (label === "TRASH") return { ...e, unread: false, labels: ["TRASH"] };
              return { ...e, labels: ["INBOX"] };
            default:
              return e;
          }
        });

        await chrome.storage.local.set({ emails });
        await updateBadge();
        sendResponse({ ok: true, emails });
        break;
      }

      case "REORDER_ACCOUNTS": {
        await chrome.storage.local.set({ accounts: msg.accounts });
        await updateBadge();
        sendResponse({ ok: true, accounts: msg.accounts });
        break;
      }

      case "TOGGLE_ACCOUNT": {
        const accounts = state.accounts.map((a) =>
          a.id === msg.accountId ? { ...a, enabled: !a.enabled } : a
        );
        await chrome.storage.local.set({ accounts });
        await updateBadge();
        sendResponse({ ok: true, accounts });
        break;
      }

      case "MAILTO_COMPOSE": {
        await chrome.storage.local.set({ pendingMailto: msg.payload });
        sendResponse({ ok: true });
        break;
      }

      case "CLEAR_PENDING_MAILTO": {
        await chrome.storage.local.remove("pendingMailto");
        sendResponse({ ok: true });
        break;
      }

      default:
        sendResponse({ ok: false, error: "Unknown message type" });
    }
  })();

  return true;
});
