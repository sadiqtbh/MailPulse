<div align="center">

<img src="assets/icons/icon128.png" width="112" alt="MailPulse icon" />

# MailPulse — Smart Gmail Notifier

> [!IMPORTANT]
> **🌟 100% Open Source & Free** — the full source code is public in this repo under the [MIT license](LICENSE). If it helps you, [⭐ star this repo](https://github.com/sadiqtbh/MailPulse/stargazers) — it really helps other people find it.

<div align="center">

[![GitHub stars](https://img.shields.io/github/stars/sadiqtbh/MailPulse?style=for-the-badge&logo=github)](https://github.com/sadiqtbh/MailPulse/stargazers)

</div>


**Gmail, without the tab clutter.**

Check multiple signed-in Gmail accounts, read full formatted emails, copy 2FA codes,
and resize your inbox — directly inside Chrome. Free for everyone, zero telemetry.

[![Version](https://img.shields.io/badge/version-1.0.0-blue)](https://github.com/sadiqtbh/MailPulse/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Chrome Extension](https://img.shields.io/badge/Chrome-Manifest%20V3-orange)](https://mailpulse.sadiqtbh.dev)
[![Free](https://img.shields.io/badge/price-free-brightgreen)](https://mailpulse.sadiqtbh.dev)

[Chrome Web Store](https://chromewebstore.google.com/detail/ajpmknjlohngmhfioacefcepneocbahp) · [Website](https://mailpulse.sadiqtbh.dev) · [Features](#features) · [Screenshots](#screenshots) · [Install](#install) · [Privacy](#privacy) · [Developer](#developer)

<img src="store-assets/screenshot-1-inbox.png" alt="MailPulse multi-account inbox" />

*MailPulse multi-account inbox inside Chrome.*

</div>

## Features

Everything below is in MailPulse 1.0.0 — free for everyone, with zero telemetry:

- **Multi-account auto-detection** — every Gmail account already signed into your Chrome profile, no OAuth setup or extra tabs
- **Unified or per-account inbox** — read and unread messages synced, with category tabs
- **Full HTML email reader** — complete formatted messages in a sandboxed view, with quick reply
- **One-click OTP extraction** — copy 2FA / verification codes in a single click
- **Drag-to-resize popup & Chrome Side Panel** — resize presets or drag (340–800px), or dock it beside your work
- **Notifications, sounds & voice alerts** — desktop alerts, optional sound, and optional voice reading sender + subject
- **Dark mode & local settings** — per-account preferences, polling interval, and appearance, stored locally
- **mailto: links & right-click menus** — open mail links and compose from anywhere in Chrome
- **Zero-telemetry local processing** — all parsing, notifications, and preferences run locally in Manifest V3

### 1. Multi-account auto-detection
Discovers the Gmail accounts already signed into your Chrome profile — no OAuth setup or extra tabs. Unified or per-account view, syncing both read and unread messages with category tabs.

<img src="store-assets/screenshot-1-inbox.png" alt="Multi-account inbox" />

### 2. Full HTML email reader
Open complete formatted messages inside the popup — full sandboxed HTML rendering with quick reply, no need to open a Gmail tab.

<img src="store-assets/screenshot-2-reader.png" alt="Full HTML email reader" />

### 3. One-click OTP extraction
Detects 2FA and verification codes in incoming messages so you can copy them in a single click.

### 4. Drag-to-resize popup & Chrome Side Panel
Pick a size preset or drag the bottom-right corner to resize the popup in real time (340–800px), or dock MailPulse permanently in Chrome's Side Panel alongside your work.

<img src="store-assets/screenshot-4-resize.png" alt="Drag-to-resize popup" />

<img src="store-assets/screenshot-5-sidepanel.png" alt="Chrome Side Panel" />

### 5. Notifications, sounds, voice alerts & dark mode
Desktop alerts for new mail, optional sound alerts, optional voice alerts that read the sender and subject, and a clean dark mode.

<img src="store-assets/screenshot-7-alerts.png" alt="New mail alerts" />

<img src="store-assets/screenshot-6-darkmode.png" alt="Dark mode" />

### 6. Settings that stay local
Per-account preferences, polling interval, and appearance — all stored locally in your browser.

<img src="store-assets/screenshot-3-settings.png" alt="Settings" />

### 7. mailto: links & right-click menus
MailPulse can intercept `mailto:` links so they open in MailPulse compose (toggleable in settings), and adds right-click menu actions anywhere in Chrome: **Open MailPulse Side Panel** and **Compose with MailPulse**.

### 8. Zero-telemetry local processing
Zero telemetry, zero external servers. All parsing, notifications, and preferences run locally in Manifest V3, talking only to Google services (`mail.google.com`, `accounts.google.com`) using the Gmail sessions already signed into your Chrome profile. Nothing is sent to third-party servers.

## Screenshots

| Inbox | Reader | Side Panel |
|---|---|---|
| <img src="store-assets/screenshot-1-inbox.png" alt="Inbox" /> | <img src="store-assets/screenshot-2-reader.png" alt="Reader" /> | <img src="store-assets/screenshot-5-sidepanel.png" alt="Side Panel" /> |

| Resize | Dark mode | Alerts |
|---|---|---|
| <img src="store-assets/screenshot-4-resize.png" alt="Resize" /> | <img src="store-assets/screenshot-6-darkmode.png" alt="Dark mode" /> | <img src="store-assets/screenshot-7-alerts.png" alt="Alerts" /> |

## Install

| Method | Link |
|---|---|
| Chrome Web Store | <a href="https://chromewebstore.google.com/detail/ajpmknjlohngmhfioacefcepneocbahp"><img src="https://developer.chrome.com/static/docs/webstore/branding/image/iNEddTyWiMfLSwFD6qGq.png" alt="Available in the Chrome Web Store" width="206" height="58"></a> [Add MailPulse to Chrome](https://chromewebstore.google.com/detail/ajpmknjlohngmhfioacefcepneocbahp) |
| Website | [mailpulse.sadiqtbh.dev](https://mailpulse.sadiqtbh.dev) |
| From source | Clone this repo → `chrome://extensions` → Developer mode → **Load unpacked** → select the repo folder |

## Privacy

Zero telemetry, zero external servers. MailPulse talks only to Google services
(`mail.google.com`, `accounts.google.com`) using the Gmail sessions already signed
into your Chrome profile. All parsing, notifications, and preferences run locally
in Manifest V3. Nothing is sent to third-party servers.

Full policy: [mailpulse.sadiqtbh.dev/privacy.html](https://mailpulse.sadiqtbh.dev/privacy.html)

## License

[MIT](LICENSE) © Yeasin Arafat Sadiq

---
## 👨‍💻 Developer & Attribution

Developed by **Yeasin Arafat Sadiq**  
🌐 **Official Website**: [https://mailpulse.sadiqtbh.dev](https://mailpulse.sadiqtbh.dev)  
👨‍💻 **Developer Portfolio**: [https://www.sadiqtbh.dev](https://www.sadiqtbh.dev)  
🐙 **GitHub Profile**: [@sadiqtbh](https://github.com/sadiqtbh)  
✉️ **Support**: [mailpulse@sadiqtbh.dev](mailto:mailpulse@sadiqtbh.dev)
