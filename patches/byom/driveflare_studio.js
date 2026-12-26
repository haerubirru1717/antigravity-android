/* ---------- Driveflare Material 3 Appearance & Hue Controller ---------- */
const DF_HUE_KEY = 'byom_studio_hue';
const DF_HUES = ['230', '175', '330', '25', '285', '140'];

function dfAll(sel) {
  return (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function')
    ? Array.from(document.querySelectorAll(sel))
    : [];
}

function getStoredHue() {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(DF_HUE_KEY) : '';
    return DF_HUES.includes(v) ? v : '230';
  } catch {
    return '230';
  }
}

function updateDriveflareChromeMeta() {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const resolved = document.documentElement.dataset?.theme || 'dark';
  const h = Number(document.documentElement.dataset?.hue || '230');
  const meta = document.querySelector?.('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', resolved === 'dark' ? `hsl(${h} 15% 8%)` : `hsl(${h} 30% 98%)`);
  }
  const override = getThemeOverride();
  const modeVal = override || 'auto';
  dfAll('#df-theme-seg .seg-btn').forEach((b) => {
    const on = b.dataset?.dfTheme === modeVal;
    b.classList?.toggle('active', on);
    b.setAttribute?.('aria-pressed', on ? 'true' : 'false');
  });
}

function applyDriveflareHue(hue) {
  const safe = DF_HUES.includes(String(hue)) ? String(hue) : '230';
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.hue = safe;
  }
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(DF_HUE_KEY, safe);
  } catch {}
  dfAll('#df-hue-row .df-hue-btn').forEach((b) => {
    const on = b.dataset?.dfHue === safe;
    b.classList?.toggle('active', on);
    b.setAttribute?.('aria-pressed', on ? 'true' : 'false');
  });
  updateDriveflareChromeMeta();
}

function openDriveflareAppearance() {
  const sheet = $('#appearance-sheet');
  const scrim = $('#appearance-scrim');
  if (!sheet || !scrim) return;
  updateDriveflareChromeMeta();
  scrim.hidden = false;
  sheet.hidden = false;
}

function closeDriveflareAppearance() {
  const sheet = $('#appearance-sheet');
  const scrim = $('#appearance-scrim');
  if (sheet) sheet.hidden = true;
  if (scrim) scrim.hidden = true;
}

function initDriveflareAppearance() {
  applyDriveflareHue(getStoredHue());
  const themeBtn = $('#btn-theme');
  if (themeBtn) {
    themeBtn.onclick = () => {
      const sheet = $('#appearance-sheet');
      if (sheet && !sheet.hidden) closeDriveflareAppearance();
      else openDriveflareAppearance();
    };
  }
  const scrim = $('#appearance-scrim');
  if (scrim) scrim.onclick = closeDriveflareAppearance;
  const closeBtn = $('#btn-appearance-close');
  if (closeBtn) closeBtn.onclick = closeDriveflareAppearance;
  dfAll('#df-theme-seg .seg-btn').forEach((b) => {
    b.onclick = () => {
      const v = b.dataset?.dfTheme || 'auto';
      try {
        if (v === 'auto') localStorage.removeItem(THEME_KEY);
        else localStorage.setItem(THEME_KEY, v);
      } catch {}
      syncTheme();
      updateDriveflareChromeMeta();
    };
  });
  dfAll('#df-hue-row .df-hue-btn').forEach((b) => {
    b.onclick = () => applyDriveflareHue(b.dataset?.dfHue || '230');
  });
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeDriveflareAppearance();
    });
  }
}
