<div align="center">

<img src="assets/icons/icon128.png" width="112" alt="MailPulse icon" />

# MailPulse — Smart Gmail Notifier

**Gmail, without the tab clutter.**

Check multiple signed-in Gmail accounts, read full formatted emails, copy 2FA codes,
and resize your inbox — directly inside Chrome. Free for everyone, zero telemetry.

[![Version](https://img.shields.io/badge/version-1.0.0-blue)](https://github.com/sadiqtbh/MailPulse/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Chrome Extension](https://img.shields.io/badge/Chrome-Manifest%20V3-orange)](https://mailpulse.sadiqtbh.dev)
[![Free](https://img.shields.io/badge/price-free-brightgreen)](https://mailpulse.sadiqtbh.dev)

[Website](https://mailpulse.sadiqtbh.dev) · [Features](#features) · [Screenshots](#screenshots) · [Install](#install) · [Privacy](#privacy) · [Developer](#developer)

<img src="store-assets/screenshot-1-inbox.png" alt="MailPulse multi-account inbox" />

*MailPulse multi-account inbox inside Chrome.*

</div>

## Features

### 1. Multi-account auto-detection
Discovers the Gmail accounts already signed into your Chrome profile — no OAuth setup or extra tabs. Unified or per-account view with category tabs.

<img src="store-assets/screenshot-1-inbox.png" alt="Multi-account inbox" />

### 2. Full HTML email reader
Open complete formatted messages inside the popup, with quick reply — no need to open a Gmail tab.

<img src="store-assets/screenshot-2-reader.png" alt="Full HTML email reader" />

### 3. One-click OTP extraction
Detects 2FA and verification codes in incoming messages so you can copy them in a single click.

### 4. Drag-to-resize popup & Chrome Side Panel
Resize the popup in real time (340–800px) or dock MailPulse permanently in Chrome's Side Panel alongside your work.

<img src="store-assets/screenshot-5-sidepanel.png" alt="Chrome Side Panel" />

### 5. Notifications, sounds & dark mode
Desktop alerts for new mail, optional sound/voice alerts, and a clean dark mode.

<img src="store-assets/screenshot-6-darkmode.png" alt="Dark mode" />

### 6. Settings that stay local
Per-account preferences, polling, and appearance — all stored locally in your browser.

<img src="store-assets/screenshot-3-settings.png" alt="Settings" />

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
| Chrome Web Store | [Get MailPulse](https://mailpulse.sadiqtbh.dev) |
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
