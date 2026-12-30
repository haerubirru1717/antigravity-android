/* ---------- Driveflare Material 3 Image Generation Studio (driveflare-image-gen-v1) ---------- */
const DF_IMAGE_GEN_SENTINEL = 'driveflare-image-gen-v1';
let dfImgAspectRatio = '1:1';
let dfImgObjectUrl = '';
let dfImgBusy = false;
let dfImgProvidersCache = null;

function dfImgNodes(sel) {
  if (typeof dfAll === 'function') return dfAll(sel);
  return (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function')
    ? Array.from(document.querySelectorAll(sel))
    : [];
}

function syncDfImageRoutingToForm(rt) {
  if (typeof document === 'undefined' || !rt) return;
  const provSel = $('#rt-img-provider');
  if (provSel) provSel.value = rt.imageProvider || 'auto';
  const fwSel = $('#rt-fw-img-model');
  if (fwSel) fwSel.value = rt.fireworksImageModel || 'flux-1-schnell-fp8';
  const fbChk = $('#rt-img-fallback');
  if (fbChk) fbChk.checked = rt.imageFallbackEnabled !== false;
}

function collectDfImageRoutingFromForm(rt) {
  if (typeof document === 'undefined' || !rt) return;
  const provSel = $('#rt-img-provider');
  if (provSel) rt.imageProvider = provSel.value || 'auto';
  const fwSel = $('#rt-fw-img-model');
  if (fwSel) rt.fireworksImageModel = fwSel.value || 'flux-1-schnell-fp8';
  const fbChk = $('#rt-img-fallback');
  if (fbChk) rt.imageFallbackEnabled = !!fbChk.checked;
}

function renderDfImageProviderPills(data) {
  if (typeof document === 'undefined') return;
  const host = $('#df-img-prov-pills');
  const badge = $('#df-img-ready-badge');
  if (!host) return;
  const list = Array.isArray(data?.providers) ? data.providers : [];
  let readyEngines = 0;
  const html = list.map((p) => {
    const isReady = !!p.ready;
    if (isReady) readyEngines++;
    const cnt = Number(p.accounts || 0);
    const sub = isReady
      ? (cnt > 1 ? `${cnt} ${t('imggen.accounts_unit')}` : t('imggen.ready_short'))
      : t('imggen.off_short');
    const editTag = p.supportsEdit ? ` · ${t('imggen.edit_tag')}` : '';
    return `<span class="df-img-pill${isReady ? ' ready' : ''}"><span class="df-img-pill-dot"></span><span>${esc(p.name || p.id)}</span><span class="mut mono">${esc(sub + editTag)}</span></span>`;
  }).join('');
  host.innerHTML = html;
  if (badge) {
    badge.textContent = readyEngines > 0
      ? t('imggen.badge_ready', { n: readyEngines })
      : t('imggen.badge_none');
    badge.className = 'badge ' + (readyEngines > 0 ? 'b-ok' : 'b-gray');
  }
}

async function refreshDfImageProviders() {
  if (typeof document === 'undefined' || typeof api !== 'function') return;
  try {
    const data = await api('/api/images/providers', 'GET');
    if (!data || !data.ok) return;
    dfImgProvidersCache = data;
    renderDfImageProviderPills(data);
  } catch {}
}

async function saveDfImageRoutingDirect() {
  if (typeof document === 'undefined' || !state.config || typeof saveConfig !== 'function') return;
  state.config.routing = state.config.routing || {};
  collectDfImageRoutingFromForm(state.config.routing);
  const btn = $('#df-img-save-btn');
  const statusEl = $('#df-img-cfg-status');
  if (btn) btn.disabled = true;
  if (statusEl) statusEl.textContent = t('imggen.saving');
  try {
    const ok = await saveConfig();
    if (!ok) {
      if (statusEl) statusEl.textContent = '';
      return;
    }
    syncDfImageRoutingToForm(state.config.routing || {});
    if (statusEl) statusEl.textContent = t('imggen.saved');
    refreshDfImageProviders();
  } catch (err) {
    if (statusEl) statusEl.textContent = (err && err.message) ? err.message : 'Error';
  } finally {
    if (btn) btn.disabled = false;
  }
}

function dfBase64ToObjectUrl(b64, mimeType) {
  const mime = mimeType || 'image/png';
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof atob === 'function') {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    if (dfImgObjectUrl && typeof URL.revokeObjectURL === 'function') {
      try { URL.revokeObjectURL(dfImgObjectUrl); } catch {}
    }
    dfImgObjectUrl = URL.createObjectURL(blob);
    return dfImgObjectUrl;
  }
  return `data:${mime};base64,${b64}`;
}

function dfExtForMime(mime) {
  const m = String(mime || '').toLowerCase();
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  if (m.includes('webp')) return 'webp';
  return 'png';
}

