import { iconSvg } from './icons.js';
import { renderWidget } from './widgets.js';

const state = {
  config: null,
  telemetry: null,
  catalog: null,
  activePage: 0,
  localState: {
    pomodoro: { totalSec: 25 * 60, leftSec: 25 * 60, running: false }
  }
};

const el = {
  pager: document.getElementById('pager'),
  dots: document.getElementById('dots'),
  wpImg: document.getElementById('wpImg'),
  activePageTitle: document.getElementById('activePageTitle'),
  activePageIcon: document.getElementById('activePageIcon'),
  connDot: document.getElementById('connDot'),
  connText: document.getElementById('connText'),
  toast: document.getElementById('toast')
};

// Inject dock & modal icons (SVG only)
document.getElementById('icoTheme').innerHTML = iconSvg('sparkles');
document.getElementById('icoPair').innerHTML = iconSvg('smartphone');
document.getElementById('icoNight').innerHTML = iconSvg('moon');
document.getElementById('icoFullscreen').innerHTML = iconSvg('maximize');
document.getElementById('icoStudio').innerHTML = iconSvg('sliders');
document.querySelectorAll('[data-close-modal]').forEach(btn => {
  btn.innerHTML = iconSvg('x');
  btn.addEventListener('click', () => {
    document.getElementById(btn.dataset.closeModal).hidden = true;
  });
});

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.toast.classList.remove('show'), 1400);
}

function getLangDict() {
  const code = state.config?.language || 'en';
  const langMeta = state.catalog?.languages?.find(l => l.code === code);
  document.documentElement.dir = langMeta?.dir || 'ltr';
  document.documentElement.lang = code;
  return state.catalog?.i18n?.[code] || state.catalog?.i18n?.en || {};
}

function applyThemeTokens() {
  if (!state.config || !state.catalog) return;
  const theme = state.catalog.themes.find(t => t.id === state.config.themeId) || state.catalog.themes[0];
  const ap = state.config.appearance || {};
  const root = document.documentElement.style;

  document.body.dataset.mode = theme.mode || 'dark';
  root.setProperty('--bg-base', theme.bgBase);
  root.setProperty('--text', theme.text);
  root.setProperty('--text-muted', theme.textMuted);
  root.setProperty('--accent', theme.accent);
  root.setProperty('--accent-2', theme.accent2);
  root.setProperty('--ok', theme.ok);
  root.setProperty('--warn', theme.warn);
  root.setProperty('--danger', theme.danger);
  root.setProperty('--glass-border', theme.glassBorder);
  root.setProperty('--glass-sheen', theme.glassSheen);

  const op = ap.glassOpacity ?? theme.glassOpacity;
  const rgbBase = theme.mode === 'light' ? '255, 255, 255' : '18, 16, 36';
  root.setProperty('--glass-bg', `rgba(${rgbBase}, ${op})`);
  root.setProperty('--glass-blur', `${ap.glassBlur ?? theme.glassBlur}px`);
  root.setProperty('--wp-blur', `${ap.wallpaperBlur ?? theme.wallpaperBlur}px`);
  root.setProperty('--wp-dim', String(ap.wallpaperDim ?? theme.wallpaperDim));
  root.setProperty('--radius', `${ap.radius ?? theme.radius}px`);
  root.setProperty('--gap', `${ap.gap ?? theme.gap}px`);
  root.setProperty('--pad', `${ap.padding ?? theme.padding}px`);
  root.setProperty('--font-scale', String((ap.fontScale ?? 100) / 100));

  const targetWp = ap.wallpaper || theme.wallpaper;
  if (el.wpImg.getAttribute('src') !== targetWp) {
    el.wpImg.src = targetWp;
  }

  // Sync theme sliders
  const sl = (id, val, suffix) => {
    const inp = document.getElementById(id);
    if (inp) inp.value = val;
    const lbl = document.getElementById(id.replace('sl', 'val'));
    if (lbl) lbl.textContent = `${val}${suffix}`;
  };
  sl('slGlassBlur', Math.round(ap.glassBlur ?? 22), 'px');
  sl('slWpBlur', Math.round(ap.wallpaperBlur ?? 3), 'px');
  sl('slWpDim', Math.round((ap.wallpaperDim ?? 0.36) * 100), '%');
  sl('slGlassOp', Math.round((ap.glassOpacity ?? 0.34) * 100), '%');
}

