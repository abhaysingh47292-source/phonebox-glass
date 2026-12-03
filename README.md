# PhoneBox Glass

Turn an old Android phone into a frosted-glass desk panel and touch control deck for Windows, Linux, and macOS — powered by **Nevera** typography, true `backdrop-filter` glass & blur over your laptop wallpapers, real-time hardware telemetry, Windows SMTC media controls, USB ADB & Wi-Fi QR pairing, and an automated headless Chrome visual verification workflow.

## Highlights

- **True Frosted Glass & Blur Engine**: Multi-layered `backdrop-filter: blur(...) saturate(...)` with specular top rims, contrast-preserving scrims, and live sliders for glass blur, wallpaper blur, scrim dim, glass tint, corner radius, grid gap, and font scale.
- **6 Curated Glass Themes with Laptop Wallpapers**: Cosmic Violet, Kyoto Sunset, Eclipse Obsidian, Iridescent Prism, Cobalt Flow, and Arctic Frost Light — plus custom wallpaper upload.
- **Nevera Display Typography & Crisp SVG Icons**: Zero structural emojis; uniform-stroke SVG icon library across all widgets and controls.
- **148 Widgets, 30 Templates, 13 Languages**: System stats & sparklines, Windows SMTC Now Playing with album art & timeline, Touch Deck macros, AI coding session scanner + interactive Allow/Deny prompts, Process manager, Pomodoro, Desk Notes, Checklists, Weather, and Automation inbox/webhooks.
- **USB (ADB Reverse) & Wi-Fi QR Pairing**: One-click `adb reverse tcp:8765 tcp:8765` or scan the LAN pairing QR code and install as a full-screen Android PWA.
- **Automated Visual QA Workflow**: `npm run verify` runs headless Google Chrome across portrait, landscape, dark/light themes, and Desktop Studio to assert font loading, backdrop blur, zero horizontal overflow, zero console/HTTP errors, and zero emojis.

## Quick Start

```bash
npm install
npm run studio
```

- **Phone Panel**: `http://127.0.0.1:8765/`
- **Desktop Studio**: `http://127.0.0.1:8765/studio`
- **Automated Visual Verification**: `npm run verify`
