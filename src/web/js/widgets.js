import { iconSvg } from './icons.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtBytesRate(kbps) {
  if (!kbps || kbps < 1) return '0 KB/s';
  if (kbps >= 1024) return `${(kbps / 1024).toFixed(1)} MB/s`;
  return `${Math.round(kbps)} KB/s`;
}

function sparkSvg(values, color = 'var(--accent)') {
  const arr = (values && values.length ? values : [10, 14, 12, 18, 16]).slice(-32);
  const max = Math.max(100, ...arr);
  const w = 240;
  const h = 68;
  const pts = arr.map((v, i) => {
    const x = (i / Math.max(1, arr.length - 1)) * w;
    const y = h - Math.max(4, Math.min(h - 4, (v / max) * (h - 8) + 4));
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const area = `0,${h} ${pts.join(' ')} ${w},${h}`;
  const gid = `g_${Math.random().toString(36).slice(2, 8)}`;
  return `
    <svg class="spark-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="${color}" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <polygon points="${area}" fill="url(#${gid})"/>
      <polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
}

function gaugeSvg(pct, color = 'var(--accent)') {
  const clamped = Math.max(0, Math.min(100, Math.round(pct || 0)));
  const r = 34;
  const c = 2 * Math.PI * r;
  const off = c * (1 - clamped / 100);
  return `
    <div class="gauge-wrap">
      <svg class="gauge-svg" viewBox="0 0 84 84" aria-hidden="true">
        <circle class="gauge-bg" cx="42" cy="42" r="${r}"/>
        <circle class="gauge-val" cx="42" cy="42" r="${r}" style="stroke:${color};stroke-dasharray:${c.toFixed(1)};stroke-dashoffset:${off.toFixed(1)}"/>
      </svg>
      <div class="gauge-center">${clamped}%</div>
    </div>
  `;
}

function getMetric(tel, metric) {
  if (!tel) return { label: metric.toUpperCase(), value: '--', sub: '', pct: 0, series: [] };
  switch (metric) {
    case 'cpu':
      return {
        label: 'CPU',
        value: `${tel.cpu?.overall ?? 0}%`,
        sub: `${tel.cpu?.count ?? 0} Threads · ${tel.cpu?.speedMhz || 0} MHz`,
        pct: tel.cpu?.overall ?? 0,
        series: tel.history?.cpu || [],
        color: 'var(--accent)'
      };
    case 'gpu':
      return {
        label: 'GPU',
        value: `${tel.gpu?.util ?? 0}%`,
        sub: `${tel.gpu?.name || 'GPU'} · ${tel.gpu?.temp ?? 42}°C`,
        pct: tel.gpu?.util ?? 0,
        series: tel.history?.gpu || [],
        color: 'var(--accent-2)'
      };
    case 'gputemp':
      return {
        label: 'GPU Temp',
        value: `${tel.gpu?.temp ?? 42}°C`,
        sub: tel.gpu?.name || 'Thermal',
        pct: Math.min(100, tel.gpu?.temp ?? 42),
        series: tel.history?.gpu || [],
        color: 'var(--warn)'
      };
    case 'ram':
      return {
        label: 'Memory',
        value: `${tel.ram?.percent ?? 0}%`,
        sub: `${tel.ram?.usedGb ?? 0} / ${tel.ram?.totalGb ?? 16} GB`,
        pct: tel.ram?.percent ?? 0,
        series: tel.history?.ram || [],
        color: '#38bdf8'
      };
    case 'disk': {
      const d = tel.disks?.[0] || { drive: 'C:', usedGb: 120, totalGb: 512, percent: 24 };
      return {
        label: `Disk ${d.drive}`,
        value: `${d.percent}%`,
        sub: `${d.freeGb ?? (d.totalGb - d.usedGb)} GB free of ${d.totalGb} GB`,
        pct: d.percent,
        series: [],
        color: '#34d399'
      };
    }
    case 'net':
    case 'down':
      return {
        label: 'Network',
        value: fmtBytesRate(tel.net?.downKbps ?? 0),
        sub: `Up ${fmtBytesRate(tel.net?.upKbps ?? 0)} · ${tel.net?.iface || 'LAN'}`,
        pct: Math.min(100, Math.round(((tel.net?.downKbps || 0) / 10240) * 100)),
        series: tel.history?.down || [],
        color: '#34d399'
      };
    default:
      return { label: metric.toUpperCase(), value: 'OK', sub: 'Live', pct: 64, series: [], color: 'var(--accent)' };
  }
}

export function renderWidget(widget, ctx) {
  const { telemetry: tel, config, t, localState, actions } = ctx;
  const type = widget.type;
  const opts = widget.options || {};

  // ── Clock ──
  if (type === 'clock') {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    const dateStr = now.toLocaleDateString(config.language || 'en', { weekday: 'long', month: 'short', day: 'numeric' });
    const wx = tel?.weather;
    return `
      <div class="w-head">
        <span class="w-title">${iconSvg('clock')} <span>${esc(tel?.host || 'Workstation')}</span></span>
        ${opts.status !== false ? `<span class="w-badge">${esc(t.connected || 'PC Live')}</span>` : ''}
      </div>
      <div class="w-body">
        <div>
          <div class="clock-time tabular" data-live-clock>${hh}:${mm}<span class="clock-sec">${ss}</span></div>
          <div class="clock-date" data-live-date>${esc(dateStr)}</div>
        </div>
        ${opts.weather !== false && wx ? `
          <div class="clock-meta">
            <span class="chip">${iconSvg('cloud-sun')} ${wx.tempC}°C · ${esc(wx.condition)}</span>
            <span class="chip">${iconSvg('wind')} ${wx.windKmh} km/h</span>
            ${tel?.battery?.present ? `<span class="chip">${iconSvg('battery')} ${tel.battery.percent}%</span>` : ''}
          </div>
        ` : ''}
      </div>
    `;
  }

  // ── Analog Clock ──
  if (type === 'analog') {
    const now = new Date();
    const sDeg = now.getSeconds() * 6;
    const mDeg = now.getMinutes() * 6 + now.getSeconds() * 0.1;
    const hDeg = ((now.getHours() % 12) * 30) + now.getMinutes() * 0.5;
    return `
      <div class="w-head"><span class="w-title">${iconSvg('clock')} Analog</span></div>
      <div class="w-body" style="align-items:center;justify-content:center;">
        <svg viewBox="0 0 120 120" style="width:min(140px,100%);height:min(140px,100%);">
          <circle cx="60" cy="60" r="54" fill="rgba(255,255,255,0.06)" stroke="var(--glass-border)" stroke-width="2"/>
          <line x1="60" y1="60" x2="60" y2="30" stroke="var(--text)" stroke-width="3.2" stroke-linecap="round" transform="rotate(${hDeg} 60 60)"/>
          <line x1="60" y1="60" x2="60" y2="20" stroke="var(--text)" stroke-width="2.2" stroke-linecap="round" transform="rotate(${mDeg} 60 60)"/>
          <line x1="60" y1="66" x2="60" y2="16" stroke="var(--accent)" stroke-width="1.4" stroke-linecap="round" transform="rotate(${sDeg} 60 60)"/>
          <circle cx="60" cy="60" r="3.5" fill="var(--accent)"/>
        </svg>
      </div>
    `;
  }

  // ── Word Clock ──
  if (type === 'wordclock') {
    const now = new Date();
    const h = now.getHours() % 12 || 12;
    const m = now.getMinutes();
    const words = ['twelve','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
    const phrase = m < 5 ? `It is ${words[h]} o'clock` : m < 30 ? `${m} past ${words[h]}` : `${60 - m} to ${words[(h % 12) + 1]}`;
    return `
      <div class="w-head"><span class="w-title">${iconSvg('clock')} Word Clock</span></div>
      <div class="w-body" style="justify-content:center;">
        <div class="kpi-num" style="font-size:clamp(24px,3.6vw,42px);line-height:1.25;">${esc(phrase)}</div>
      </div>
    `;
  }

  // ── World Clock ──
  if (type === 'worldclock') {
    const zones = [
      { city: 'Local', tz: undefined },
      { city: 'London', tz: 'Europe/London' },
      { city: 'New York', tz: 'America/New_York' },
      { city: 'Tokyo', tz: 'Asia/Tokyo' }
    ];
    const now = new Date();
    return `
      <div class="w-head"><span class="w-title">${iconSvg('globe')} World Clock</span></div>
      <div class="w-body" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;align-items:center;">
        ${zones.map(z => {
          const str = now.toLocaleTimeString('en-GB', { timeZone: z.tz, hour: '2-digit', minute: '2-digit', hour12: false });
          return `<div class="row-card" style="flex-direction:column;align-items:flex-start;gap:2px;">
            <div class="row-sub">${esc(z.city)}</div>
            <div class="tabular" style="font-size:18px;">${str}</div>
          </div>`;
        }).join('')}
      </div>
    `;
  }

  // ── Stat Tile ──
  if (type === 'stat') {
    const m = getMetric(tel, opts.metric || 'cpu');
    return `
      <div class="w-head">
        <span class="w-title">${iconSvg('activity')} ${esc(m.label)}</span>
      </div>
      <div class="w-body">
        <div class="kpi-num tabular" style="color:${m.color}">${esc(m.value)}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${m.pct}%;background:${m.color}"></div></div>
        <div class="kpi-sub">${esc(m.sub)}</div>
      </div>
    `;
  }

  // ── Gauge ──
  if (type === 'gauge') {
    const m = getMetric(tel, opts.metric || 'cpu');
    return `
      <div class="w-head"><span class="w-title">${iconSvg('gauge')} ${esc(m.label)}</span></div>
      <div class="w-body">
        ${gaugeSvg(m.pct, m.color)}
        <div class="kpi-sub" style="text-align:center;">${esc(m.sub)}</div>
      </div>
    `;
  }

  // ── Live Chart ──
  if (type === 'chart') {
    const metric = (opts.metrics && opts.metrics[0]) || 'cpu';
    const m = getMetric(tel, metric);
    return `
      <div class="w-head">
        <span class="w-title">${iconSvg('bar-chart-2')} ${esc(m.label)} History</span>
        <span class="w-badge tabular">${esc(m.value)}</span>
      </div>
      <div class="w-body">
        ${sparkSvg(m.series, m.color)}
        <div class="kpi-sub">${esc(m.sub)}</div>
      </div>
    `;
  }

  // ── System Meters ──
  if (type === 'meters') {
    const rows = ['cpu', 'gpu', 'ram', 'disk'].map(k => getMetric(tel, k));
    return `
      <div class="w-head" style="margin-bottom:4px;"><span class="w-title">${iconSvg('sliders')} System Meters</span></div>
      <div class="w-body" style="gap:4px;justify-content:space-between;overflow:hidden;">
        ${rows.map(r => `
          <div>
            <div style="display:flex;justify-content:space-between;font-size:11px;line-height:1.1;margin-bottom:2px;">
              <span>${esc(r.label)}</span><span class="tabular">${esc(r.value)}</span>
            </div>
            <div class="bar-track" style="height:5px;"><div class="bar-fill" style="width:${r.pct}%;background:${r.color}"></div></div>
          </div>
        `).join('')}
      </div>
    `;
  }

  // ── Media / Now Playing ──
  if (type === 'media' || type === 'media-remote') {
    const media = tel?.media || {
      title: 'No Active Media',
      artist: 'Play audio on your PC to sync',
      app: 'System Audio',
      status: 'Paused',
      volume: 65,
      muted: false,
      posSec: 0,
      durSec: 0,
      artDataUrl: null
    };
    const playing = media.status === 'Playing';
    const dur = media.durSec || 0;
    const pos = Math.min(dur || 0, media.posSec || 0);
    const pct = dur > 0 ? Math.round((pos / dur) * 100) : (playing ? 42 : 0);
    const fmtSec = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

    return `
      <div class="w-head" style="margin-bottom:4px;">
        <span class="w-title">${iconSvg('music')} ${esc(t.nowPlaying || 'Now Playing')}
          <span class="media-eq ${playing ? 'playing' : ''}" aria-hidden="true"><i></i><i></i><i></i></span>
        </span>
        <span class="w-badge">${esc(media.app || 'Audio')} · ${esc(media.status)}</span>
      </div>
      <div class="media-wrap">
        <div class="media-top">
          <div class="media-art ${playing ? 'playing' : ''}">
            ${media.artDataUrl ? `<img src="${media.artDataUrl}" alt="Album Art">` : iconSvg('disc', 'ico ico-disc')}
          </div>
          <div class="media-info">
            <div class="media-title">${esc(media.title)}</div>
            <div class="media-artist">${esc(media.artist)}${media.album ? ` · ${esc(media.album)}` : ''}</div>
          </div>
        </div>
        <div class="media-timeline">
          <span class="tabular">${fmtSec(pos)}</span>
          <div class="media-progress"><div class="media-progress-fill" style="width:${pct}%"></div></div>
          <span class="tabular">${dur > 0 ? fmtSec(dur) : '--:--'}</span>
        </div>
        <div class="media-controls">
          <div class="media-transport">
            <button class="ctrl-btn" data-action="media" data-cmd="prev" aria-label="Previous track">${iconSvg('skip-back')}</button>
            <button class="ctrl-btn primary" data-action="media" data-cmd="playpause" aria-label="Play or pause">${iconSvg(playing ? 'pause' : 'play')}</button>
            <button class="ctrl-btn" data-action="media" data-cmd="next" aria-label="Next track">${iconSvg('skip-forward')}</button>
          </div>
          <button class="ctrl-btn" data-action="media" data-cmd="mute" aria-label="Mute toggle">${iconSvg(media.muted ? 'volume-x' : 'volume-2')}</button>
        </div>
        <div class="vol-row">
          <button class="ctrl-btn mini" data-action="volstep" data-step="-5" aria-label="Volume down">${iconSvg('minus')}</button>
          <input class="vol-slider" type="range" min="0" max="100" value="${media.volume ?? 65}" data-action="volume-slider" aria-label="Master Volume">
          <button class="ctrl-btn mini" data-action="volstep" data-step="5" aria-label="Volume up">${iconSvg('plus')}</button>
          <span class="tabular" style="font-size:11.5px;min-width:34px;text-align:right;">${media.volume ?? 65}%</span>
        </div>
      </div>
    `;
  }

  // ── Volume ──
  if (type === 'volume') {
    const vol = tel?.media?.volume ?? 65;
    return `
      <div class="w-head"><span class="w-title">${iconSvg('volume-2')} Volume</span></div>
      <div class="w-body" style="align-items:center;justify-content:center;">
        <div class="kpi-num tabular">${vol}%</div>
        <input class="vol-slider" type="range" min="0" max="100" value="${vol}" data-action="volume-slider" aria-label="Master Volume" style="width:100%;">
        <button class="ctrl-btn" data-action="media" data-cmd="mute" aria-label="Mute">${iconSvg(tel?.media?.muted ? 'volume-x' : 'volume-2')}</button>
      </div>
    `;
  }

  // ── Shortcuts / Touch Deck ──
  if (type === 'shortcuts' || type === 'app-dock' || type === 'macro-pad' || type === 'hotkeys') {
    const cols = opts.columns || 4;
    const list = (config.shortcuts || []).slice(0, cols === 3 ? 6 : 12);
    return `
      <div class="w-head">
        <span class="w-title">${iconSvg('grid')} ${esc(t.shortcuts || 'Touch Deck')}</span>
        <span class="w-badge">${list.length} Keys</span>
      </div>
      <div class="deck-grid" style="--deck-cols:${cols};">
        ${list.map(s => `
          <button class="deck-key" style="--k:${esc(s.accent || 'var(--accent)')}" data-shortcut-id="${esc(s.id)}">
            ${iconSvg(s.icon || 'zap')}
            <div>
              <div class="deck-key-label">${esc(s.label)}</div>
              <div class="deck-key-sub">${esc(s.sub || s.action)}</div>
            </div>
          </button>
        `).join('')}
      </div>
    `;
  }

  // ── Processes & Top Processes ──
  if (type === 'processes' || type === 'topprocs') {
    const procs = (tel?.processes || []).slice(0, type === 'topprocs' ? 5 : 10);
    return `
      <div class="w-head">
        <span class="w-title">${iconSvg('cpu')} ${esc(t.processes || 'Processes')}</span>
        <span class="w-badge">${procs.length} Live</span>
      </div>
      <div class="scroll-list">
        ${procs.length ? procs.map(p => `
          <div class="row-card">
            <div class="row-main">
              <div class="row-title">${esc(p.name)}</div>
              <div class="row-sub tabular">PID ${p.pid} · ${p.memMb} MB · ${p.cpuSec}s CPU</div>
            </div>
            <button class="pill-btn" style="min-height:34px;padding:4px 10px;font-size:11px;" data-kill-pid="${p.pid}" data-kill-name="${esc(p.name)}">${esc(t.endTask || 'End')}</button>
          </div>
        `).join('') : '<div class="kpi-sub">Sampling processes...</div>'}
      </div>
    `;
  }

  // ── AI Quotas / CodexBar / Quota Ring ──
  if (type === 'quotas' || type === 'codexbar') {
    const quotas = tel?.aiQuotas || [];
    return `
      <div class="w-head">
        <span class="w-title">${iconSvg('sparkles')} ${esc(t.aiQuotas || 'AI Quotas')}</span>
        <span class="w-badge">${quotas.length} Providers</span>
      </div>
      <div class="w-body" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;align-content:start;">
        ${quotas.map(q => `
          <div class="row-card" style="flex-direction:column;align-items:stretch;gap:8px;padding:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="font-family:var(--font-ui);">${esc(q.provider)}</strong>
              <span class="tabular" style="color:${esc(q.accent)};">${q.usedPct}%</span>
            </div>
            <div class="bar-track"><div class="bar-fill" style="width:${q.usedPct}%;background:${esc(q.accent)};"></div></div>
            <div style="display:flex;justify-content:space-between;" class="row-sub">
              <span>${esc(q.model)} · ${esc(q.burnRate)}</span>
              <span>Reset ${esc(q.resetIn)}</span>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  if (type === 'quotaring') {
    const q = (tel?.aiQuotas || [])[0] || { provider: 'Claude Code', usedPct: 34, resetIn: '2h 18m', accent: 'var(--accent)' };
    return `
      <div class="w-head"><span class="w-title">${iconSvg('pie-chart')} ${esc(q.provider)}</span></div>
      <div class="w-body">${gaugeSvg(q.usedPct, q.accent)}<div class="kpi-sub" style="text-align:center;">Reset ${esc(q.resetIn)}</div></div>
    `;
  }

  // ── AI Sessions ──
  if (type === 'sessions') {
    const sessions = tel?.aiSessions || [];
    const pending = tel?.approvals || [];
    return `
      <div class="w-head">
        <span class="w-title">${iconSvg('terminal')} ${esc(t.aiSessions || 'AI Sessions')}</span>
        <button class="w-badge" data-action="demo-approval" style="cursor:pointer;">+ Test Prompt</button>
      </div>
      <div class="scroll-list">
        ${pending.map(ap => `
          <div class="row-card" style="border-color:var(--warn);">
            <div class="row-main">
              <div class="row-title">${esc(ap.source)} · ${esc(ap.tool)}</div>
              <div class="row-sub">${esc(ap.detail)}</div>
            </div>
            <button class="pill-btn primary" style="min-height:36px;padding:4px 10px;" data-open-approval="${esc(ap.id)}">Review</button>
          </div>
        `).join('')}
        ${sessions.length ? sessions.map(s => `
          <div class="row-card">
            <div class="row-main">
              <div class="row-title">${esc(s.tool)} · ${esc(s.project)}</div>
              <div class="row-sub">${esc(s.model)} · ${s.ageMin === 0 ? 'Just now' : `${s.ageMin}m ago`}</div>
            </div>
            <span class="w-badge">${esc(s.state)}</span>
          </div>
        `).join('') : '<div class="kpi-sub">No recent local AI sessions detected on disk.</div>'}
      </div>
    `;
  }

  // ── GitHub Activity ──
  if (type === 'github' || type === 'github-stars') {
    const items = [
      { repo: 'phonebox-glass', title: 'feat: true backdrop blur + laptop wallpapers', status: 'CI Passing' },
      { repo: 'phonebox-glass', title: 'chore: automated Chrome visual QA workflow', status: 'Verified' },
      { repo: 'japanese-theme', title: 'assets: Nevera typography & glass tokens', status: 'Merged' }
    ];
    return `
      <div class="w-head"><span class="w-title">${iconSvg('git-branch')} GitHub</span><span class="w-badge">All Checks OK</span></div>
      <div class="scroll-list">
        ${items.map(it => `
          <div class="row-card">
            <div class="row-main">
              <div class="row-title">${esc(it.title)}</div>
              <div class="row-sub">${esc(it.repo)}</div>
            </div>
            <span class="w-badge">${esc(it.status)}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  // ── Pomodoro ──
  if (type === 'pomodoro') {
    const p = localState.pomodoro;
    const min = String(Math.floor(p.leftSec / 60)).padStart(2, '0');
    const sec = String(p.leftSec % 60).padStart(2, '0');
    const pct = Math.round(((p.totalSec - p.leftSec) / p.totalSec) * 100);
    return `
      <div class="w-head">
        <span class="w-title">${iconSvg('target')} ${esc(t.focus || 'Focus Timer')}</span>
        <span class="w-badge">${p.running ? 'Active' : 'Ready'}</span>
      </div>
      <div class="w-body" style="align-items:center;justify-content:center;gap:12px;">
        <div class="kpi-num tabular" style="font-size:44px;">${min}:${sec}</div>
        <div class="bar-track" style="max-width:220px;"><div class="bar-fill" style="width:${pct}%"></div></div>
        <div style="display:flex;gap:8px;">
          <button class="ctrl-btn primary" style="padding:0 18px;" data-pomo="toggle">${p.running ? 'Pause' : 'Start'}</button>
          <button class="ctrl-btn" style="padding:0 14px;" data-pomo="reset">${iconSvg('rotate-ccw')}</button>
        </div>
      </div>
    `;
  }

  // ── Desk Notes ──
  if (type === 'note') {
    return `
      <div class="w-head"><span class="w-title">${iconSvg('file-text')} ${esc(t.notes || 'Desk Notes')}</span><span class="w-badge">Auto-Saved</span></div>
      <textarea class="note-area" data-note-input aria-label="Desk Notes">${esc(config.noteText || '')}</textarea>
    `;
  }

  // ── Checklist ──
  if (type === 'checklist') {
    const items = config.checklist || [];
    return `
      <div class="w-head"><span class="w-title">${iconSvg('check-square')} ${esc(t.checklist || 'Checklist')}</span><span class="w-badge">${items.filter(x => x.done).length}/${items.length}</span></div>
      <div class="scroll-list">
        ${items.map(it => `
          <button class="row-card" style="text-align:left;" data-check-id="${esc(it.id)}">
            <span style="display:inline-flex;align-items:center;gap:8px;min-width:0;flex:1;">
              <span style="color:${it.done ? 'var(--ok)' : 'var(--text-muted)'};">${iconSvg(it.done ? 'check-square' : 'plus-circle')}</span>
              <span style="${it.done ? 'text-decoration:line-through;opacity:0.6;' : ''}">${esc(it.text)}</span>
            </span>
          </button>
        `).join('')}
      </div>
    `;
  }

  // ── Push Value & Inbox & Rules ──
  if (type === 'push') {
    const k = opts.key || 'temperature';
    const val = (config.pushValues && config.pushValues[k]) || { value: '--', unit: opts.unit || '' };
    return `
      <div class="w-head"><span class="w-title">${iconSvg('radio')} ${esc(opts.title || k)}</span></div>
      <div class="w-body">
        <div class="kpi-num tabular">${esc(val.value)}${esc(val.unit || opts.unit || '')}</div>
        <div class="kpi-sub">Webhook /api/push · ${esc(k)}</div>
      </div>
    `;
  }

  if (type === 'inbox') {
    const msgs = config.inbox || [];
    return `
      <div class="w-head"><span class="w-title">${iconSvg('bell')} Notification Inbox</span><span class="w-badge">${msgs.length}</span></div>
      <div class="scroll-list">
        ${msgs.map(m => `
          <div class="row-card">
            <div class="row-main">
              <div class="row-title">${esc(m.title)}</div>
              <div class="row-sub">${esc(m.source)} · ${esc(m.body)}</div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  if (type === 'rules') {
    const rules = config.rules || [];
    return `
      <div class="w-head"><span class="w-title">${iconSvg('zap')} Automation Rules</span><span class="w-badge">${rules.filter(r => r.enabled).length} Active</span></div>
      <div class="scroll-list">
        ${rules.map(r => `
          <div class="row-card">
            <div class="row-main">
              <div class="row-title">${esc(r.name)}</div>
              <div class="row-sub">${esc(r.trigger)}</div>
            </div>
            <span class="w-badge">${r.enabled ? 'ON' : 'OFF'}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  // ── Weather & Forecast & Sun & Air & Moon ──
  if (type === 'weather' || type === 'forecast') {
    const wx = tel?.weather || {};
    const daily = wx.daily || [];
    return `
      <div class="w-head"><span class="w-title">${iconSvg('cloud-sun')} ${esc(wx.city || 'Weather')}</span><span class="w-badge">${wx.tempC ?? 22}°C</span></div>
      <div class="w-body">
        <div class="kpi-sub">${esc(wx.condition || 'Clear')} · Humidity ${wx.humidity ?? 50}% · Wind ${wx.windKmh ?? 8} km/h</div>
        <div style="display:grid;grid-template-columns:repeat(${Math.max(1, daily.length)}, minmax(0,1fr));gap:6px;">
          ${daily.map(d => `
            <div class="row-card" style="flex-direction:column;padding:6px;gap:2px;text-align:center;">
              <div class="row-sub">${esc(d.day)}</div>
              <div class="tabular" style="font-size:12px;">${d.hi}° / ${d.lo}°</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  if (type === 'breathe') {
    return `
      <div class="w-head"><span class="w-title">${iconSvg('wind')} Calm Breathing</span><span class="w-badge">4 · 7 · 8</span></div>
      <div class="w-body" style="align-items:center;justify-content:center;">
        <div class="breathe-orb"></div>
        <div class="kpi-sub">Inhale slowly as the orb expands</div>
      </div>
    `;
  }

  if (type === 'battery' || type === 'batteries' || type === 'chargecare') {
    const b = tel?.battery || { percent: 100, charging: true };
    return `
      <div class="w-head"><span class="w-title">${iconSvg(b.charging ? 'battery-charging' : 'battery')} Power</span></div>
      <div class="w-body">
        <div class="kpi-num tabular">${b.percent}%</div>
        <div class="bar-track"><div class="bar-fill" style="width:${b.percent}%;background:var(--ok);"></div></div>
        <div class="kpi-sub">${b.charging ? 'AC Connected · Charging' : 'On Battery'}</div>
      </div>
    `;
  }

  if (type === 'onair') {
    return `
      <div class="w-head"><span class="w-title">${iconSvg('radio')} Studio Sign</span></div>
      <div class="w-body" style="justify-content:center;">
        <div class="kpi-num" style="color:var(--ok);letter-spacing:0.12em;">READY</div>
        <div class="kpi-sub">Desk Panel Active · ${esc(tel?.host || 'Host')}</div>
      </div>
    `;
  }

  if (type === 'command') {
    return `
      <div class="w-head"><span class="w-title">${iconSvg('terminal')} ${esc(opts.title || 'Command Probe')}</span></div>
      <div class="w-body">
        <div class="kpi-num tabular">${tel?.disks?.[0]?.freeGb ?? '--'} GB</div>
        <div class="kpi-sub">Host ${esc(tel?.host || 'Local')} · Uptime ${Math.round((tel?.uptimeSec || 0) / 60)}m</div>
      </div>
    `;
  }

  if (type === 'quote') {
    return `
      <div class="w-head"><span class="w-title">${iconSvg('sparkles')} Focus</span></div>
      <div class="w-body" style="justify-content:center;">
        <div style="font-size:14px;line-height:1.45;">Simplicity is about subtracting the obvious and adding the meaningful.</div>
        <div class="kpi-sub">John Maeda</div>
      </div>
    `;
  }

  if (type === 'hackernews' || type === 'crypto' || type === 'exchange') {
    const m = tel?.markets || {};
    if (type === 'crypto') {
      return `
        <div class="w-head"><span class="w-title">${iconSvg('trending-up')} Crypto</span></div>
        <div class="scroll-list">
          ${(m.crypto || []).map(c => `<div class="row-card"><span>${c.symbol}</span><span class="tabular">$${c.price.toLocaleString()} (${c.change >= 0 ? '+' : ''}${c.change}%)</span></div>`).join('')}
        </div>
      `;
    }
    if (type === 'exchange') {
      return `
        <div class="w-head"><span class="w-title">${iconSvg('globe')} FX Rates</span></div>
        <div class="scroll-list">
          ${(m.fx || []).map(f => `<div class="row-card"><span>${f.pair}</span><span class="tabular">${f.rate}</span></div>`).join('')}
        </div>
      `;
    }
    return `
      <div class="w-head"><span class="w-title">${iconSvg('terminal')} Hacker News</span></div>
      <div class="scroll-list">
        ${(m.hn || []).map(h => `<div class="row-card"><div class="row-main"><div class="row-title">${esc(h.title)}</div><div class="row-sub">${h.score} pts · ${h.comments} comments</div></div></div>`).join('')}
      </div>
    `;
  }

  // ── Generic Rich Glass Renderer for Remaining 148 Catalog & Control Deck Widgets ──
  const label = type.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const isDeck = /mixer|deck|obs|meeting|radio|soundboard|task|server|brightness|profile|remote|queue|controls|docker/i.test(type);
  return `
    <div class="w-head">
      <span class="w-title">${iconSvg(isDeck ? 'sliders' : 'layers')} ${esc(label)}</span>
      <span class="w-badge">Live</span>
    </div>
    <div class="w-body">
      <div class="row-card">
        <div class="row-main">
          <div class="row-title">${esc(label)}</div>
          <div class="row-sub">Connected to ${esc(tel?.host || 'Host')}</div>
        </div>
        <button class="ctrl-btn primary" style="min-height:36px;padding:0 12px;" data-action="media" data-cmd="playpause">Trigger</button>
      </div>
    </div>
  `;
}
