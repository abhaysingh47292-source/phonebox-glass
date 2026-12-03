import { iconSvg } from './icons.js';

const st = {
  catalog: null,
  config: null,
  pairInfo: null,
  tab: 'themes',
  stageMode: 'preview',
  orientation: 'landscape',
  activePageIdx: 0,
  selectedWidgetId: null,
  widgetSearch: '',
  widgetCat: 'All'
};

document.getElementById('brandIco').innerHTML = iconSvg('layers');
document.getElementById('openPanelIco').innerHTML = iconSvg('external-link');
document.querySelectorAll('[data-ico]').forEach(n => {
  n.innerHTML = iconSvg(n.dataset.ico);
});

const toastEl = document.getElementById('toast');
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

function applyStudioTheme() {
  if (!st.config || !st.catalog) return;
  const theme = st.catalog.themes.find(t => t.id === st.config.themeId) || st.catalog.themes[0];
  const ap = st.config.appearance || {};
  const root = document.documentElement.style;
  document.body.dataset.mode = theme.mode || 'dark';
  root.setProperty('--bg-base', theme.bgBase);
  root.setProperty('--text', theme.text);
  root.setProperty('--text-muted', theme.textMuted);
  root.setProperty('--accent', theme.accent);
  root.setProperty('--accent-2', theme.accent2);
  root.setProperty('--glass-border', theme.glassBorder);
  root.setProperty('--glass-sheen', theme.glassSheen);
  const op = ap.glassOpacity ?? theme.glassOpacity;
  const rgbBase = theme.mode === 'light' ? '255, 255, 255' : '18, 16, 36';
  root.setProperty('--glass-bg', `rgba(${rgbBase}, ${op})`);
  root.setProperty('--glass-blur', `${ap.glassBlur ?? theme.glassBlur}px`);
  root.setProperty('--wp-blur', `${ap.wallpaperBlur ?? theme.wallpaperBlur}px`);
  root.setProperty('--wp-dim', String(ap.wallpaperDim ?? theme.wallpaperDim));
  document.getElementById('wpImg').src = ap.wallpaper || theme.wallpaper;

  const setSlider = (id, lblId, val, unit) => {
    document.getElementById(id).value = val;
    document.getElementById(lblId).textContent = `${val}${unit}`;
  };
  setSlider('stGlassBlur', 'stValGlassBlur', Math.round(ap.glassBlur ?? 22), 'px');
  setSlider('stWpBlur', 'stValWpBlur', Math.round(ap.wallpaperBlur ?? 3), 'px');
  setSlider('stWpDim', 'stValWpDim', Math.round((ap.wallpaperDim ?? 0.36) * 100), '%');
  setSlider('stGlassOp', 'stValGlassOp', Math.round((ap.glassOpacity ?? 0.34) * 100), '%');
  setSlider('stRadius', 'stValRadius', Math.round(ap.radius ?? 20), 'px');
  setSlider('stGap', 'stValGap', Math.round(ap.gap ?? 10), 'px');
  setSlider('stFontScale', 'stValFontScale', Math.round(ap.fontScale ?? 100), '%');
}

function renderPageTabs() {
  const pages = st.config?.pages || [];
  document.getElementById('pageTabsBar').innerHTML = pages.map((p, i) => `
    <button class="pill-btn ${i === st.activePageIdx ? 'primary' : ''}" data-select-page="${i}" type="button">
      ${iconSvg(p.icon || 'grid')}
      <span>${p.title}</span>
    </button>
  `).join('');
}

function renderEditorGrid() {
  const page = st.config?.pages?.[st.activePageIdx];
  const grid = document.getElementById('editorGrid');
  if (!page) return;
  grid.innerHTML = page.widgets.map(w => `
    <div class="editor-tile ${w.id === st.selectedWidgetId ? 'selected' : ''}"
         data-edit-widget="${w.id}"
         style="grid-column:${w.x + 1} / span ${w.w}; grid-row:${w.y + 1} / span ${w.h};">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <strong style="font-size:12px;">${w.type}</strong>
        <span class="w-badge">${w.w}×${w.h}</span>
      </div>
      <div class="row-sub">pos (${w.x}, ${w.y})</div>
    </div>
  `).join('');
}

