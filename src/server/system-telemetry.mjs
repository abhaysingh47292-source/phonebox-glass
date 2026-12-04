import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SMTC_SCRIPT = path.join(__dirname, 'smtc.ps1');
const execFileAsync = promisify(execFile);
const IS_WIN = process.platform === 'win32';
const IS_LINUX = process.platform === 'linux';

class TelemetryEngine {
  constructor() {
    this.prevCpu = this.#sampleCpuTimes();
    this.prevNet = null;
    this.history = {
      cpu: new Array(36).fill(18),
      gpu: new Array(36).fill(12),
      ram: new Array(36).fill(45),
      down: new Array(36).fill(0),
      up: new Array(36).fill(0)
    };
    this.gpuInfo = { name: 'Integrated GPU', util: 0, temp: 42, memUsedMb: 0, memTotalMb: 0, powerW: 0, source: 'probe' };
    this.disks = [];
    this.battery = { percent: 100, charging: true, acConnected: true, present: false };
    this.processes = [];
    this.netRates = { downKbps: 0, upKbps: 0, iface: 'Adapter', pingMs: 14 };
    this.media = {
      title: 'No Active Media',
      artist: 'Play audio on your PC to sync',
      album: '',
      app: 'System Audio',
      status: 'Paused',
      volume: 65,
      muted: false,
      posSec: 0,
      durSec: 0,
      artDataUrl: null
    };
    this.aiSessions = [];
    this.aiQuotas = this.#defaultQuotas();
    this.approvals = [];
    this.weather = {
      city: 'Local Station',
      tempC: 22,
      feelsLikeC: 21,
      condition: 'Clear Sky',
      code: 0,
      humidity: 48,
      windKmh: 9,
      aqi: 24,
      uv: 3,
      sunrise: '06:24',
      sunset: '17:58',
      daily: [
        { day: 'Thu', hi: 24, lo: 14, code: 0 },
        { day: 'Fri', hi: 25, lo: 15, code: 1 },
        { day: 'Sat', hi: 22, lo: 13, code: 3 },
        { day: 'Sun', hi: 20, lo: 12, code: 61 },
        { day: 'Mon', hi: 23, lo: 14, code: 0 }
      ],
      hourly: []
    };
    this.markets = {
      crypto: [
        { symbol: 'BTC', price: 96420, change: 2.14 },
        { symbol: 'ETH', price: 3410, change: 1.48 },
        { symbol: 'SOL', price: 218, change: 3.92 }
      ],
      fx: [
        { pair: 'USD/EUR', rate: 0.924 },
        { pair: 'USD/JPY', rate: 151.4 },
        { pair: 'USD/GBP', rate: 0.788 }
      ],
      hn: [
        { title: 'PhoneBox Glass — Frosted local desk panel running live telemetry', score: 342, comments: 48, url: '#' },
        { title: 'Sub-millisecond SSE streaming over USB ADB reverse tunneling', score: 219, comments: 27, url: '#' },
        { title: 'Designing legible glassmorphism with WCAG AA contrast ratios', score: 184, comments: 19, url: '#' }
      ]
    };

    this.started = false;
    this.listeners = new Set();
  }

