(() => {
  document.addEventListener("click", async (e) => {
    const link = e.target.closest('a[href^="mailto:"]');
    if (!link) return;

    try {
      const data = await chrome.storage.local.get("settings");
      if (data?.settings && data.settings.mailtoIntercept === false) return;

      e.preventDefault();
      const raw = link.getAttribute("href") || "";
      const [addrPart, queryPart] = raw.replace(/^mailto:/i, "").split("?");
      const params = new URLSearchParams(queryPart || "");

      await chrome.runtime.sendMessage({
        type: "MAILTO_COMPOSE",
        payload: {
          to: decodeURIComponent(addrPart || ""),
          subject: params.get("subject") || "",
          body: params.get("body") || ""
        }
      });

      const toast = document.createElement("div");
      toast.textContent = "MailPulse: Compose ready — click the MailPulse toolbar icon!";
      Object.assign(toast.style, {
        position: "fixed",
        bottom: "20px",
        right: "20px",
        zIndex: "2147483647",
        background: "#131722",
        color: "#f1f5f9",
        border: "1px solid #6366f1",
        borderRadius: "10px",
        padding: "10px 14px",
        fontFamily: "system-ui, sans-serif",
        fontSize: "13px",
        fontWeight: "600",
        boxShadow: "0 10px 30px rgba(0,0,0,0.4)"
      });
      document.body.appendChild(toast);
      setTimeout(() => toast.remove(), 3500);
    } catch {
      // Extension context invalidated or unavailable
    }
  });
})();