function renderInspector() {
  const box = document.getElementById('inspectorBox');
  const page = st.config?.pages?.[st.activePageIdx];
  const w = page?.widgets?.find(x => x.id === st.selectedWidgetId);
  if (!w) {
    box.innerHTML = '<div class="kpi-sub">Switch to 12×6 Editor and click any widget tile to edit position, size, or remove it.</div>';
    return;
  }
  box.innerHTML = `
    <div class="row-card"><strong>${w.type}</strong><span class="w-badge">${w.id}</span></div>
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">
      <label class="row-sub">X (0-11)<input class="search-input" type="number" min="0" max="11" value="${w.x}" data-w-prop="x"></label>
      <label class="row-sub">Y (0-5)<input class="search-input" type="number" min="0" max="5" value="${w.y}" data-w-prop="y"></label>
      <label class="row-sub">Width (1-12)<input class="search-input" type="number" min="1" max="12" value="${w.w}" data-w-prop="w"></label>
      <label class="row-sub">Height (1-6)<input class="search-input" type="number" min="1" max="6" value="${w.h}" data-w-prop="h"></label>
    </div>
    <button class="pill-btn" id="btnRemoveWidget" type="button" style="border-color:var(--danger);color:var(--danger);justify-content:center;">
      ${iconSvg('trash')} Remove Widget
    </button>
  `;
  box.querySelectorAll('[data-w-prop]').forEach(inp => {
    inp.addEventListener('change', async () => {
      const prop = inp.dataset.wProp;
      w[prop] = Math.max(0, Number(inp.value) || 0);
      w.x = Math.min(11, w.x);
      w.y = Math.min(5, w.y);
      w.w = Math.max(1, Math.min(12 - w.x, w.w));
      w.h = Math.max(1, Math.min(6 - w.y, w.h));
      await savePages();
    });
  });
  document.getElementById('btnRemoveWidget')?.addEventListener('click', async () => {
    page.widgets = page.widgets.filter(x => x.id !== w.id);
    st.selectedWidgetId = null;
    await savePages();
  });
}

async function savePages() {
  const res = await fetch('/api/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pages: st.config.pages })
  });
  st.config = await res.json();
  renderPageTabs();
  renderEditorGrid();
  renderInspector();
  showToast('Layout saved');
}

function renderLeftPane() {
  const body = document.getElementById('leftPaneBody');
  if (st.tab === 'themes') {
    body.innerHTML = `
      <div class="section-label">Curated Glass Themes (${st.catalog.themes.length})</div>
      ${st.catalog.themes.map(th => `
        <button class="cat-card" data-apply-theme="${th.id}" type="button" style="${th.id === st.config.themeId ? 'border-color:var(--accent);' : ''}">
          <img src="${th.wallpaper}" alt="" style="width:52px;height:36px;object-fit:cover;border-radius:8px;flex:none;">
          <div class="row-main">
            <div class="row-title">${th.name}</div>
            <div class="row-sub">${th.subtitle}</div>
          </div>
        </button>
      `).join('')}
      <div class="section-label" style="margin-top:8px;">Laptop Wallpaper Copies (${st.catalog.wallpapers.length})</div>
      ${st.catalog.wallpapers.map(wp => `
        <button class="cat-card" data-apply-wp="${wp.url}" type="button">
          <img src="${wp.url}" alt="" style="width:52px;height:36px;object-fit:cover;border-radius:8px;flex:none;">
          <div class="row-main">
            <div class="row-title">${wp.name}</div>
            <div class="row-sub">${wp.source}</div>
          </div>
        </button>
      `).join('')}
    `;
  } else if (st.tab === 'templates') {
    body.innerHTML = `
      <div class="section-label">30 Ready-Made Panel Templates</div>
      ${st.catalog.templates.map(tpl => `
        <button class="cat-card" data-add-template="${tpl.id}" type="button">
          <span style="color:var(--accent);">${iconSvg(tpl.icon)}</span>
          <div class="row-main">
            <div class="row-title">${tpl.title}</div>
            <div class="row-sub">${tpl.desc}</div>
          </div>
          <span class="w-badge">+ Add</span>
        </button>
      `).join('')}
    `;
  } else if (st.tab === 'widgets') {
    const cats = ['All', ...new Set(st.catalog.widgets.map(w => w.category))];
    const q = st.widgetSearch.toLowerCase();
    const filtered = st.catalog.widgets.filter(w =>
      (st.widgetCat === 'All' || w.category === st.widgetCat) &&
      (!q || w.title.toLowerCase().includes(q) || w.type.toLowerCase().includes(q) || w.desc.toLowerCase().includes(q))
    );
    body.innerHTML = `
      <input class="search-input" id="wSearchInp" placeholder="Search ${st.catalog.widgets.length} widgets..." value="${st.widgetSearch}">
      <select class="select-input" id="wCatSel">
        ${cats.map(c => `<option value="${c}" ${c === st.widgetCat ? 'selected' : ''}>${c}</option>`).join('')}
      </select>
      <div class="section-label">Showing ${filtered.length} of ${st.catalog.widgets.length} Widgets</div>
      ${filtered.slice(0, 60).map(w => `
        <button class="cat-card" data-add-widget="${w.type}" type="button">
          <span style="color:var(--accent);">${iconSvg(w.icon)}</span>
          <div class="row-main">
            <div class="row-title">${w.title}</div>
            <div class="row-sub">${w.category} · ${w.defaultSize.w}×${w.defaultSize.h}</div>
          </div>
          <span class="w-badge">+ Add</span>
        </button>
      `).join('')}
    `;
    document.getElementById('wSearchInp').addEventListener('input', (e) => {
      st.widgetSearch = e.target.value;
      renderLeftPane();
      document.getElementById('wSearchInp').focus();
    });
    document.getElementById('wCatSel').addEventListener('change', (e) => {
      st.widgetCat = e.target.value;
      renderLeftPane();
    });
  } else if (st.tab === 'connect') {
    const p = st.pairInfo;
    if (!p) {
      body.innerHTML = '<div class="kpi-sub">Loading USB ADB &amp; Wi-Fi QR info...</div>';
      return;
    }
    body.innerHTML = `
      <div class="section-label">Wi-Fi Pairing QR Code</div>
      <div class="qr-box">${p.pairing.qrSvg}</div>
      <div class="code-badge">${p.pairing.code}</div>
      <div class="row-card">
        <div class="row-main">
          <div class="row-title">LAN URL</div>
          <div class="row-sub">${p.pairing.primaryUrl}</div>
        </div>
      </div>
      <div class="section-label" style="margin-top:6px;">USB Cable (ADB Reverse)</div>
      <div class="row-card">
        <div class="row-main">
          <div class="row-title">${p.adb.available ? `${p.adb.devices.length} Device(s)` : 'ADB Not Found'}</div>
          <div class="row-sub">${p.adb.devices[0]?.model || 'Connect Android phone with USB debugging'}</div>
        </div>
      </div>
      <button class="pill-btn primary" id="stAdbBtn" type="button" style="justify-content:center;">
        ${iconSvg('usb')} Tunnel USB &amp; Open Panel
      </button>
    `;
    document.getElementById('stAdbBtn')?.addEventListener('click', async () => {
      const r = await fetch('/api/adb/reverse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ launch: true })
      });
      const j = await r.json();
      showToast(j.ok ? `Opened on ${j.model}` : (j.error || 'ADB error'));
    });
  }
}

