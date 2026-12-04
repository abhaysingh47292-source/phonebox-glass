#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NODE_BIN="$(command -v node || true)"

if [ -z "$NODE_BIN" ]; then
  echo "Error: Node.js is not installed. Please install Node.js 20+ first." >&2
  exit 1
fi

chmod +x "$APP_DIR/start-phonebox.sh"

if [ ! -d "$APP_DIR/node_modules" ]; then
  echo "Installing dependencies..."
  (cd "$APP_DIR" && npm install --no-audit --no-fund)
fi

# 1. Desktop Application Entry (.desktop) for App Menu + Desktop Shortcut
APPS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
AUTOSTART_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/autostart"
mkdir -p "$APPS_DIR" "$AUTOSTART_DIR"

DESKTOP_FILE="$APPS_DIR/phonebox-glass.desktop"
cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Type=Application
Name=PhoneBox Glass
Comment=Turn on PhoneBox Glass desk panel and touch control studio
Exec=$APP_DIR/start-phonebox.sh
Icon=$APP_DIR/src/web/icons/app-icon.svg
Terminal=false
Categories=Utility;System;
EOF
chmod +x "$DESKTOP_FILE"

if [ -d "$HOME/Desktop" ]; then
  cp "$DESKTOP_FILE" "$HOME/Desktop/PhoneBox-Glass.desktop"
  chmod +x "$HOME/Desktop/PhoneBox-Glass.desktop"
fi

# 2. Systemd User Service (auto-start on login + auto-restart)
if command -v systemctl >/dev/null 2>&1 && systemctl --user show-environment >/dev/null 2>&1; then
  UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
  mkdir -p "$UNIT_DIR"
  cat > "$UNIT_DIR/phonebox-glass.service" <<EOF
[Unit]
Description=PhoneBox Glass Desk Panel Agent
After=network-online.target

[Service]
Type=simple
WorkingDirectory=$APP_DIR
ExecStart=$NODE_BIN $APP_DIR/src/server/index.mjs
Restart=on-failure
RestartSec=3

[Install]
WantedBy=default.target
EOF
  systemctl --user daemon-reload
  systemctl --user enable --now phonebox-glass.service
  echo "Enabled systemd user service: phonebox-glass.service"
else
  # Fallback XDG autostart entry for desktop environments without systemd --user
  cat > "$AUTOSTART_DIR/phonebox-glass.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=PhoneBox Glass Agent
Exec=$NODE_BIN $APP_DIR/src/server/index.mjs
Hidden=false
NoDisplay=true
X-GNOME-Autostart-enabled=true
EOF
  echo "Installed XDG autostart entry: $AUTOSTART_DIR/phonebox-glass.desktop"
fi

echo "Installed Linux app shortcut: $DESKTOP_FILE"
