<p align="center">
  <img src="src/web/icons/app-icon.svg" width="76" alt="PhoneBox Glass icon">
</p>

<h1 align="center">PhoneBox Glass</h1>

<p align="center">
  <strong>Turn an old Android phone into a frosted-glass desk panel and touch control deck for Windows &amp; Linux.</strong><br>
  True <code>backdrop-filter</code> glass &amp; blur over curated wallpapers, <strong>Nevera</strong> display typography, live Windows &amp; Linux hardware telemetry, SMTC / MPRIS media controls, USB ADB &amp; Wi-Fi QR pairing, 1-click desktop shortcuts, and login auto-start services.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Widgets-148-c084fc?style=flat-square" alt="148 Widgets">
  <img src="https://img.shields.io/badge/Templates-30-818cf8?style=flat-square" alt="30 Templates">
  <img src="https://img.shields.io/badge/Languages-13-f472b6?style=flat-square" alt="13 Languages">
  <img src="https://img.shields.io/badge/Glass%20Themes-10-38bdf8?style=flat-square" alt="10 Glass Themes">
  <img src="https://img.shields.io/badge/Windows%20%7C%20Linux-Node%2020%2B-34d399?style=flat-square" alt="Windows and Linux">
</p>

<p align="center">
  <img src="docs/screenshots/home-cosmic.png" width="900" alt="PhoneBox Glass Home Panel in Cosmic Violet Glass">
</p>

---

## Showcase Gallery

### 10 Curated Frosted Glass Themes

| Cosmic Violet Glass | Kyoto Sunset Glass |
|---|---|
| ![Cosmic Violet Glass](docs/screenshots/home-cosmic.png) | ![Kyoto Sunset Glass](docs/screenshots/kyoto-sunset.png) |
| **Spider-Verse Crimson** | **Hollow Scarlet Glass** |
| ![Spider-Verse Crimson](docs/screenshots/spider-crimson.png) | ![Hollow Scarlet Glass](docs/screenshots/bleach-crimson.png) |
| **Kame Nimbus Glass** | **Vice Neon Dusk** |
| ![Kame Nimbus Glass](docs/screenshots/kame-island.png) | ![Vice Neon Dusk](docs/screenshots/vice-neon.png) |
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
- **10 Built-in Glass Themes + Custom Wallpapers**: Cosmic Violet, Kyoto Sunset, Eclipse Obsidian, Iridescent Prism, Cobalt Flow, Arctic Frost Light, **Spider-Verse Crimson**, **Hollow Scarlet**, **Kame Nimbus**, and **Vice Neon Dusk** — plus drag-and-drop wallpaper upload (`POST /api/wallpaper`).
- **Full Windows &amp; Linux Telemetry**:
  - **Windows**: CPU, RAM, NVIDIA/WMI GPU, Disks (`Get-PSDrive`), Network RX/TX, Battery, Top Processes + End Task, WinRT SMTC Now Playing + Artwork, Master Volume, app launch, lock, and screenshot.
  - **Linux**: CPU, RAM, NVIDIA (`nvidia-smi`) &amp; AMD/Intel DRM sysfs GPU, Disks (`df`), Network RX/TX (`/proc/net/dev`), Battery (`/sys/class/power_supply`), Top Processes (`ps`) + End Task, `playerctl` (MPRIS) Now Playing, `wpctl`/`pactl` Master Volume &amp; Mute, `xdg-open`, `loginctl lock-session`, and screenshot triggers.
- **148 Widgets, 30 Templates &amp; 13 Languages**: Includes AI Quotas &amp; Sessions (with interactive Allow / Deny / Always Allow prompts), Pomodoro, Desk Notes, Checklists, Weather &amp; Forecast, Hacker News, Crypto/FX, Webhook Push &amp; Notification Inbox, and RTL Arabic support.
- **USB ADB &amp; Wi-Fi QR Connection**: Auto-detects `adb` on Windows and Linux for one-click `adb reverse tcp:8765 tcp:8765` tunneling or generates a Wi-Fi pairing QR code + 6-digit PIN, installable as a full-screen Android PWA (`display: fullscreen`) with Screen Wake Lock and a 1-tap Fullscreen dock button.
- **Automated Visual QA Workflow**: `npm run verify` runs headless Google Chrome across portrait, landscape, all glass themes, and Desktop Studio to assert font loading, backdrop blur, zero horizontal overflow, zero console/HTTP errors, and zero emojis.

---

## Quick Start &amp; Auto-Start Installers

### Windows (1-Click Shortcut + Startup Service)

```powershell
git clone https://github.com/abhaysingh47292-source/phonebox-glass.git
cd phonebox-glass
npm install
powershell -ExecutionPolicy Bypass -File scripts/install-windows-autostart.ps1
```

- Creates a **Desktop app shortcut** (`PhoneBox Glass.lnk`) pointing to [`Start-PhoneBox.bat`](Start-PhoneBox.bat) — double-click anytime to launch the agent and open Studio.
- Registers a silent **Windows Startup** launcher (`PhoneBoxGlass.vbs` in your Startup folder) so the agent starts automatically on every login without a terminal window.

### Linux (Desktop App Shortcut + `systemd` User Auto-Start)

```bash
git clone https://github.com/abhaysingh47292-source/phonebox-glass.git
cd phonebox-glass
npm install
chmod +x start-phonebox.sh scripts/install-linux-autostart.sh
./scripts/install-linux-autostart.sh
```

- Installs an application launcher (`~/.local/share/applications/phonebox-glass.desktop` and `~/Desktop/PhoneBox-Glass.desktop`) pointing to [`start-phonebox.sh`](start-phonebox.sh).
- Enables and starts `phonebox-glass.service` via `systemctl --user` (or `~/.config/autostart/phonebox-glass.desktop` fallback on minimal window managers) so it runs automatically at login.
- Optional Linux packages for media/volume/USB: `playerctl`, `wireplumber` (`wpctl`) or `pulseaudio-utils` (`pactl`), and `adb`.

---

## URLs &amp; Commands

- **Phone Desk Panel:** `http://127.0.0.1:8765/`
- **Desktop Visual Studio:** `http://127.0.0.1:8765/studio`
- **Start Manually (Windows &amp; Linux):** `node src/server/index.mjs --open-studio`
- **Run Automated Visual Verification:** `npm run verify`
