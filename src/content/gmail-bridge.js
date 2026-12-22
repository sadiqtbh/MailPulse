(() => {
  let syncTimer = null;

  function detectAccountEmail() {
    const titleMatch = document.title.match(/[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}/);
    if (titleMatch) return titleMatch[0].toLowerCase();

    const acctEl = document.querySelector('a[aria-label*="Google Account"], a[aria-label*="@"]');
    const label = acctEl?.getAttribute("aria-label") || "";
    const labelMatch = label.match(/[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}/);
    if (labelMatch) return labelMatch[0].toLowerCase();
    return null;
  }

  function detectAvatarUrl() {
    const img = document.querySelector(
      'a[aria-label*="Google Account"] img, a[href*="SignOutOptions"] img, img[src*="googleusercontent.com/a"]'
    );
    return img?.src || "";
  }

  function getFeedIndex() {
    const m = location.pathname.match(/\/mail\/u\/(\d+)/);
    return m ? Number(m[1]) : 0;
  }

  function scrapeInboxRows(accountEmail, feedIndex) {
    const rows = document.querySelectorAll("tr.zA");
    const items = [];
    rows.forEach((row) => {
      if (row.offsetParent === null) return;
      const idx = items.length;
      const senderEl = row.querySelector(".yW span[email], .yW .yP, .yW .zF");
      const fromEmail = senderEl?.getAttribute("email") || "";
      const fromName = (senderEl?.getAttribute("name") || senderEl?.textContent || "Gmail").trim();

      const subjEl = row.querySelector(".bog, .y6 span");
      const subject = (subjEl?.textContent || "(No Subject)").trim();

      const snipEl = row.querySelector(".y2");
      const snippet = (snipEl?.textContent || "").replace(/^\s*-\s*/, "").trim();

      const timeEl = row.querySelector(".xW span");
      const dateTitle = timeEl?.getAttribute("title") || "";
      const parsedDate = dateTitle ? new Date(dateTitle) : null;
      const date = parsedDate && !isNaN(parsedDate.getTime())
        ? parsedDate.toISOString()
        : new Date(Date.now() - idx * 60_000).toISOString();

      let threadId =
        row.getAttribute("data-legacy-thread-id") ||
        row.querySelector("[data-legacy-thread-id]")?.getAttribute("data-legacy-thread-id") ||
        "";

      if (!threadId) {
        const dt =
          row.getAttribute("data-thread-id") ||
          row.querySelector("[data-thread-id]")?.getAttribute("data-thread-id") ||
          "";
        const decMatch = dt.match(/(\d{10,})/);
        if (decMatch) {
          try {
            threadId = BigInt(decMatch[1]).toString(16);
          } catch { /* ignore */ }
        }
      }
      if (!threadId) threadId = row.id || `dom_${idx}_${subject.slice(0, 16)}`;

      const unread = row.classList.contains("zE");
      const starBtn = row.querySelector('[aria-label*="Starred"], .T-KT-Jp');
      const starred = Boolean(
        starBtn && (starBtn.classList.contains("T-KT-Jp") || /starred/i.test(starBtn.getAttribute("aria-label") || ""))
      );

      items.push({
        id: `dom_${accountEmail}_${threadId}`,
        messageId: threadId,
        accountId: `gmail_${accountEmail}`,
        feedIndex,
        link: `https://mail.google.com/mail/u/${feedIndex}/#inbox/${threadId}`,
        fromName,
        fromEmail,
        subject,
        snippet,
        body: snippet,
        date,
        unread,
        starred,
        labels: ["INBOX"]
      });
    });
    return items;
  }

  function pushSync() {
    const accountEmail = detectAccountEmail();
    if (!accountEmail) return;
    const feedIndex = getFeedIndex();
    const avatarUrl = detectAvatarUrl();
    const emails = scrapeInboxRows(accountEmail, feedIndex);
    if (emails.length === 0) return;

    chrome.runtime.sendMessage({
      type: "GMAIL_BRIDGE_SYNC",
      accountEmail,
      feedIndex,
      avatarUrl,
      emails
    }).catch(() => {});
  }

  function scheduleSync() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(pushSync, 1200);
  }

  const observer = new MutationObserver(scheduleSync);
  observer.observe(document.body, { childList: true, subtree: true });
  setTimeout(pushSync, 1500);
  setInterval(pushSync, 15000);

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === "REQUEST_GMAIL_SYNC") {
      const accountEmail = detectAccountEmail();
      const feedIndex = getFeedIndex();
      const avatarUrl = detectAvatarUrl();
      const emails = accountEmail ? scrapeInboxRows(accountEmail, feedIndex) : [];
      sendResponse({ ok: true, accountEmail, feedIndex, avatarUrl, emails });
    }
  });
})();