function renderDock() {
  const pages = state.config?.pages || [];
  const t = getLangDict();
  document.getElementById('lblThemes').textContent = t.themes || 'Themes';
  document.getElementById('lblPair').textContent = t.pair || 'Connect';
  document.getElementById('lblStudio').textContent = t.studio || 'Studio';

  const cur = pages[state.activePage] || pages[0];
  if (cur) {
    el.activePageTitle.textContent = cur.title;
    el.activePageIcon.innerHTML = iconSvg(cur.icon || 'grid');
  }

  el.dots.innerHTML = pages.map((p, i) => `
    <button class="dot-btn ${i === state.activePage ? 'active' : ''}" data-go-page="${i}" role="tab" aria-selected="${i === state.activePage}" aria-label="${p.title}">
      <span class="dot-pip"></span>
    </button>
  `).join('');
}

let lastLayoutSig = '';

function renderPages(preserveNoteFocus = true) {
  if (!state.config) return;
  const pages = state.config.pages || [];
  const t = getLangDict();
  const ctx = {
    telemetry: state.telemetry,
    config: state.config,
    t,
    localState: state.localState
  };

  const sig = JSON.stringify(pages.map(p => ({ id: p.id, w: p.widgets.map(x => [x.id, x.type, x.x, x.y, x.w, x.h]) })));
  if (sig !== lastLayoutSig || !el.pager.children.length) {
    lastLayoutSig = sig;
    el.pager.innerHTML = pages.map((page, pIdx) => `
      <div class="page" data-page-index="${pIdx}">
        <div class="grid">
          ${page.widgets.map(w => `
            <article class="w-slot glass-card" data-widget-id="${w.id}" data-w="${w.w}" data-h="${w.h}"
                     style="grid-column:${w.x + 1} / span ${w.w}; grid-row:${w.y + 1} / span ${w.h};">
              ${renderWidget(w, ctx)}
            </article>
          `).join('')}
        </div>
      </div>
    `).join('');
    if (el.pager.children[state.activePage]) {
      el.pager.scrollTo({ left: state.activePage * el.pager.clientWidth, behavior: 'instant' });
    }
  } else {
    // In-place slot updates so page scroll/swipe never jumps or flickers
    const activeEl = document.activeElement;
    for (const page of pages) {
      for (const w of page.widgets) {
        const slot = el.pager.querySelector(`[data-widget-id="${CSS.escape(w.id)}"]`);
        if (!slot) continue;
        if (preserveNoteFocus && activeEl && slot.contains(activeEl) && (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT')) {
          continue;
        }
        slot.innerHTML = renderWidget(w, ctx);
      }
    }
  }

  renderDock();
}

window.addEventListener('resize', () => {
  if (el.pager.children[state.activePage]) {
    el.pager.scrollTo({ left: state.activePage * el.pager.clientWidth, behavior: 'instant' });
  }
});

function patchLiveValues() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  document.querySelectorAll('[data-live-clock]').forEach(n => {
    n.innerHTML = `${hh}:${mm}<span class="clock-sec">${ss}</span>`;
  });
  const nc = document.getElementById('nightClock');
  if (nc) nc.textContent = `${hh}:${mm}`;
  const nd = document.getElementById('nightDate');
  if (nd) nd.textContent = now.toLocaleDateString(state.config?.language || 'en', { weekday: 'long', month: 'long', day: 'numeric' });
}

function goToPage(idx, instant = false) {
  const pages = state.config?.pages || [];
  if (!pages.length) return;
  state.activePage = Math.max(0, Math.min(pages.length - 1, idx));
  el.pager.scrollTo({ left: state.activePage * el.pager.clientWidth, behavior: instant ? 'instant' : 'smooth' });
  renderDock();
}

