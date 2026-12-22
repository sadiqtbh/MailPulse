export const SIZE_PRESETS = {
  compact: { label: "Compact", width: 380, height: 460 },
  standard: { label: "Standard", width: 460, height: 540 },
  spacious: { label: "Spacious", width: 580, height: 590 },
  wide: { label: "Wide", width: 720, height: 595 },
  custom: { label: "Custom", width: 460, height: 540 }
};

export const THEMES = {
  light: { name: "Light" },
  dark: { name: "Dark" },
  system: { name: "System" }
};

export const ACCENT_COLORS = [
  { id: "blue", hex: "#1A73E8", name: "Blue" },
  { id: "indigo", hex: "#6366F1", name: "Indigo" },
  { id: "pink", hex: "#EC4899", name: "Pink" },
  { id: "red", hex: "#EF4444", name: "Red" },
  { id: "orange", hex: "#F59E0B", name: "Orange" },
  { id: "green", hex: "#10B981", name: "Green" },
  { id: "teal", hex: "#06B6D4", name: "Teal" }
];

export const DEFAULT_SETTINGS = {
  // Resizing & Layout
  sizePreset: "standard",
  popupWidth: 460,
  popupHeight: 540,
  enableDragResize: true,
  density: "comfortable", // comfortable | cozy | compact
  compactMode: false,
  showFolderSidebar: false,

  // Appearance (White/Light mode by default)
  theme: "light",
  accentColor: "#1A73E8",
  bgStyle: "default", // default | blur | glass | gradient
  showAvatars: true,
  showPreview: true,
  groupByCategory: true,
  showBadgeCount: true,
  badgeColor: "#1A73E8",

  // Accounts & General
  unifiedInbox: true,
  defaultComposeAccount: "",
  defaultView: "inbox", // inbox | unread
  openEmailMode: "inside", // inside | tab
  pollIntervalSec: 30,

  // Notifications & Audio
  desktopNotifications: true,
  soundEnabled: true,
  soundPreset: "pulse",
  soundVolume: 0.7,
  ttsEnabled: false,
  ttsRate: 1.05,

  // Do Not Disturb
  dndEnabled: false,
  dndStart: "22:00",
  dndEnd: "08:00",
  dndUntil: 0,

  // Smart Features
  otpAutoExtract: true,
  mailtoIntercept: true,
  maxAccountProbe: 5
};

export const LABELS = [
  { id: "INBOX", name: "Inbox", droppable: true },
  { id: "STARRED", name: "Starred", droppable: true },
  { id: "ARCHIVE", name: "Archive", droppable: true },
  { id: "TRASH", name: "Trash", droppable: true }
];

export const CATEGORY_TABS = [
  { id: "INBOX", name: "Inbox" },
  { id: "PRIMARY", name: "Primary" },
  { id: "PROMOTIONS", name: "Promotions" },
  { id: "SOCIAL", name: "Social" }
];