document.addEventListener('click', async (e) => {
  const tabBtn = e.target.closest('[data-tab]');
  if (tabBtn) {
    st.tab = tabBtn.dataset.tab;
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b === tabBtn));
    if (st.tab === 'connect') {
      st.pairInfo = await (await fetch('/api/pair')).json();
    }
    renderLeftPane();
    return;
  }

  const pageBtn = e.target.closest('[data-select-page]');
  if (pageBtn) {
    st.activePageIdx = Number(pageBtn.dataset.selectPage);
    st.selectedWidgetId = null;
    renderPageTabs();
    renderEditorGrid();
    renderInspector();
    return;
  }

  const stageBtn = e.target.closest('[data-stage-mode]');
  if (stageBtn) {
    st.stageMode = stageBtn.dataset.stageMode;
    document.querySelectorAll('[data-stage-mode]').forEach(b => b.classList.toggle('primary', b === stageBtn));
    document.getElementById('phoneBezel').hidden = st.stageMode !== 'preview';
    document.getElementById('editorGrid').hidden = st.stageMode !== 'editor';
    return;
  }

  const editTile = e.target.closest('[data-edit-widget]');
  if (editTile) {
    st.selectedWidgetId = editTile.dataset.editWidget;
    renderEditorGrid();
    renderInspector();
    return;
  }

  const thBtn = e.target.closest('[data-apply-theme]');
  if (thBtn) {
    const r = await fetch('/api/theme/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ themeId: thBtn.dataset.applyTheme })
    });
    st.config = await r.json();
    applyStudioTheme();
    renderLeftPane();
    showToast('Glass theme applied');
    return;
  }

  const wpBtn = e.target.closest('[data-apply-wp]');
  if (wpBtn) {
    const r = await fetch('/api/appearance', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wallpaper: wpBtn.dataset.applyWp })
    });
    st.config = await r.json();
    applyStudioTheme();
    showToast('Wallpaper updated');
    return;
  }

  const tplBtn = e.target.closest('[data-add-template]');
  if (tplBtn) {
    const r = await fetch('/api/pages/add-template', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ templateId: tplBtn.dataset.addTemplate })
    });
    const j = await r.json();
    if (j.config) {
      st.config = j.config;
      st.activePageIdx = st.config.pages.length - 1;
      renderPageTabs();
      renderEditorGrid();
      showToast(`Added page: ${j.page.title}`);
    }
    return;
  }

  const wBtn = e.target.closest('[data-add-widget]');
  if (wBtn) {
    const def = st.catalog.widgets.find(x => x.type === wBtn.dataset.addWidget);
    const page = st.config.pages[st.activePageIdx];
    if (!def || !page) return;
    const nw = {
      id: `w-${Date.now().toString(36)}`,
      type: def.type,
      x: 0,
      y: 0,
      w: def.defaultSize.w,
      h: def.defaultSize.h,
      options: {}
    };
    page.widgets.push(nw);
    st.selectedWidgetId = nw.id;
    await savePages();
  }
});