// Track swipe scroll
let scrollTick = null;
el.pager.addEventListener('scroll', () => {
  clearTimeout(scrollTick);
  scrollTick = setTimeout(() => {
    const w = el.pager.clientWidth || 1;
    const idx = Math.round(el.pager.scrollLeft / w);
    if (idx !== state.activePage) {
      state.activePage = idx;
      renderDock();
    }
  }, 60);
});

// Delegated interactions inside pages & dock
document.addEventListener('click', async (e) => {
  const goBtn = e.target.closest('[data-go-page]');
  if (goBtn) {
    goToPage(Number(goBtn.dataset.goPage));
    document.getElementById('overviewModal').hidden = true;
    return;
  }

  const actionBtn = e.target.closest('[data-action]');
  if (actionBtn) {
    const act = actionBtn.dataset.action;
    if (act === 'media') {
      const cmd = actionBtn.dataset.cmd;
      await fetch('/api/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'media', command: cmd })
      });
      showToast(`Media: ${cmd}`);
    } else if (act === 'volstep') {
      const cur = state.telemetry?.media?.volume ?? 65;
      const nextVol = Math.max(0, Math.min(100, cur + Number(actionBtn.dataset.step || 0)));
      await fetch('/api/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'volume', level: nextVol })
      });
    } else if (act === 'demo-approval') {
      await fetch('/api/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'Claude Code',
          project: 'PhoneBox-Glass',
          tool: 'Bash',
          detail: 'npm run verify -- --full-glass-audit'
        })
      });
    }
    return;
  }

  const scBtn = e.target.closest('[data-shortcut-id]');
  if (scBtn) {
    const sc = state.config?.shortcuts?.find(s => s.id === scBtn.dataset.shortcutId);
    if (!sc) return;
    if (sc.action === 'studio') {
      window.location.href = '/studio';
      return;
    }
    await fetch('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: sc.action, command: sc.target, target: sc.target })
    });
    showToast(`Executed: ${sc.label}`);
    return;
  }

  const killBtn = e.target.closest('[data-kill-pid]');
  if (killBtn) {
    const pid = Number(killBtn.dataset.killPid);
    const name = killBtn.dataset.killName;
    const res = await fetch('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'kill-process', pid })
    });
    showToast(res.ok ? `Ended ${name}` : `Could not end ${name}`);
    return;
  }

  const chkBtn = e.target.closest('[data-check-id]');
  if (chkBtn) {
    const items = (state.config.checklist || []).map(it =>
      it.id === chkBtn.dataset.checkId ? { ...it, done: !it.done } : it
    );
    state.config.checklist = items;
    renderPages(false);
    await fetch('/api/checklist', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items })
    });
    return;
  }

  const pomoBtn = e.target.closest('[data-pomo]');
  if (pomoBtn) {
    const p = state.localState.pomodoro;
    if (pomoBtn.dataset.pomo === 'toggle') p.running = !p.running;
    if (pomoBtn.dataset.pomo === 'reset') { p.running = false; p.leftSec = p.totalSec; }
    renderPages(false);
    return;
  }

  const apOpen = e.target.closest('[data-open-approval]');
  if (apOpen) {
    openApprovalModal(apOpen.dataset.openApproval);
    return;
  }

  const themePick = e.target.closest('[data-theme-id]');
  if (themePick) {
    const res = await fetch('/api/theme/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ themeId: themePick.dataset.themeId })
    });
    if (res.ok) {
      state.config = await res.json();
      applyThemeTokens();
      renderThemeModal();
      showToast('Theme applied');
    }
  }
});

// Volume slider & Note editing
let noteTimer = null;
document.addEventListener('input', (e) => {
  if (e.target.matches('[data-action="volume-slider"]')) {
    const level = Number(e.target.value);
    const label = e.target.nextElementSibling;
    if (label) label.textContent = `${level}%`;
  }
  if (e.target.matches('[data-note-input]')) {
    const text = e.target.value;
    state.config.noteText = text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      fetch('/api/note', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
    }, 350);
  }
});

document.addEventListener('change', async (e) => {
  if (e.target.matches('[data-action="volume-slider"]')) {
    const level = Number(e.target.value);
    await fetch('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'volume', level })
    });
  }
});

