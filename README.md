<p align="center">
  <img src="src/web/icons/app-icon.svg" width="76" alt="PhoneBox Glass icon">
</p>

<h1 align="center">PhoneBox Glass</h1>

<p align="center">
  <strong>Turn an old Android phone into a frosted-glass desk panel and touch control deck for your PC.</strong><br>
  True <code>backdrop-filter</code> glass &amp; blur over your laptop wallpapers, <strong>Nevera</strong> display typography, live hardware telemetry, Windows SMTC media controls, USB ADB &amp; Wi-Fi QR pairing, and an automated Chrome visual QA workflow.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Widgets-148-c084fc?style=flat-square" alt="148 Widgets">
  <img src="https://img.shields.io/badge/Templates-30-818cf8?style=flat-square" alt="30 Templates">
  <img src="https://img.shields.io/badge/Languages-13-f472b6?style=flat-square" alt="13 Languages">
  <img src="https://img.shields.io/badge/Glass%20Themes-6-38bdf8?style=flat-square" alt="6 Glass Themes">
  <img src="https://img.shields.io/badge/Node.js-24%2B-34d399?style=flat-square" alt="Node.js 24+">
</p>

<p align="center">
  <img src="docs/screenshots/home-cosmic.png" width="900" alt="PhoneBox Glass Home Panel in Cosmic Violet Glass">
</p>

---

## Showcase Gallery

### Curated Frosted Glass Themes (Dark &amp; Daylight Modes)

| Cosmic Violet Glass | Kyoto Sunset Glass |
|---|---|
| ![Cosmic Violet Glass](docs/screenshots/home-cosmic.png) | ![Kyoto Sunset Glass](docs/screenshots/kyoto-sunset.png) |
| **Arctic Frost Light Glass** | **System Telemetry &amp; Live Charts** |
| ![Arctic Frost Light Glass](docs/screenshots/arctic-frost.png) | ![System Telemetry](docs/screenshots/system-telemetry.png) |

### Touch Control Deck, Portrait Reflow &amp; Desktop Visual Studio

| Touch Control Deck (12-Key Matrix) | Portrait Phone Reflow (`390×844`) |
|---|---|
| ![Touch Control Deck](docs/screenshots/touch-deck.png) | <img src="docs/screenshots/home-portrait.png" width="260" alt="Portrait Phone Reflow"> |

| Desktop Studio &amp; Live Phone Preview | Wi-Fi QR &amp; USB ADB Pairing |
|---|---|
| ![Desktop Studio](docs/screenshots/studio-desktop.png) | ![Connect QR and USB](docs/screenshots/connect-qr.png) |

---

## Key Features

- **True Frosted Glass &amp; Blur Engine**: Multi-layered `backdrop-filter: blur(...) saturate(...)` cards with specular top rims, contrast-preserving scrims, and live sliders for **Glass Blur**, **Wallpaper Blur**, **Scrim Dim**, **Glass Tint Opacity**, **Corner Radius**, **Grid Gap**, and **Font Scale**.
- **Laptop Wallpapers &amp; Nevera Typography**: Ships with 6 curated themes paired with local wallpapers (`astronaut-purple.jpg`, `japanese-sunset.jpg`, `obsidian-orb.jpg`, `prism-dark.jpg`, `cobalt-bloom.jpg`, `arctic-silk.jpg`), custom wallpaper upload (`POST /api/wallpaper`), **Nevera** display typography, and zero-emoji uniform-stroke SVG icons.
- **Real-Time Desktop Telemetry (SSE `/api/stream`)**: Live CPU load &amp; thread frequency, GPU utilization/thermals (`nvidia-smi` / WMI), RAM usage, Disk space, Network RX/TX throughput, Battery status, and Top Processes with one-tap **End Process**.
- **Windows SMTC Now Playing &amp; Volume Deck**: Pulls real track title, artist, album, source app, playback state, elapsed timeline, and album art via `GlobalSystemMediaTransportControlsSessionManager` (`src/server/smtc.ps1`), paired with Play/Pause/Prev/Next, Mute, and fine `-`/`+` volume controls.
- **148 Widgets, 30 Templates &amp; 13 Languages**: Includes AI Quotas &amp; Sessions (with interactive Allow / Deny / Always Allow prompts), Pomodoro, Desk Notes, Checklists, Weather &amp; Forecast, Hacker News, Crypto/FX, Webhook Push &amp; Notification Inbox, and RTL Arabic support.
- **USB ADB &amp; Wi-Fi QR Connection**: Auto-detects `adb.exe` for one-click `adb reverse tcp:8765 tcp:8765` tunneling or generates a Wi-Fi pairing QR code + 6-digit PIN, installable as a full-screen Android PWA (`display: fullscreen`) with Screen Wake Lock and a 1-tap Fullscreen dock button.
- **Automated Visual QA Workflow**: `npm run verify` launches the agent, checks all REST APIs, drives headless Google Chrome across portrait, landscape, dark/light themes, and Desktop Studio, and asserts font loading, backdrop blur, zero horizontal overflow, zero console/HTTP errors, and zero emojis.

---

## Quick Start

### 1. Run on Windows / Linux / macOS

```bash
git clone https://github.com/abhaysingh47292-source/phonebox-glass.git
cd phonebox-glass
npm install
npm run studio
```

Or on Windows PowerShell, run:

```powershell
.\Start-PhoneBox.ps1
```

- **Phone Desk Panel:** `http://127.0.0.1:8765/`
- **Desktop Visual Studio:** `http://127.0.0.1:8765/studio`
- **Automated Visual QA:** `npm run verify`

### 2. Connect Your Android Phone

- **Wi-Fi:** Open **Studio -> Connect**, scan the QR code on your phone (on the same Wi-Fi network), then use Chrome's **⋮ -> Add to Home screen -> Install** for permanent full-screen mode.
- **USB Cable:** Enable **Developer options -> USB debugging** on Android, plug in a USB data cable, and click **Tunnel USB &amp; Open Panel** in **Studio -> Connect**.

---

## Project Structure

```text
PhoneBox-Glass/
├── assets/
│   ├── fonts/               # Nevera-Regular.otf & Metropolis-Medium.otf
│   └── wallpapers/          # 6 curated laptop wallpapers
├── data/
│   └── catalog.mjs          # 6 glass themes, 13 languages, 30 templates, 148 widgets
├── docs/screenshots/        # Verified showcase screenshots
├── scripts/
│   └── verify-workflow.mjs  # Automated Chrome + API visual QA suite
├── src/
│   ├── server/              # Node.js HTTP/SSE server, SMTC, telemetry, ADB & QR pairing
│   └── web/                 # Phone panel (/), Desktop Studio (/studio), CSS glass tokens, SVG icons
├── Start-PhoneBox.ps1
└── package.json
```