document.getElementById('btnOrientation').addEventListener('click', (e) => {
  st.orientation = st.orientation === 'landscape' ? 'portrait' : 'landscape';
  const bezel = document.getElementById('phoneBezel');
  bezel.className = `phone-bezel ${st.orientation}`;
  e.target.textContent = st.orientation === 'landscape' ? 'Landscape' : 'Portrait';
});

function bindStudioSlider(id, lblId, key, scale = 1, unit = 'px') {
  const inp = document.getElementById(id);
  inp.addEventListener('input', () => {
    const v = Number(inp.value);
    document.getElementById(lblId).textContent = `${v}${unit}`;
    st.config.appearance[key] = v * scale;
    applyStudioTheme();
  });
  inp.addEventListener('change', async () => {
    const r = await fetch('/api/appearance', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [key]: Number(inp.value) * scale })
    });
    st.config = await r.json();
  });
}
bindStudioSlider('stGlassBlur', 'stValGlassBlur', 'glassBlur', 1, 'px');
bindStudioSlider('stWpBlur', 'stValWpBlur', 'wallpaperBlur', 1, 'px');
bindStudioSlider('stWpDim', 'stValWpDim', 'wallpaperDim', 0.01, '%');
bindStudioSlider('stGlassOp', 'stValGlassOp', 'glassOpacity', 0.01, '%');
bindStudioSlider('stRadius', 'stValRadius', 'radius', 1, 'px');
bindStudioSlider('stGap', 'stValGap', 'gap', 1, 'px');
bindStudioSlider('stFontScale', 'stValFontScale', 'fontScale', 1, '%');

document.getElementById('wpUploadInput').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const r = await fetch('/api/wallpaper', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, dataUrl: reader.result })
    });
    const j = await r.json();
    if (j.config) {
      st.config = j.config;
      st.catalog.wallpapers = await (await fetch('/api/wallpapers')).json();
      applyStudioTheme();
      renderLeftPane();
      showToast('Wallpaper uploaded');
    }
  };
  reader.readAsDataURL(file);
});

document.getElementById('langSelect').addEventListener('change', async (e) => {
  const r = await fetch('/api/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ language: e.target.value })
  });
  st.config = await r.json();
  showToast(`Language: ${e.target.value.toUpperCase()}`);
});

document.getElementById('btnTestNotify').addEventListener('click', async () => {
  await fetch('/api/notify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source: 'Studio', title: 'Live Webhook Verified', body: 'Pushed to PhoneBox Glass inbox.' })
  });
  showToast('Test notification pushed');
});

document.getElementById('btnTestApproval').addEventListener('click', async () => {
  await fetch('/api/approvals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source: 'Claude Code', project: 'PhoneBox-Glass', tool: 'Bash', detail: 'npm run verify' })
  });
  showToast('AI Prompt sent to AI & Work page');
});

async function boot() {
  const [cat, cfg, pair] = await Promise.all([
    fetch('/api/catalog').then(r => r.json()),
    fetch('/api/config').then(r => r.json()),
    fetch('/api/pair').then(r => r.json())
  ]);
  st.catalog = cat;
  st.config = cfg;
  st.pairInfo = pair;

  document.getElementById('langSelect').innerHTML = cat.languages.map(l =>
    `<option value="${l.code}" ${l.code === cfg.language ? 'selected' : ''}>${l.name}</option>`
  ).join('');

  applyStudioTheme();
  renderPageTabs();
  renderEditorGrid();
  renderLeftPane();
  renderInspector();
}

boot();