async function runDfImagePlayground() {
  if (typeof document === 'undefined' || dfImgBusy || typeof api !== 'function') return;
  const promptEl = $('#df-img-prompt');
  const provEl = $('#df-img-play-provider');
  const fwSel = $('#rt-fw-img-model');
  const fbChk = $('#rt-img-fallback');
  const btn = $('#df-img-gen-btn');
  const statusEl = $('#df-img-status');
  const errEl = $('#df-img-err');
  const resBox = $('#df-img-result');

  const prompt = String(promptEl?.value || '').trim();
  if (!prompt) {
    if (errEl) {
      errEl.textContent = t('imggen.err_empty_prompt');
      errEl.classList.remove('hidden');
    }
    if (promptEl && typeof promptEl.focus === 'function') promptEl.focus();
    return;
  }

  dfImgBusy = true;
  if (btn) btn.disabled = true;
  if (errEl) {
    errEl.textContent = '';
    errEl.classList.add('hidden');
  }
  const t0 = Date.now();
  if (statusEl) statusEl.textContent = t('imggen.generating');

  try {
    const reqBody = {
      prompt,
      provider: provEl?.value || 'auto',
      aspectRatio: dfImgAspectRatio || '1:1',
      fireworksModel: fwSel?.value || 'flux-1-schnell-fp8',
      fallbackEnabled: fbChk ? !!fbChk.checked : true,
    };
    const data = await api('/api/images/generate', 'POST', reqBody);
    if (!data?.ok || !data?.imageBase64) {
      throw new Error(data?.error || 'Empty image payload');
    }

    const objUrl = dfBase64ToObjectUrl(data.imageBase64, data.mimeType);
    const imgEl = $('#df-img-preview');
    if (imgEl) imgEl.src = objUrl;

    const dlEl = $('#df-img-download');
    if (dlEl) {
      const ext = dfExtForMime(data.mimeType);
      dlEl.href = objUrl;
      dlEl.download = `byom-${data.engine || 'image'}-${Date.now()}.${ext}`;
    }

    const metaHost = $('#df-img-meta');
    if (metaHost) {
      const kb = Math.max(1, Math.round(Number(data.bytes || 0) / 1024));
      const sec = ((Number(data.latencyMs || (Date.now() - t0))) / 1000).toFixed(2);
      const chips = [
        `<span class="badge b-ok">${esc(data.engine || '')} · ${esc(data.model || '')}</span>`,
        `<span class="badge b-gray mono">${esc(data.providerId || '')}</span>`,
        `<span class="badge b-gray mono">${sec}s · ${kb} KB</span>`,
      ];
      if (data.fallbackUsed) {
        chips.push(`<span class="badge b-warn">${esc(t('imggen.fallback_badge'))}</span>`);
      }
      metaHost.innerHTML = chips.join('');
    }
    const revEl = $('#df-img-revised');
    if (revEl) {
      if (data.revisedPrompt) {
        revEl.textContent = data.revisedPrompt;
        revEl.classList.remove('hidden');
      } else {
        revEl.textContent = '';
        revEl.classList.add('hidden');
      }
    }
    if (resBox) resBox.classList.remove('hidden');
    if (statusEl) statusEl.textContent = t('imggen.done_status');
  } catch (err) {
    if (errEl) {
      errEl.textContent = (err && err.message) ? err.message : 'Gagal membuat gambar.';
      errEl.classList.remove('hidden');
    }
    if (statusEl) statusEl.textContent = '';
  } finally {
    dfImgBusy = false;
    if (btn) btn.disabled = false;
  }
}

function initDfImageStudio() {
  if (typeof document === 'undefined') return;
  void DF_IMAGE_GEN_SENTINEL;

  dfImgNodes('#df-img-ratios .df-img-ratio-btn').forEach((btn) => {
    btn.onclick = () => {
      dfImgAspectRatio = btn.dataset?.ratio || '1:1';
      dfImgNodes('#df-img-ratios .df-img-ratio-btn').forEach((b) => {
        const on = (b.dataset?.ratio || '1:1') === dfImgAspectRatio;
        b.classList?.toggle('active', on);
        b.setAttribute?.('aria-pressed', on ? 'true' : 'false');
      });
    };
  });

  ['#rt-img-provider', '#rt-fw-img-model', '#rt-img-fallback'].forEach((sel) => {
    const el = $(sel);
    if (!el) return;
    el.addEventListener?.('change', () => {
      if (state.config) {
        state.config.routing = state.config.routing || {};
        collectDfImageRoutingFromForm(state.config.routing);
      }
      if (typeof markDirty === 'function') markDirty(true);
      const statusEl = $('#df-img-cfg-status');
      if (statusEl) statusEl.textContent = '';
    });
  });

  const saveBtn = $('#df-img-save-btn');
  if (saveBtn) saveBtn.onclick = () => saveDfImageRoutingDirect();

  const genBtn = $('#df-img-gen-btn');
  if (genBtn) genBtn.onclick = () => runDfImagePlayground();

  refreshDfImageProviders();
}