// Modal launchers
document.getElementById('openOverviewBtn').addEventListener('click', () => {
  const t = getLangDict();
  document.getElementById('ovHeading').textContent = t.allPages || 'All Pages';
  document.getElementById('ovHint').textContent = t.overviewHint || 'Tap a page to jump';
  document.getElementById('overviewGrid').innerHTML = (state.config?.pages || []).map((p, i) => `
    <button class="ov-card ${i === state.activePage ? 'active' : ''}" data-go-page="${i}" type="button">
      <span style="color:var(--accent);">${iconSvg(p.icon || 'grid')}</span>
      <div>
        <div>${p.title}</div>
        <div class="row-sub">${p.widgets.length} widgets</div>
      </div>
    </button>
  `).join('');
  document.getElementById('overviewModal').hidden = false;
});

function renderThemeModal() {
  const themes = state.catalog?.themes || [];
  document.getElementById('themeGrid').innerHTML = themes.map(th => `
    <button class="theme-tile ${th.id === state.config?.themeId ? 'active' : ''}" data-theme-id="${th.id}" type="button">
      <img class="theme-thumb" src="${th.wallpaper}" alt="${th.name}">
      <div style="font-size:12.5px;">${th.name}</div>
      <div class="row-sub">${th.subtitle}</div>
    </button>
  `).join('');
}

document.getElementById('openThemeBtn').addEventListener('click', () => {
  renderThemeModal();
  document.getElementById('themeModal').hidden = false;
});

// Live blur & glass sliders
function bindSlider(id, key, scale = 1, suffix = 'px') {
  const inp = document.getElementById(id);
  inp.addEventListener('input', () => {
    const v = Number(inp.value);
    document.getElementById(id.replace('sl', 'val')).textContent = `${v}${suffix}`;
    state.config.appearance[key] = v * scale;
    applyThemeTokens();
  });
  inp.addEventListener('change', async () => {
    const v = Number(inp.value) * scale;
    await fetch('/api/appearance', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [key]: v })
    });
  });
}
bindSlider('slGlassBlur', 'glassBlur', 1, 'px');
bindSlider('slWpBlur', 'wallpaperBlur', 1, 'px');
bindSlider('slWpDim', 'wallpaperDim', 0.01, '%');
bindSlider('slGlassOp', 'glassOpacity', 0.01, '%');

document.getElementById('openPairBtn').addEventListener('click', async () => {
  document.getElementById('pairModal').hidden = false;
  const body = document.getElementById('pairBody');
  const res = await fetch('/api/pair');
  const data = await res.json();
  body.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;align-items:center;">
      <div style="text-align:center;">
        <div class="qr-box">${data.pairing.qrSvg}</div>
        <div class="kpi-sub" style="margin-top:6px;">Pair Code: <strong>${data.pairing.code}</strong></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        <div class="row-card">
          <div class="row-main">
            <div class="row-title">Wi-Fi LAN URL</div>
            <div class="row-sub">${data.pairing.primaryUrl}</div>
          </div>
        </div>
        <div class="row-card">
          <div class="row-main">
            <div class="row-title">USB ADB Devices (${data.adb.devices.length})</div>
            <div class="row-sub">${data.adb.available ? (data.adb.devices[0]?.model || 'Plug USB with ADB Debugging') : 'ADB not found'}</div>
          </div>
          <button class="pill-btn primary" id="btnAdbReverse" type="button">Tunnel USB</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById('btnAdbReverse')?.addEventListener('click', async () => {
    const r = await fetch('/api/adb/reverse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ launch: true })
    });
    const j = await r.json();
    showToast(j.ok ? `USB Connected: ${j.model}` : (j.error || 'No USB phone found'));
  });
});