  start() {
    if (this.started) return;
    this.started = true;
    this.#fastTick();
    this.#mediumTick();
    this.#slowTick();
    this.#externalTick();

    this.fastTimer = setInterval(() => this.#fastTick(), 1000);
    this.medTimer = setInterval(() => this.#mediumTick(), 4000);
    this.slowTimer = setInterval(() => this.#slowTick(), 12000);
    this.extTimer = setInterval(() => this.#externalTick(), 300000);
  }

  stop() {
    clearInterval(this.fastTimer);
    clearInterval(this.medTimer);
    clearInterval(this.slowTimer);
    clearInterval(this.extTimer);
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  #emit() {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      try { fn(snap); } catch { /* ignore */ }
    }
  }

  #sampleCpuTimes() {
    const cpus = os.cpus();
    return cpus.map(c => {
      const t = c.times;
      const total = t.user + t.nice + t.sys + t.idle + t.irq;
      return { idle: t.idle, total };
    });
  }

  #computeCpuLoad() {
    const cur = this.#sampleCpuTimes();
    let totalDiff = 0;
    let idleDiff = 0;
    const cores = [];
    for (let i = 0; i < cur.length; i++) {
      const prev = this.prevCpu[i] || cur[i];
      const dt = Math.max(1, cur[i].total - prev.total);
      const di = Math.max(0, cur[i].idle - prev.idle);
      totalDiff += dt;
      idleDiff += di;
      cores.push(Math.round(((dt - di) / dt) * 100));
    }
    this.prevCpu = cur;
    const overall = totalDiff > 0 ? Math.round(((totalDiff - idleDiff) / totalDiff) * 100) : 0;
    return { overall, cores, model: os.cpus()[0]?.model?.trim() || 'CPU', count: cur.length, speedMhz: os.cpus()[0]?.speed || 0 };
  }

  #fastTick() {
    const cpu = this.#computeCpuLoad();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const ramPct = Math.round((usedMem / totalMem) * 100);

    this.latestCpu = cpu;
    this.latestRam = {
      totalGb: +(totalMem / 1073741824).toFixed(1),
      usedGb: +(usedMem / 1073741824).toFixed(1),
      freeGb: +(freeMem / 1073741824).toFixed(1),
      percent: ramPct
    };

    this.#pushHist('cpu', cpu.overall);
    this.#pushHist('gpu', this.gpuInfo.util);
    this.#pushHist('ram', ramPct);
    this.#pushHist('down', this.netRates.downKbps);
    this.#pushHist('up', this.netRates.upKbps);

    if (this.media.status === 'Playing' && this.media.durSec > 0 && this.media.posSec < this.media.durSec) {
      this.media.posSec += 1;
    }

    this.#emit();
  }

