import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { THEMES, DEFAULT_PAGES, DEFAULT_SHORTCUTS } from '../../data/catalog.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..', '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
export const WALLPAPERS_DIR = path.join(ROOT_DIR, 'assets', 'wallpapers');
export const CUSTOM_WALLPAPERS_DIR = path.join(DATA_DIR, 'wallpapers');

fs.mkdirSync(CUSTOM_WALLPAPERS_DIR, { recursive: true });

function defaultConfig() {
  const baseTheme = THEMES[0];
  return {
    version: 1,
    deviceName: process.env.COMPUTERNAME || process.env.HOSTNAME || 'Desktop Workstation',
    language: 'en',
    themeId: baseTheme.id,
    appearance: {
      wallpaper: baseTheme.wallpaper,
      glassBlur: baseTheme.glassBlur,
      wallpaperBlur: baseTheme.wallpaperBlur,
      wallpaperDim: baseTheme.wallpaperDim,
      glassOpacity: baseTheme.glassOpacity,
      radius: baseTheme.radius,
      gap: baseTheme.gap,
      padding: baseTheme.padding,
      fontScale: 100,
      font: 'Nevera'
    },
    pages: structuredClone(DEFAULT_PAGES),
    shortcuts: structuredClone(DEFAULT_SHORTCUTS),
    noteText: 'Today Focus:\n• Ship frosted glass desk panel with Nevera typography\n• Verify USB ADB reverse & Wi-Fi QR pairing\n• Review live automated Chrome screenshots',
    checklist: [
      { id: 'c1', text: 'Connect old Android phone via USB or Wi-Fi QR', done: false },
      { id: 'c2', text: 'Pick laptop wallpaper & tune glass blur', done: true },
      { id: 'c3', text: 'Configure Touch Deck macros & shortcuts', done: false },
      { id: 'c4', text: 'Test AI coding permission Allow / Deny prompt', done: false }
    ],
    pushValues: {
      temperature: { value: '23.4', unit: '°C', updatedAt: Date.now() },
      build: { value: 'Passing', unit: '', updatedAt: Date.now() },
      deploy: { value: 'Ready', unit: '', updatedAt: Date.now() },
      progress: { value: '84', unit: '%', updatedAt: Date.now() }
    },
    inbox: [
      { id: 'n1', source: 'PhoneBox', title: 'Glass Engine Ready', body: 'Laptop wallpapers & Nevera font loaded locally.', time: Date.now() - 120000, read: false },
      { id: 'n2', source: 'Automation', title: 'USB & Wi-Fi Ready', body: 'Scan QR in Studio or plug USB with ADB debugging.', time: Date.now() - 45000, read: false }
    ],
    rules: [
      { id: 'r1', name: 'High CPU > 85% -> System Page', trigger: 'cpu > 85', targetPage: 'page-system', enabled: true },
      { id: 'r2', name: 'AI Prompt Waiting -> AI & Work', trigger: 'approval.pending', targetPage: 'page-ai', enabled: true },
      { id: 'r3', name: 'Night Hours -> Dim Scrim +15%', trigger: 'time >= 22:00', targetPage: 'auto-dim', enabled: false }
    ],
    pairing: {
      token: crypto.randomBytes(12).toString('hex'),
      code: String(Math.floor(100000 + Math.random() * 900000)),
      devices: []
    },
    focusHistory: [
      { date: new Date().toISOString().slice(0, 10), minutes: 50, sessions: 2 }
    ]
  };
}

class ConfigStore {
  constructor() {
    this.config = this.#load();
  }

  #load() {
    try {
      if (fs.existsSync(CONFIG_PATH)) {
        const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
        const def = defaultConfig();
        return {
          ...def,
          ...raw,
          appearance: { ...def.appearance, ...(raw.appearance || {}) },
          pairing: { ...def.pairing, ...(raw.pairing || {}) }
        };
      }
    } catch (err) {
      console.warn('[store] failed loading config.json, using defaults:', err.message);
    }
    const fresh = defaultConfig();
    this.#save(fresh);
    return fresh;
  }

  #save(cfg) {
    const tmp = `${CONFIG_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), 'utf8');
    fs.renameSync(tmp, CONFIG_PATH);
  }

  get() {
    return this.config;
  }

  update(patch) {
    this.config = { ...this.config, ...patch };
    this.#save(this.config);
    return this.config;
  }

  updateAppearance(patch) {
    const a = { ...this.config.appearance, ...patch };
    a.glassBlur = clamp(Number(a.glassBlur ?? 22), 0, 40);
    a.wallpaperBlur = clamp(Number(a.wallpaperBlur ?? 3), 0, 28);
    a.wallpaperDim = clamp(Number(a.wallpaperDim ?? 0.36), 0, 0.88);
    a.glassOpacity = clamp(Number(a.glassOpacity ?? 0.34), 0.08, 0.85);
    a.radius = clamp(Number(a.radius ?? 20), 0, 32);
    a.gap = clamp(Number(a.gap ?? 10), 2, 24);
    a.padding = clamp(Number(a.padding ?? 14), 6, 28);
    a.fontScale = clamp(Number(a.fontScale ?? 100), 75, 150);
    this.config.appearance = a;
    this.#save(this.config);
    return this.config;
  }

  applyTheme(themeId) {
    const theme = THEMES.find(t => t.id === themeId);
    if (!theme) return null;
    this.config.themeId = theme.id;
    this.config.appearance = {
      ...this.config.appearance,
      wallpaper: theme.wallpaper,
      glassBlur: theme.glassBlur,
      wallpaperBlur: theme.wallpaperBlur,
      wallpaperDim: theme.wallpaperDim,
      glassOpacity: theme.glassOpacity,
      radius: theme.radius,
      gap: theme.gap,
      padding: theme.padding
    };
    this.#save(this.config);
    return this.config;
  }

  listWallpapers() {
    const builtin = fs.readdirSync(WALLPAPERS_DIR)
      .filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f))
      .map(f => ({
        id: f,
        name: f.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
        url: `/assets/wallpapers/${encodeURIComponent(f)}`,
        source: 'Laptop Copy'
      }));
    const custom = fs.readdirSync(CUSTOM_WALLPAPERS_DIR)
      .filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f))
      .map(f => ({
        id: `custom-${f}`,
        name: f.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' '),
        url: `/custom-wallpapers/${encodeURIComponent(f)}`,
        source: 'Uploaded'
      }));
    return [...builtin, ...custom];
  }
}

function clamp(n, min, max) {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
}

export const store = new ConfigStore();
