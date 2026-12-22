export function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function extractOtp(subject = "", body = "") {
  const combined = `${subject}\n${body}`;
  const hasKeyword = /\b(otp|code|verif(?:y|ication)|passcode|pin|2fa|security|auth(?:entication)?|confirm(?:ation)?|token)\b/i.test(combined);
  if (!hasKeyword) return null;

  // Match 4-8 digit codes, optionally hyphenated like 123-456
  const match = combined.match(/(?:code|otp|pin|passcode|token)[^\d\n]{0,20}(\d{3}[-\s]?\d{3}|\d{4,8})\b/i)
    || combined.match(/\b(\d{6}|\d{4}|\d{8})\b/);

  if (!match) return null;
  return match[1].replace(/[-\s]/g, "");
}

export function formatRelativeTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now - date;
  const diffSec = Math.floor(diffMs / 1000);

  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24 && date.getDate() === now.getDate()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return date.toLocaleDateString([], { weekday: "short" });
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function getInitials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AVATAR_PALETTE = [
  "#6366F1", "#8B5CF6", "#EC4899", "#06B6D4",
  "#10B981", "#F59E0B", "#EF4444", "#3B82F6"
];

export function avatarColor(seed = "") {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function isDndActive(settings) {
  if (!settings) return false;
  if (settings.dndUntil && Date.now() < settings.dndUntil) return true;
  if (!settings.dndEnabled) return false;

  const now = new Date();
  const curMins = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = (settings.dndStart || "22:00").split(":").map(Number);
  const [eh, em] = (settings.dndEnd || "08:00").split(":").map(Number);
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;

  if (startMins <= endMins) {
    return curMins >= startMins && curMins < endMins;
  }
  // Overnight quiet hours (e.g., 22:00 to 08:00)
  return curMins >= startMins || curMins < endMins;
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}