function openApprovalModal(id) {
  const ap = (state.telemetry?.approvals || []).find(a => a.id === id);
  if (!ap) return;
  document.getElementById('approvalBody').innerHTML = `
    <div class="row-card">
      <div class="row-main">
        <div class="row-title">${ap.source} · ${ap.project}</div>
        <div class="row-sub">Tool: ${ap.tool}</div>
      </div>
    </div>
    <pre style="margin:0;padding:12px;border-radius:12px;background:rgba(0,0,0,0.3);overflow:auto;font-size:12px;">${ap.detail}</pre>
    <div style="display:flex;gap:8px;justify-content:flex-end;">
      <button class="pill-btn" data-ap-reply="deny" data-ap-id="${ap.id}">Deny</button>
      <button class="pill-btn" data-ap-reply="always" data-ap-id="${ap.id}">Always Allow</button>
      <button class="pill-btn primary" data-ap-reply="allow" data-ap-id="${ap.id}">Allow</button>
    </div>
  `;
  document.getElementById('approvalModal').hidden = false;
  document.querySelectorAll('[data-ap-reply]').forEach(b => {
    b.onclick = async () => {
      await fetch('/api/approvals/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: b.dataset.apId, decision: b.dataset.apReply })
      });
      document.getElementById('approvalModal').hidden = true;
      showToast(`Sent: ${b.dataset.apReply}`);
    };
  });
}

document.getElementById('openNightBtn').addEventListener('click', () => {
  patchLiveValues();
  document.getElementById('nightOverlay').hidden = false;
});
document.getElementById('exitNightBtn').addEventListener('click', () => {
  document.getElementById('nightOverlay').hidden = true;
});

// 1-Tap Fullscreen + Screen Wake Lock (keeps old Android phone awake on desk)
let wakeLock = null;
async function requestKeepAwake() {
  try {
    if ('wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch { /* ignore unsupported browsers */ }
}

function updateFsIcon() {
  const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  document.getElementById('icoFullscreen').innerHTML = iconSvg(isFs ? 'minimize' : 'maximize');
}

document.getElementById('btnFullscreen').addEventListener('click', async () => {
  try {
    const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if (!isFs) {
      const root = document.documentElement;
      if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
      else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
      await requestKeepAwake();
    } else {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    }
    updateFsIcon();
  } catch {
    showToast('Use Chrome menu -> Add to Home screen for fullscreen');
  }
});

document.addEventListener('fullscreenchange', updateFsIcon);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') requestKeepAwake();
});

// Keyboard & Volume-Key Page Flipping
document.addEventListener('keydown', (e) => {
  if (document.activeElement?.tagName === 'TEXTAREA' || document.activeElement?.tagName === 'INPUT') return;
  if (e.key === 'ArrowRight' || e.key === 'AudioVolumeDown') goToPage(state.activePage + 1);
  if (e.key === 'ArrowLeft' || e.key === 'AudioVolumeUp') goToPage(state.activePage - 1);
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-backdrop, .night-overlay').forEach(m => { m.hidden = true; });
  }
});

// Live 1s Clock & Pomodoro Timer
setInterval(() => {
  patchLiveValues();
  const p = state.localState.pomodoro;
  if (p.running && p.leftSec > 0) {
    p.leftSec -= 1;
    if (p.leftSec === 0) {
      p.running = false;
      showToast('Focus session complete');
    }
    renderPages(true);
  }
}, 1000);

// Boot & Live SSE Connection
async function boot() {
  const catRes = await fetch('/api/catalog');
  state.catalog = await catRes.json();

  const es = new EventSource('/api/stream');
  es.addEventListener('init', (ev) => {
    const payload = JSON.parse(ev.data);
    state.config = payload.config;
    state.telemetry = payload.telemetry;
    el.connDot.classList.remove('offline');
    el.connText.textContent = getLangDict().connected || 'PC Live';
    applyThemeTokens();
    renderPages(false);
  });
  es.addEventListener('telemetry', (ev) => {
    state.telemetry = JSON.parse(ev.data);
    el.connDot.classList.remove('offline');
    el.connText.textContent = getLangDict().connected || 'PC Live';
    renderPages(true);
  });
  es.addEventListener('config', (ev) => {
    state.config = JSON.parse(ev.data);
    applyThemeTokens();
    renderPages(true);
  });
  es.onerror = () => {
    el.connDot.classList.add('offline');
    el.connText.textContent = getLangDict().offline || 'Reconnecting';
  };
}

boot();