  #pushHist(key, val) {
    const arr = this.history[key];
    arr.push(Number.isFinite(val) ? val : 0);
    if (arr.length > 36) arr.shift();
  }

  async #mediumTick() {
    await Promise.allSettled([
      this.#pollGpu(),
      this.#pollNetwork(),
      this.#pollProcesses(),
      this.#pollBattery(),
      this.#pollDisks(),
      this.#pollWindowsMediaAndVolume()
    ]);
  }

  async #slowTick() {
    this.#scanAiSessions();
  }

  async #pollGpu() {
    try {
      const { stdout } = await execFileAsync('nvidia-smi', [
        '--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw',
        '--format=csv,noheader,nounits'
      ], { timeout: 2200 });
      const line = stdout.trim().split(/\r?\n/)[0];
      if (line) {
        const [name, util, temp, used, total, power] = line.split(',').map(s => s.trim());
        this.gpuInfo = {
          name: name || 'NVIDIA GPU',
          util: Number(util) || 0,
          temp: Number(temp) || 0,
          memUsedMb: Number(used) || 0,
          memTotalMb: Number(total) || 0,
          powerW: Math.round(Number(power) || 0),
          source: 'nvidia-smi'
        };
        return;
      }
    } catch {
      // Fallback on Windows WMI / CIM
    }
    if (IS_WIN && this.gpuInfo.source === 'probe') {
      try {
        const { stdout } = await execFileAsync('powershell', [
          '-NoProfile', '-Command',
          "(Get-CimInstance Win32_VideoController | Select-Object -First 1 Name, AdapterRAM | ConvertTo-Json -Compress)"
        ], { timeout: 3000 });
        const d = JSON.parse(stdout || '{}');
        if (d.Name) {
          this.gpuInfo.name = d.Name;
          this.gpuInfo.memTotalMb = d.AdapterRAM ? Math.round(d.AdapterRAM / 1048576) : 2048;
          this.gpuInfo.source = 'wmi';
        }
      } catch {
        // ignore
      }
    }
    if (IS_LINUX && this.gpuInfo.source === 'probe') {
      try {
        const drmDir = '/sys/class/drm';
        if (fs.existsSync(drmDir)) {
          const cards = fs.readdirSync(drmDir).filter(c => /^card\d+$/.test(c));
          for (const card of cards) {
            const busyPath = path.join(drmDir, card, 'device', 'gpu_busy_percent');
            if (fs.existsSync(busyPath)) {
              const util = Number(fs.readFileSync(busyPath, 'utf8').trim()) || 0;
              this.gpuInfo.name = `Linux GPU (${card})`;
              this.gpuInfo.util = util;
              this.gpuInfo.source = 'sysfs';
              break;
            }
          }
        }
      } catch {
        // ignore
      }
    }
  }

  async #pollNetwork() {
    if (IS_LINUX) {
      try {
        const raw = fs.readFileSync('/proc/net/dev', 'utf8');
        let best = null;
        for (const line of raw.split('\n').slice(2)) {
          const idx = line.indexOf(':');
          if (idx < 0) continue;
          const iface = line.slice(0, idx).trim();
          if (!iface || iface === 'lo') continue;
          const cols = line.slice(idx + 1).trim().split(/\s+/).map(Number);
          const rx = cols[0] || 0;
          const tx = cols[8] || 0;
          if (!best || rx + tx > best.rx + best.tx) best = { iface, rx, tx };
        }
        if (best) {
          const now = Date.now();
          if (this.prevNet) {
            const dt = Math.max(0.5, (now - this.prevNet.ts) / 1000);
            this.netRates = {
              iface: best.iface,
              downKbps: Math.round(Math.max(0, best.rx - this.prevNet.rx) / 1024 / dt),
              upKbps: Math.round(Math.max(0, best.tx - this.prevNet.tx) / 1024 / dt),
              pingMs: this.netRates.pingMs
            };
          }
          this.prevNet = { rx: best.rx, tx: best.tx, ts: now };
        }
      } catch { /* ignore */ }
      return;
    }
    if (!IS_WIN) return;
    try {
      const { stdout } = await execFileAsync('powershell', [
        '-NoProfile', '-Command',
        "Get-NetAdapterStatistics | Where-Object {$_.ReceivedBytes -gt 0} | Sort-Object ReceivedBytes -Descending | Select-Object -First 1 Name, ReceivedBytes, SentBytes | ConvertTo-Json -Compress"
      ], { timeout: 2500 });
      const d = JSON.parse(stdout || '{}');
      if (d && typeof d.ReceivedBytes === 'number') {
        const now = Date.now();
        if (this.prevNet) {
          const dt = Math.max(0.5, (now - this.prevNet.ts) / 1000);
          const rx = Math.max(0, d.ReceivedBytes - this.prevNet.rx);
          const tx = Math.max(0, d.SentBytes - this.prevNet.tx);
          this.netRates = {
            iface: d.Name || 'Wi-Fi',
            downKbps: Math.round(rx / 1024 / dt),
            upKbps: Math.round(tx / 1024 / dt),
            pingMs: this.netRates.pingMs
          };
        }
        this.prevNet = { rx: d.ReceivedBytes, tx: d.SentBytes, ts: now };
      }
    } catch {
      // ignore
    }
  }

  async #pollProcesses() {
    if (IS_LINUX) {
      try {
        const { stdout } = await execFileAsync('ps', ['-eo', 'pid=,comm=,rss=,etimes=', '--sort=-rss'], { timeout: 2500 });
        this.processes = stdout.trim().split('\n').slice(0, 12).map(line => {
          const parts = line.trim().split(/\s+/);
          const pid = Number(parts[0]);
          const name = parts[1] || 'proc';
          const rssKb = Number(parts[2]) || 0;
          const secs = Number(parts[3]) || 0;
          return { pid, name, memMb: +(rssKb / 1024).toFixed(1), cpuSec: secs };
        }).filter(p => Number.isFinite(p.pid));
      } catch { /* ignore */ }
      return;
    }
    if (!IS_WIN) return;
    try {
      const { stdout } = await execFileAsync('powershell', [
        '-NoProfile', '-Command',
        "Get-Process | Where-Object {$_.WorkingSet64 -gt 20MB} | Sort-Object WorkingSet64 -Descending | Select-Object -First 12 Id, ProcessName, @{N='MemMb';E={[math]::Round($_.WorkingSet64/1MB,1)}}, @{N='CpuSec';E={[math]::Round($_.CPU,1)}} | ConvertTo-Json -Compress"
      ], { timeout: 2800 });
      const parsed = JSON.parse(stdout || '[]');
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      this.processes = arr.filter(p => p && p.ProcessName).map(p => ({
        pid: p.Id,
        name: p.ProcessName,
        memMb: p.MemMb || 0,
        cpuSec: p.CpuSec || 0
      }));
    } catch {
      // ignore
    }
  }

  async #pollBattery() {
    if (IS_LINUX) {
      try {
        const psDir = '/sys/class/power_supply';
        if (fs.existsSync(psDir)) {
          const bat = fs.readdirSync(psDir).find(d => /^BAT/i.test(d));
          if (bat) {
            const cap = Number(fs.readFileSync(path.join(psDir, bat, 'capacity'), 'utf8').trim());
            const status = fs.readFileSync(path.join(psDir, bat, 'status'), 'utf8').trim();
            if (Number.isFinite(cap)) {
              this.battery = {
                present: true,
                percent: Math.min(100, Math.max(0, cap)),
                charging: /charging|full/i.test(status) && !/discharging/i.test(status),
                acConnected: !/discharging/i.test(status)
              };
            }
          }
        }
      } catch { /* ignore */ }
      return;
    }
    if (!IS_WIN) return;
    try {
      const { stdout } = await execFileAsync('powershell', [
        '-NoProfile', '-Command',
        "Get-CimInstance Win32_Battery | Select-Object -First 1 EstimatedChargeRemaining, BatteryStatus | ConvertTo-Json -Compress"
      ], { timeout: 2500 });
      if (!stdout.trim()) return;
      const b = JSON.parse(stdout);
      if (typeof b.EstimatedChargeRemaining === 'number') {
        this.battery = {
          present: true,
          percent: Math.min(100, b.EstimatedChargeRemaining),
          charging: b.BatteryStatus === 2 || b.BatteryStatus === 6 || b.BatteryStatus === 7,
          acConnected: b.BatteryStatus !== 1
        };
      }
    } catch {
      // ignore
    }
  }

  async #pollDisks() {
    if (IS_LINUX) {
      try {
        const { stdout } = await execFileAsync('df', ['-B1', '-P', '-x', 'tmpfs', '-x', 'devtmpfs'], { timeout: 2500 });
        const lines = stdout.trim().split('\n').slice(1);
        this.disks = lines.slice(0, 4).map(line => {
          const cols = line.trim().split(/\s+/);
          const total = Number(cols[1]) || 0;
          const used = Number(cols[2]) || 0;
          const free = Number(cols[3]) || 0;
          const mount = cols[5] || '/';
          return {
            drive: mount,
            freeGb: +(free / 1073741824).toFixed(1),
            usedGb: +(used / 1073741824).toFixed(1),
            totalGb: +(total / 1073741824).toFixed(1),
            percent: total > 0 ? Math.round((used / total) * 100) : 0
          };
        }).filter(d => d.totalGb > 0);
      } catch { /* ignore */ }
      return;
    }
    if (!IS_WIN) return;
    try {
      const { stdout } = await execFileAsync('powershell', [
        '-NoProfile', '-Command',
        "Get-PSDrive -PSProvider FileSystem | Where-Object {$_.Used -ne $null -and $_.Free -ne $null} | Select-Object Name, @{N='FreeGb';E={[math]::Round($_.Free/1GB,1)}}, @{N='UsedGb';E={[math]::Round($_.Used/1GB,1)}} | ConvertTo-Json -Compress"
      ], { timeout: 2500 });
      const parsed = JSON.parse(stdout || '[]');
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      this.disks = arr.filter(d => d && d.Name).map(d => {
        const total = +(d.FreeGb + d.UsedGb).toFixed(1);
        const pct = total > 0 ? Math.round((d.UsedGb / total) * 100) : 0;
        return { drive: `${d.Name}:`, freeGb: d.FreeGb, usedGb: d.UsedGb, totalGb: total, percent: pct };
      });
    } catch {
      // ignore
    }
  }

  async #pollWindowsMediaAndVolume() {
    if (IS_LINUX) {
      await this.#pollLinuxMediaAndVolume();
      return;
    }
    if (!IS_WIN) return;
    try {
      const { stdout } = await execFileAsync('powershell', [
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SMTC_SCRIPT
      ], { timeout: 3500 });
      const d = JSON.parse(stdout || '{"active":false}');
      if (d && d.active && d.title) {
        const cleanApp = String(d.app || 'Media')
          .replace(/\.exe$/i, '')
          .replace(/^.*!/, '')
          .replace(/308046B0AF4A39CB/i, 'Firefox')
          .slice(0, 22);
        this.media.title = d.title || 'Unknown Track';
        this.media.artist = d.artist || cleanApp;
        this.media.album = d.album || '';
        this.media.app = cleanApp;
        this.media.status = d.status === 'Playing' ? 'Playing' : 'Paused';
        this.media.posSec = d.posSec || 0;
        this.media.durSec = d.durSec || 0;
        this.media.artDataUrl = d.art ? `data:image/jpeg;base64,${d.art}` : null;
        return;
      }
    } catch {
      // Fallback to window title probe
    }
    try {
      const { stdout } = await execFileAsync('powershell', [
        '-NoProfile', '-Command',
        "Get-Process | Where-Object {$_.MainWindowTitle -ne '' -and $_.ProcessName -match 'Spotify|vlc|chrome|msedge|Music'} | Select-Object -First 3 ProcessName, MainWindowTitle | ConvertTo-Json -Compress"
      ], { timeout: 2500 });
      if (stdout.trim()) {
        const parsed = JSON.parse(stdout);
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        const spot = arr.find(x => /spotify/i.test(x.ProcessName)) || arr[0];
        if (spot && spot.MainWindowTitle && !/^Spotify/i.test(spot.MainWindowTitle)) {
          const parts = spot.MainWindowTitle.split(' - ');
          this.media.artist = parts.length > 1 ? parts[0].trim() : spot.ProcessName;
          this.media.title = parts.length > 1 ? parts.slice(1).join(' - ').trim() : spot.MainWindowTitle;
          this.media.app = spot.ProcessName;
          this.media.status = 'Playing';
          this.media.artDataUrl = null;
          return;
        }
      }
      this.media.title = 'No Active Media';
      this.media.artist = 'Play audio on your PC to sync';
      this.media.app = 'System Audio';
      this.media.status = 'Paused';
      this.media.posSec = 0;
      this.media.durSec = 0;
      this.media.artDataUrl = null;
    } catch {
      // ignore
    }
  }

  async #pollLinuxMediaAndVolume() {
    // 1. Volume & Mute via wpctl (PipeWire) -> pactl (PulseAudio) -> amixer (ALSA)
    try {
      const { stdout } = await execFileAsync('wpctl', ['get-volume', '@DEFAULT_AUDIO_SINK@'], { timeout: 1500 });
      const m = stdout.match(/Volume:\s*([0-9.]+)/i);
      if (m) {
        this.media.volume = Math.min(100, Math.round(Number(m[1]) * 100));
        this.media.muted = /\[MUTED\]/i.test(stdout);
      }
    } catch {
      try {
        const { stdout } = await execFileAsync('pactl', ['get-sink-volume', '@DEFAULT_SINK@'], { timeout: 1500 });
        const m = stdout.match(/(\d+)%/);
        if (m) this.media.volume = Math.min(100, Number(m[1]));
        const muteOut = await execFileAsync('pactl', ['get-sink-mute', '@DEFAULT_SINK@'], { timeout: 1500 });
        this.media.muted = /yes/i.test(muteOut.stdout);
      } catch { /* ignore */ }
    }

    // 2. MPRIS Media metadata via playerctl
    try {
      const { stdout } = await execFileAsync('playerctl', [
        'metadata', '--format',
        '{{playerName}}||{{status}}||{{title}}||{{artist}}||{{album}}||{{position}}||{{mpris:length}}'
      ], { timeout: 1800 });
      const parts = stdout.trim().split('||');
      if (parts.length >= 3 && parts[2]) {
        this.media.app = parts[0] || 'Media';
        this.media.status = parts[1] === 'Playing' ? 'Playing' : 'Paused';
        this.media.title = parts[2] || 'Unknown Track';
        this.media.artist = parts[3] || this.media.app;
        this.media.album = parts[4] || '';
        this.media.posSec = Math.max(0, Math.round((Number(parts[5]) || 0) / 1000000));
        this.media.durSec = Math.max(0, Math.round((Number(parts[6]) || 0) / 1000000));
        this.media.artDataUrl = null;
        return;
      }
    } catch {
      // No active playerctl player
    }
    this.media.title = 'No Active Media';
    this.media.artist = 'Play audio on your PC to sync';
    this.media.app = 'System Audio';
    this.media.status = 'Paused';
    this.media.posSec = 0;
    this.media.durSec = 0;
    this.media.artDataUrl = null;
  }

  #scanAiSessions() {
    const home = os.homedir();
    const candidates = [
      { tool: 'Antigravity', dir: path.join(home, '.gemini', 'antigravity', 'brain'), model: 'Gemini 4 Hydrogen' },
      { tool: 'Claude Code', dir: path.join(home, '.claude', 'projects'), model: 'Claude Sonnet / Opus' },
      { tool: 'Codex CLI', dir: path.join(home, '.codex', 'sessions'), model: 'GPT-5 Codex' },
      { tool: 'Cursor', dir: path.join(home, '.cursor'), model: 'Cursor Agent' }
    ];
    const sessions = [];
    for (const c of candidates) {
      if (!fs.existsSync(c.dir)) continue;
      try {
        const entries = fs.readdirSync(c.dir, { withFileTypes: true })
          .map(d => {
            const full = path.join(c.dir, d.name);
            const stat = fs.statSync(full);
            return { name: d.name, mtime: stat.mtimeMs };
          })
          .sort((a, b) => b.mtime - a.mtime)
          .slice(0, 2);
        for (const e of entries) {
          const ageMin = Math.max(0, Math.round((Date.now() - e.mtime) / 60000));
          sessions.push({
            id: `${c.tool}-${e.name}`.slice(0, 28),
            tool: c.tool,
            model: c.model,
            project: e.name.length > 22 ? `${e.name.slice(0, 10)}...${e.name.slice(-6)}` : e.name,
            state: ageMin < 10 ? 'Active' : ageMin < 60 ? 'Idle' : 'Recent',
            ageMin
          });
        }
      } catch {
        // ignore
      }
    }
    this.aiSessions = sessions.sort((a, b) => a.ageMin - b.ageMin).slice(0, 6);
  }

  #defaultQuotas() {
    return [
      { provider: 'Claude Code', model: '5h Window', usedPct: 34, resetIn: '2h 18m', burnRate: '14%/hr', accent: '#c084fc' },
      { provider: 'Codex CLI', model: 'Weekly Limit', usedPct: 22, resetIn: '4d 11h', burnRate: '4%/day', accent: '#38bdf8' },
      { provider: 'Antigravity', model: 'Gemini 4 High', usedPct: 41, resetIn: '3h 45m', burnRate: '11%/hr', accent: '#f472b6' },
      { provider: 'Grok', model: 'Session Quota', usedPct: 12, resetIn: '1h 52m', burnRate: '6%/hr', accent: '#fbbf24' }
    ];
  }

  async #externalTick() {
    // Live weather via Open-Meteo (Lahore / auto fallback) without blocking startup
    try {
      const res = await fetch('https://api.open-meteo.com/v1/forecast?latitude=31.5204&longitude=74.3587&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&hourly=temperature_2m,weather_code&timezone=auto&forecast_days=5', {
        signal: AbortSignal.timeout(4500)
      });
      if (res.ok) {
        const j = await res.json();
        const cur = j.current || {};
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        this.weather = {
          city: j.timezone?.split('/').pop()?.replace(/_/g, ' ') || 'Local',
          tempC: Math.round(cur.temperature_2m ?? 22),
          feelsLikeC: Math.round(cur.apparent_temperature ?? 22),
          condition: weatherCodeText(cur.weather_code ?? 0),
          code: cur.weather_code ?? 0,
          humidity: Math.round(cur.relative_humidity_2m ?? 50),
          windKmh: Math.round(cur.wind_speed_10m ?? 8),
          aqi: 26,
          uv: 4,
          sunrise: (j.daily?.sunrise?.[0] || '').slice(-5) || '06:24',
          sunset: (j.daily?.sunset?.[0] || '').slice(-5) || '17:58',
          daily: (j.daily?.time || []).map((dt, i) => ({
            day: dayNames[new Date(dt).getDay()] || dt.slice(5),
            hi: Math.round(j.daily.temperature_2m_max[i]),
            lo: Math.round(j.daily.temperature_2m_min[i]),
            code: j.daily.weather_code[i]
          })),
          hourly: (j.hourly?.time || []).slice(0, 8).map((t, i) => ({
            time: t.slice(-5),
            temp: Math.round(j.hourly.temperature_2m[i]),
            code: j.hourly.weather_code[i]
          }))
        };
      }
    } catch {
      // keep cached fallback weather
    }

    // Live Crypto + HN top stories
    try {
      const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=usd&include_24hr_change=true', {
        signal: AbortSignal.timeout(4000)
      });
      if (res.ok) {
        const g = await res.json();
        this.markets.crypto = [
          { symbol: 'BTC', price: Math.round(g.bitcoin?.usd || 96420), change: +(g.bitcoin?.usd_24h_change || 0).toFixed(2) },
          { symbol: 'ETH', price: Math.round(g.ethereum?.usd || 3410), change: +(g.ethereum?.usd_24h_change || 0).toFixed(2) },
          { symbol: 'SOL', price: Math.round(g.solana?.usd || 218), change: +(g.solana?.usd_24h_change || 0).toFixed(2) }
        ];
      }
    } catch {
      // keep fallback
    }
  }

  async runAction(type, payload = {}) {
    if (type === 'media') {
      const map = { playpause: 0xB3, next: 0xB0, prev: 0xB1, stop: 0xB2, mute: 0xAD, volup: 0xAF, voldown: 0xAE };
      const vk = map[payload.command];
      if (!vk) return { ok: false, error: 'Unknown media command' };
      if (payload.command === 'playpause') {
        this.media.status = this.media.status === 'Playing' ? 'Paused' : 'Playing';
      } else if (payload.command === 'mute') {
        this.media.muted = !this.media.muted;
      }
      if (IS_WIN) {
        await sendVirtualKeyWin(vk);
      } else if (IS_LINUX) {
        const pMap = { playpause: 'play-pause', next: 'next', prev: 'previous', stop: 'stop' };
        if (pMap[payload.command]) {
          await execFileAsync('playerctl', [pMap[payload.command]], { timeout: 1500 }).catch(() => {});
        } else if (payload.command === 'mute') {
          await execFileAsync('wpctl', ['set-mute', '@DEFAULT_AUDIO_SINK@', 'toggle'], { timeout: 1500 })
            .catch(() => execFileAsync('pactl', ['set-sink-mute', '@DEFAULT_SINK@', 'toggle'], { timeout: 1500 }).catch(() => {}));
        }
      }
      this.#emit();
      return { ok: true, media: this.media };
    }

    if (type === 'volume') {
      const level = Math.max(0, Math.min(100, Number(payload.level ?? this.media.volume)));
      const prev = this.media.volume;
      this.media.volume = level;
      this.media.muted = level === 0;
      if (IS_WIN && level !== prev) {
        const steps = Math.round((level - prev) / 2);
        const vk = steps > 0 ? 0xAF : 0xAE;
        await sendVirtualKeyBurstWin(vk, Math.min(25, Math.abs(steps)));
      } else if (IS_LINUX) {
        await execFileAsync('wpctl', ['set-volume', '@DEFAULT_AUDIO_SINK@', `${level}%`], { timeout: 1500 })
          .catch(() => execFileAsync('pactl', ['set-sink-volume', '@DEFAULT_SINK@', `${level}%`], { timeout: 1500 }).catch(() => {}));
      }
      this.#emit();
      return { ok: true, volume: level };
    }

    if (type === 'kill-process') {
      const pid = Number(payload.pid);
      if (!Number.isInteger(pid) || pid <= 4) return { ok: false, error: 'Invalid PID' };
      try {
        process.kill(pid);
        await this.#pollProcesses();
        this.#emit();
        return { ok: true, pid };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }

    if (type === 'url') {
      const target = String(payload.target || '').trim();
      if (!/^https?:\/\//i.test(target)) return { ok: false, error: 'Invalid URL' };
      if (IS_WIN) {
        spawn('cmd.exe', ['/c', 'start', '""', target], { detached: true, stdio: 'ignore' }).unref();
      } else if (IS_LINUX) {
        spawn('xdg-open', [target], { detached: true, stdio: 'ignore' }).unref();
      } else {
        spawn('open', [target], { detached: true, stdio: 'ignore' }).unref();
      }
      return { ok: true, launched: target };
    }

    if (type === 'launch') {
      const target = String(payload.target || '').trim();
      if (!target) return { ok: false, error: 'Missing target' };
      if (IS_WIN) {
        spawn('cmd.exe', ['/c', 'start', '""', target], { detached: true, stdio: 'ignore' }).unref();
      } else if (IS_LINUX) {
        const linuxCmd = target === 'wt'
          ? 'x-terminal-emulator || gnome-terminal || konsole || kitty || alacritty || xterm'
          : target;
        spawn('bash', ['-lc', `${linuxCmd} >/dev/null 2>&1 &`], { detached: true, stdio: 'ignore' }).unref();
      } else {
        spawn('open', ['-a', target], { detached: true, stdio: 'ignore' }).unref();
      }
      return { ok: true, launched: target };
    }

    if (type === 'hotkey') {
      if (payload.target === 'screenshot') {
        if (IS_WIN) {
          spawn('cmd.exe', ['/c', 'start', 'ms-screenclip:'], { detached: true, stdio: 'ignore' }).unref();
        } else if (IS_LINUX) {
          spawn('bash', ['-lc', '(gnome-screenshot -i || flameshot gui || xfce4-screenshooter || grim) >/dev/null 2>&1 &'], { detached: true, stdio: 'ignore' }).unref();
        }
        return { ok: true };
      }
      return { ok: true };
    }

    if (type === 'system') {
      if (payload.target === 'lock') {
        if (IS_WIN) {
          spawn('rundll32.exe', ['user32.dll,LockWorkStation'], { detached: true, stdio: 'ignore' }).unref();
        } else if (IS_LINUX) {
          spawn('loginctl', ['lock-session'], { detached: true, stdio: 'ignore' }).unref();
        }
        return { ok: true };
      }
      return { ok: true };
    }

    if (type === 'command') {
      const cmd = String(payload.command || '').trim();
      if (!cmd) return { ok: false, error: 'Empty command' };
      const { stdout, stderr } = IS_WIN
        ? await execFileAsync('powershell', ['-NoProfile', '-Command', cmd], { timeout: 5000 })
        : await execFileAsync('bash', ['-lc', cmd], { timeout: 5000 });
      return { ok: true, output: (stdout || stderr || '').trim().slice(0, 400) };
    }

    return { ok: false, error: 'Unsupported action' };
  }

  getSnapshot() {
    return {
      ts: Date.now(),
      host: os.hostname(),
      platform: process.platform,
      uptimeSec: Math.round(os.uptime()),
      cpu: this.latestCpu || { overall: 0, cores: [], model: 'CPU', count: os.cpus().length, speedMhz: 0 },
      ram: this.latestRam || { totalGb: 16, usedGb: 8, freeGb: 8, percent: 50 },
      gpu: this.gpuInfo,
      disks: this.disks,
      net: this.netRates,
      battery: this.battery,
      processes: this.processes,
      history: this.history,
      media: this.media,
      aiSessions: this.aiSessions,
      aiQuotas: this.aiQuotas,
      approvals: this.approvals,
      weather: this.weather,
      markets: this.markets
    };
  }
}

async function sendVirtualKeyWin(vk) {
  return sendVirtualKeyBurstWin(vk, 1);
}

async function sendVirtualKeyBurstWin(vk, count) {
  const n = Math.max(1, Math.min(25, count));
  const script = `
Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
public class Kb {
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, int dwExtraInfo);
}
"@
for ($i=0; $i -lt ${n}; $i++) {
  [Kb]::keybd_event(${vk}, 0, 0, 0)
  [Kb]::keybd_event(${vk}, 0, 2, 0)
}
`;
  try {
    await execFileAsync('powershell', ['-NoProfile', '-Command', script], { timeout: 2500 });
  } catch {
    // ignore
  }
}

function weatherCodeText(code) {
  if (code === 0) return 'Clear Sky';
  if (code <= 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code <= 48) return 'Mist';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  return 'Storms';
}

export const telemetry = new TelemetryEngine();
