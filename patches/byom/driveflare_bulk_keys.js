/* ---------- Driveflare 9Router-Style Bulk API Key Adder ---------- */
const dfBulk = {
  mode: 'bulk', // 'single' | 'bulk'
  sourceProviderId: '',
  sourceModels: null,
  fetchedModels: [],
  filter: '',
  lockedMeta: null,   // { presetKey, name, baseUrl, api, auth, isCustomCreate }
};

function dfNormalizeBaseUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '').toLowerCase();
}

function dfBulkPresetMap() {
  const map = {};
  if (state.presets && typeof state.presets === 'object') {
    for (const [k, v] of Object.entries(state.presets)) {
      if (!v || v.auth === 'chatgpt-oauth' || v.api === 'kiro') continue;
      map[k] = v;
    }
  }
  if (!map.mistral) {
    map.mistral = { id: 'mistral', name: 'Mistral', api: 'openai-compatible', auth: 'bearer', baseUrl: 'https://api.mistral.ai/v1', defaultModels: [] };
  }
  if (!map.openai) {
    map.openai = { id: 'openai', name: 'OpenAI', api: 'openai-compatible', auth: 'bearer', baseUrl: 'https://api.openai.com/v1', defaultModels: [] };
  }
  if (!map.fireworks) {
    map.fireworks = { id: 'fireworks', name: 'Fireworks AI', api: 'openai-compatible', auth: 'bearer', baseUrl: 'https://api.fireworks.ai/inference/v1', defaultModels: [] };
  }
  return map;
}

function dfParseBulkLines(rawText, defaultPrefix, startIndex, autoPrefix) {
  const lines = String(rawText || '').split(/\r?\n/);
  const entries = [];
  const seenKeys = new Set();
  let dupes = 0;
  let autoIdx = Math.max(1, Number(startIndex) || 1);
  const pref = String(defaultPrefix || '').trim();
  const prefLow = pref.toLowerCase();

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const sep = line.lastIndexOf('|');
    let name = '';
    let key = '';
    if (sep >= 0) {
      name = line.slice(0, sep).trim();
      key = line.slice(sep + 1).trim();
    } else {
      key = line;
    }
    if (!key) continue;
    if (seenKeys.has(key)) {
      dupes++;
      continue;
    }
    seenKeys.add(key);
    if (!name) {
      name = (pref || 'Provider') + ' #' + autoIdx;
    } else if (autoPrefix && pref && !name.toLowerCase().startsWith(prefLow)) {
      name = pref + ' | ' + name;
    }
    autoIdx++;
    entries.push({ name, apiKey: key });
  }
  return { entries, dupes };
}

function dfFindExistingSameEndpoint(baseUrl) {
  const norm = dfNormalizeBaseUrl(baseUrl);
  if (!norm) return [];
  return (state.config?.providers || []).filter((p) => dfNormalizeBaseUrl(p.baseUrl) === norm);
}

function dfBulkSelectedMeta() {
  if (dfBulk.lockedMeta && !dfBulk.lockedMeta.isCustomCreate) {
    const lm = dfBulk.lockedMeta;
    return {
      kind: lm.presetKey || 'custom',
      preset: null,
      baseUrl: lm.baseUrl || '',
      api: lm.api || 'openai-compatible',
      auth: lm.auth || (lm.api === 'anthropic-messages' ? 'apiKey' : 'bearer'),
      baseId: lm.presetKey && lm.presetKey !== 'custom' ? lm.presetKey : (String(lm.name || 'custom').toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'custom'),
      baseName: lm.name || providerHost(lm.baseUrl) || 'Provider',
    };
  }
  const presets = dfBulkPresetMap();
  const sel = $('#df-bulk-preset');
  const kind = sel ? sel.value : 'mistral';
  const preset = presets[kind] || null;
  const urlInput = $('#df-bulk-url');
  const apiSel = $('#df-bulk-api');
  const customName = ($('#df-bulk-custom-name')?.value || '').trim();
  const baseUrl = (urlInput && urlInput.value.trim()) || (preset && preset.baseUrl) || '';
  const apiType = (apiSel && apiSel.value) || (preset && preset.api) || 'openai-compatible';
  const auth = (preset && preset.auth) || (apiType === 'anthropic-messages' ? 'apiKey' : 'bearer');
  const baseId = customName
    ? customName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom'
    : ((preset && preset.id) || (kind === 'custom' ? 'custom' : kind) || 'provider');
  const baseName = customName || (preset && preset.name) || providerHost(baseUrl) || 'Provider';
  return { kind, preset, baseUrl, api: apiType, auth, baseId, baseName };
}

function dfBulkPopulatePresets(selectedKind) {
  const sel = $('#df-bulk-preset');
  if (!sel) return;
  const presets = dfBulkPresetMap();
  const keys = Object.keys(presets).sort((a, b) => {
    const pri = ['mistral', 'fireworks', 'openai', 'anthropic', 'openrouter', 'deepseek', 'groq'];
    const ia = pri.indexOf(a);
    const ib = pri.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return String(presets[a].name || a).localeCompare(String(presets[b].name || b));
  });
  sel.innerHTML = keys.map((k) => {
    const p = presets[k];
    return '<option value="' + esc(k) + '">' + esc(p.name || k) + '</option>';
  }).join('') + '<option value="custom">' + esc(t('bulk.preset_custom')) + '</option>';
  if (selectedKind && (presets[selectedKind] || selectedKind === 'custom')) {
    sel.value = selectedKind;
  } else {
    sel.value = keys[0] || 'custom';
  }
}

function dfBulkApplyPresetSelection(keepModels) {
  const presets = dfBulkPresetMap();
  const sel = $('#df-bulk-preset');
  const kind = sel ? sel.value : 'mistral';
  const preset = presets[kind] || null;
  const urlEl = $('#df-bulk-url');
  const apiEl = $('#df-bulk-api');
  const modelsEl = $('#df-bulk-models');
  const titleEl = $('#df-bulk-title');

  if (preset) {
    if (urlEl) urlEl.value = preset.baseUrl || '';
    if (apiEl) apiEl.value = preset.api || 'openai-compatible';
  }
  if (titleEl) {
    titleEl.textContent = preset
      ? t('bulk.title_named', { name: preset.name || kind })
      : t('bulk.title');
  }

  if (!keepModels && modelsEl) {
    const curUrl = (urlEl && urlEl.value.trim()) || (preset && preset.baseUrl) || '';
    const same = dfFindExistingSameEndpoint(curUrl);
    const donor = same.find((p) => (p.models || []).length > 0);
    dfBulk.fetchedModels = [];
    dfBulk.filter = '';
    const pickerEl = $('#df-bulk-picker');
    if (pickerEl) pickerEl.classList?.toggle?.('hidden', true);
    if (donor) {
      dfBulk.sourceModels = donor.models;
      modelsEl.value = donor.models.map((m) => m.id).join(', ');
    } else if (preset && (preset.defaultModels || []).length > 0) {
      dfBulk.sourceModels = preset.defaultModels;
      modelsEl.value = preset.defaultModels.map((m) => m.id).join(', ');
    } else {
      dfBulk.sourceModels = null;
      modelsEl.value = '';
    }
  }
  dfBulkUpdateCounter();
}

function dfBulkSetMode(mode) {
  dfBulk.mode = mode === 'single' ? 'single' : 'bulk';
  dfAll('#df-bulk-mode .df-bulk-mode-btn').forEach((b) => {
    const on = b.dataset.dfBmode === dfBulk.mode;
    b.classList?.toggle?.('active', on);
    b.setAttribute?.('aria-pressed', on ? 'true' : 'false');
  });
  const singleBox = $('#df-bulk-single-pane');
  const bulkBox = $('#df-bulk-multi-pane');
  if (singleBox) singleBox.classList?.toggle?.('hidden', dfBulk.mode !== 'single');
  if (bulkBox) bulkBox.classList?.toggle?.('hidden', dfBulk.mode !== 'bulk');
  dfBulkUpdateCounter();
}

function dfBulkCollectEntries() {
  const meta = dfBulkSelectedMeta();
  const existingSame = dfFindExistingSameEndpoint(meta.baseUrl);
  const startIdx = existingSame.length + 1;
  const shouldPrefix = Boolean(meta.baseName && meta.baseName !== 'Provider');
  if (dfBulk.mode === 'single') {
    const key = ($('#df-bulk-single-key')?.value || '').trim();
    const rawName = ($('#df-bulk-single-name')?.value || '').trim();
    let name = rawName || (meta.baseName + ' #' + startIdx);
    if (rawName && shouldPrefix && !rawName.toLowerCase().startsWith(meta.baseName.toLowerCase())) {
      name = meta.baseName + ' | ' + rawName;
    }
    return { entries: key ? [{ name, apiKey: key }] : [], dupes: 0 };
  }
  return dfParseBulkLines($('#df-bulk-text')?.value || '', meta.baseName, startIdx, shouldPrefix);
}

function dfBulkUpdateCounter() {
  const { entries, dupes } = dfBulkCollectEntries();
  const meta = dfBulkSelectedMeta();
  const countEl = $('#df-bulk-count');
  if (countEl) {
    if (!entries.length) {
      countEl.textContent = t('bulk.count_zero');
      countEl.className = 'badge b-gray';
    } else {
      countEl.textContent = dupes > 0
        ? t('bulk.count_ready_dupes', { count: entries.length, n: dupes })
        : t('bulk.count_ready', { count: entries.length });
      countEl.className = 'badge b-ok';
    }
  }
  const submitBtn = $('#df-bulk-submit');
  if (submitBtn) {
    submitBtn.disabled = entries.length === 0 || !meta.baseUrl;
    submitBtn.textContent = entries.length > 0
      ? t('bulk.submit_count', { count: entries.length })
      : t('bulk.submit');
  }
}

function dfOpenBulkModal(sourceProviderId, initialMode) {
  if (!state.config) {
    toast(t('provider.offline_add'), 'err');
    return;
  }
  dfBulk.sourceProviderId = sourceProviderId || '';
  dfBulk.sourceModels = null;
  dfBulk.fetchedModels = [];
  dfBulk.filter = '';
  dfBulk.lockedMeta = null;
  const epGrid = $('#df-bulk-endpoint-grid');
  if (epGrid) epGrid.classList?.toggle?.('hidden', false);
  const cnField = $('#df-bulk-custom-name-field');
  if (cnField) cnField.classList?.toggle?.('hidden', true);
  const cnEl = $('#df-bulk-custom-name');
  if (cnEl) cnEl.value = '';
  const pickerEl = $('#df-bulk-picker');
  if (pickerEl) pickerEl.classList?.toggle?.('hidden', true);
  const filterEl = $('#df-bulk-model-filter');
  if (filterEl) filterEl.value = '';

  const presets = dfBulkPresetMap();
  const srcProv = sourceProviderId
    ? (state.config.providers || []).find((p) => p.id === sourceProviderId)
    : null;

  let chosenKind = 'mistral';
  if (srcProv) {
    const norm = dfNormalizeBaseUrl(srcProv.baseUrl);
    const matchKey = Object.keys(presets).find((k) => dfNormalizeBaseUrl(presets[k].baseUrl) === norm);
    chosenKind = matchKey || 'custom';
  } else {
    const topSel = $('#preset-select');
    const v = topSel ? topSel.value : '';
    if (v && presets[v]) chosenKind = v;
    else if (presets.mistral) chosenKind = 'mistral';
  }

  dfBulkPopulatePresets(chosenKind);
  if (srcProv) {
    const urlEl = $('#df-bulk-url');
    const apiEl = $('#df-bulk-api');
    const modelsEl = $('#df-bulk-models');
    const titleEl = $('#df-bulk-title');
    if (urlEl) urlEl.value = srcProv.baseUrl || '';
    if (apiEl) apiEl.value = srcProv.api || 'openai-compatible';
    dfBulk.sourceModels = (srcProv.models || []).slice();
    if (modelsEl) modelsEl.value = dfBulk.sourceModels.map((m) => m.id).join(', ');
    if (titleEl) {
      const cleanName = String(srcProv.name || srcProv.id).split('|')[0].trim() || srcProv.id;
      titleEl.textContent = t('bulk.title_named', { name: cleanName });
    }
  } else {
    dfBulkApplyPresetSelection(false);
  }

  const textEl = $('#df-bulk-text'); if (textEl) textEl.value = '';
  const skEl = $('#df-bulk-single-key'); if (skEl) skEl.value = '';
  const snEl = $('#df-bulk-single-name'); if (snEl) snEl.value = '';
  const hideEl = $('#df-bulk-hide-secondary'); if (hideEl) hideEl.checked = true;

  dfBulkSetMode(initialMode === 'single' ? 'single' : 'bulk');
  const scrim = $('#df-bulk-scrim');
  const modal = $('#df-bulk-modal');
  if (scrim) scrim.hidden = false;
  if (modal) modal.hidden = false;
  setTimeout(() => {
    const focusEl = dfBulk.mode === 'single' ? $('#df-bulk-single-key') : $('#df-bulk-text');
    focusEl?.focus?.();
  }, 40);
}

function dfOpenBulkModalForHub(opts) {
  if (!state.config) {
    toast(t('provider.offline_add'), 'err');
    return;
  }
  const o = opts || {};
  dfBulk.sourceProviderId = '';
  dfBulk.sourceModels = (o.sourceModels || []).slice();
  dfBulk.fetchedModels = [];
  dfBulk.filter = '';
  dfBulk.lockedMeta = o.lockEndpoint ? {
    presetKey: o.presetKey || 'custom',
    name: o.name || '',
    baseUrl: o.baseUrl || '',
    api: o.api || 'openai-compatible',
    auth: o.auth || (o.api === 'anthropic-messages' ? 'apiKey' : 'bearer'),
    isCustomCreate: false,
  } : (o.isCustomCreate ? { presetKey: 'custom', isCustomCreate: true } : null);

  dfBulkPopulatePresets(o.presetKey || 'custom');
  const epGrid = $('#df-bulk-endpoint-grid');
  if (epGrid) epGrid.classList?.toggle?.('hidden', Boolean(o.lockEndpoint));
  const cnField = $('#df-bulk-custom-name-field');
  if (cnField) cnField.classList?.toggle?.('hidden', !o.isCustomCreate);
  const cnEl = $('#df-bulk-custom-name'); if (cnEl) cnEl.value = o.isCustomCreate ? '' : (o.name || '');
  const urlEl = $('#df-bulk-url'); if (urlEl) urlEl.value = o.baseUrl || '';
  const apiEl = $('#df-bulk-api'); if (apiEl) apiEl.value = o.api || 'openai-compatible';
  const modelsEl = $('#df-bulk-models');
  if (modelsEl) modelsEl.value = (o.sourceModels || []).map((m) => m.id).join(', ');
  const titleEl = $('#df-bulk-title');
  if (titleEl) {
    if (o.isCustomCreate) {
      titleEl.textContent = o.api === 'anthropic-messages' ? t('hub.add_anthropic') : t('hub.add_openai');
    } else if (o.name) {
      titleEl.textContent = t('bulk.title_named', { name: o.name });
    } else {
      titleEl.textContent = t('bulk.title');
    }
  }
  const pickerEl = $('#df-bulk-picker'); if (pickerEl) pickerEl.classList?.toggle?.('hidden', true);
  const filterEl = $('#df-bulk-model-filter'); if (filterEl) filterEl.value = '';
  const textEl = $('#df-bulk-text'); if (textEl) textEl.value = '';
  const skEl = $('#df-bulk-single-key'); if (skEl) skEl.value = '';
  const snEl = $('#df-bulk-single-name'); if (snEl) snEl.value = '';
  const hideEl = $('#df-bulk-hide-secondary'); if (hideEl) hideEl.checked = true;

  dfBulkSetMode('bulk');
  const scrim = $('#df-bulk-scrim');
  const modal = $('#df-bulk-modal');
  if (scrim) scrim.hidden = false;
  if (modal) modal.hidden = false;
  setTimeout(() => {
    const focusEl = o.isCustomCreate ? $('#df-bulk-custom-name') : $('#df-bulk-text');
    focusEl?.focus?.();
  }, 40);
}

function dfCloseBulkModal() {
  const scrim = $('#df-bulk-scrim');
  const modal = $('#df-bulk-modal');
  if (scrim) scrim.hidden = true;
  if (modal) modal.hidden = true;
}

function dfBuildBulkModels(modelIdsText, sourceModels, apiType, hideFlag) {
  const ids = String(modelIdsText || '')
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!ids.length) return [];
  const donorById = new Map((sourceModels || []).map((m) => [m.id, m]));
  const aliases = new Set();
  const isReasoningApi = apiType === 'anthropic-messages' || apiType === 'openai-responses';

  return ids.map((mid) => {
    const donor = donorById.get(mid);
    const modelReasoning = donor && donor.reasoning !== undefined ? donor.reasoning !== false : isReasoningApi;
    const base = donor ? JSON.parse(JSON.stringify(donor)) : {};
    base.id = mid;
    base.name = base.name || mid;
    base.inputs = (base.inputs && base.inputs.length) ? base.inputs : ['text'];
    base.reasoning = modelReasoning;
    base.contextWindow = base.contextWindow || 200000;
    base.maxTokens = base.maxTokens || 32768;
    base.defaultMaxOut = base.defaultMaxOut || 16384;
    base.supportsTools = base.supportsTools !== false;
    if (!base.thinking) {
      base.thinking = {
        mode: modelReasoning ? 'anthropic-adaptive' : 'off',
        efforts: (donor && donor.reasoningEfforts && donor.reasoningEfforts.length) ? donor.reasoningEfforts : ['low', 'medium', 'high'],
        defaultLevel: (donor && donor.defaultEffort) || 'high',
      };
    }
    base.alias = typeof uniqueAlias === 'function' ? uniqueAlias(base.alias || mid, '', aliases) : mid;
    base.enabled = true;
    if (hideFlag) base.hidden = true;
    else delete base.hidden;
    return base;
  });
}

function dfSubmitBulkKeys() {
  if (!state.config) {
    toast(t('provider.offline_add'), 'err');
    return;
  }
  const meta = dfBulkSelectedMeta();
  if (!meta.baseUrl) {
    toast(t('bulk.err_url'), 'err');
    return;
  }
  const { entries } = dfBulkCollectEntries();
  if (!entries.length) {
    toast(t('bulk.err_empty'), 'err');
    return;
  }

  const hideSecondary = Boolean($('#df-bulk-hide-secondary')?.checked);
  const modelsText = $('#df-bulk-models')?.value || '';
  const existingSame = dfFindExistingSameEndpoint(meta.baseUrl);
  const hasVisiblePrimary = existingSame.some((p) => p.enabled && (p.models || []).some((m) => m.enabled && !m.hidden));

  const usedIds = new Set((state.config.providers || []).map((x) => String(x.id || '').toLowerCase()));
  const baseSlug = String(meta.baseId || 'provider').replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase() || 'provider';

  entries.forEach((entry, idx) => {
    let id = baseSlug;
    let suffix = 2;
    while (usedIds.has(id.toLowerCase())) {
      id = baseSlug + '-' + suffix++;
    }
    usedIds.add(id.toLowerCase());

    const shouldHide = hideSecondary && (hasVisiblePrimary || idx > 0);
    const models = dfBuildBulkModels(modelsText, dfBulk.sourceModels, meta.api, shouldHide);
    state.config.providers.push({
      id,
      name: entry.name,
      enabled: true,
      api: meta.api,
      baseUrl: meta.baseUrl,
      auth: meta.auth,
      apiKey: entry.apiKey,
      source: 'manual',
      models,
    });
  });

  dfCloseBulkModal();
  markDirty(true);
  renderProviders();
  rerenderRoutingFormPreservingDrafts();
  if (typeof renderDfConnectHub === 'function') renderDfConnectHub();
  toast(t('bulk.added_toast', { count: entries.length }), 'ok');
}

function dfBulkSelectedModelIds() {
  return String($('#df-bulk-models')?.value || '')
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function dfBulkSetSelectedModelIds(ids) {
  const el = $('#df-bulk-models');
  if (el) el.value = ids.join(', ');
  dfBulkRenderModelPicker();
}

function dfBulkFmtCtx(ctx) {
  const n = Number(ctx || 0);
  if (n >= 1000000) return (n / 1000000).toFixed(2).replace(/\.00$/, '') + 'M';
  if (n >= 1000) return Math.round(n / 1000) + 'K';
  return '';
}

function dfBulkRenderModelPicker() {
  const wrap = $('#df-bulk-picker');
  const listEl = $('#df-bulk-picker-list');
  const metaEl = $('#df-bulk-picker-count');
  if (!wrap || !listEl) return;
  const all = dfBulk.fetchedModels || [];
  if (!all.length) {
    wrap.classList?.toggle?.('hidden', true);
    return;
  }
  wrap.classList?.toggle?.('hidden', false);
  const selectedSet = new Set(dfBulkSelectedModelIds());
  const q = String(dfBulk.filter || '').trim().toLowerCase();
  const visible = all
    .filter((m) => !q || String(m.id || '').toLowerCase().includes(q) || String(m.name || '').toLowerCase().includes(q))
    .slice()
    .sort((a, b) => {
      const sa = selectedSet.has(a.id) ? 0 : 1;
      const sb = selectedSet.has(b.id) ? 0 : 1;
      if (sa !== sb) return sa - sb;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

  if (metaEl) {
    metaEl.textContent = t('bulk.picker_selected', { count: selectedSet.size, total: all.length });
  }
  if (!visible.length) {
    listEl.innerHTML = '<div class="mut" style="padding:4px 2px;">' + esc(t('bulk.picker_empty')) + '</div>';
    return;
  }
  listEl.innerHTML = visible.map((m) => {
    const on = selectedSet.has(m.id);
    const ctx = dfBulkFmtCtx(m.contextWindow);
    return '<button type="button" class="df-bulk-mchip' + (on ? ' selected' : '') + '" data-df-bmodel="' + esc(m.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
      '<span>' + (on ? '✓ ' : '+ ') + esc(m.id) + '</span>' +
      (ctx ? '<span class="mctx">' + esc(ctx) + '</span>' : '') +
    '</button>';
  }).join('');
}

async function dfBulkFetchModels() {
  const btn = $('#df-bulk-fetch');
  const meta = dfBulkSelectedMeta();
  if (!meta.baseUrl) {
    toast(t('bulk.err_url'), 'err');
    return;
  }
  const { entries } = dfBulkCollectEntries();
  const existingSame = dfFindExistingSameEndpoint(meta.baseUrl);
  const firstKey = entries.length ? entries[0].apiKey : '';
  const fallbackProv = existingSame[0] || null;
  if (!firstKey && !fallbackProv && meta.auth !== 'none') {
    toast(t('bulk.fetch_need_key'), 'err');
    return;
  }
  if (btn) {
    btn.disabled = true;
    btn.textContent = t('common.fetching');
  }
  try {
    const res = await api('/api/models', 'POST', {
      providerId: firstKey ? '' : (fallbackProv ? fallbackProv.id : ''),
      baseUrl: meta.baseUrl,
      api: meta.api,
      auth: meta.auth,
      apiKey: firstKey,
      accountId: fallbackProv?.accountId || '',
      customHeaders: fallbackProv?.customHeaders || {},
    });
    if (!res.ok) throw new Error(res.error || t('provider.discovery_failed'));
    const discovered = res.models || [];
    if (!discovered.length) {
      toast(t('provider.no_models_returned'), 'err');
      return;
    }
    dfBulk.fetchedModels = discovered;
    // Merge fetched full metadata into sourceModels so selected models preserve contextWindow/reasoning/tools
    const merged = new Map((dfBulk.sourceModels || []).map((m) => [m.id, m]));
    for (const m of discovered) merged.set(m.id, m);
    dfBulk.sourceModels = [...merged.values()];
    dfBulk.filter = '';
    const filterEl = $('#df-bulk-model-filter');
    if (filterEl) filterEl.value = '';
    dfBulkRenderModelPicker();
    toast(t('provider.discovered_count', { count: discovered.length }), 'ok');
  } catch (err) {
    toast(t('provider.fetch_failed', { error: err.message }), 'err');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = t('bulk.fetch_btn');
    }
  }
}

function initDfBulkKeys() {
  const openBtn = $('#btn-bulk-add');
  if (openBtn) openBtn.onclick = () => dfOpenBulkModal('', 'bulk');

  const scrim = $('#df-bulk-scrim');
  if (scrim) scrim.onclick = dfCloseBulkModal;
  const closeBtn = $('#df-bulk-close');
  if (closeBtn) closeBtn.onclick = dfCloseBulkModal;
  const cancelBtn = $('#df-bulk-cancel');
  if (cancelBtn) cancelBtn.onclick = dfCloseBulkModal;

  dfAll('#df-bulk-mode .df-bulk-mode-btn').forEach((b) => {
    b.onclick = () => dfBulkSetMode(b.dataset.dfBmode || 'bulk');
  });

  const presetSel = $('#df-bulk-preset');
  if (presetSel) presetSel.onchange = () => dfBulkApplyPresetSelection(false);

  const urlInput = $('#df-bulk-url');
  if (urlInput) urlInput.oninput = dfBulkUpdateCounter;
  const textEl = $('#df-bulk-text');
  if (textEl) textEl.oninput = dfBulkUpdateCounter;
  const singleKey = $('#df-bulk-single-key');
  if (singleKey) singleKey.oninput = dfBulkUpdateCounter;
  const modelsInput = $('#df-bulk-models');
  if (modelsInput) modelsInput.oninput = dfBulkRenderModelPicker;

  const fetchBtn = $('#df-bulk-fetch');
  if (fetchBtn) fetchBtn.onclick = dfBulkFetchModels;
  const filterInput = $('#df-bulk-model-filter');
  if (filterInput) {
    filterInput.oninput = (e) => {
      dfBulk.filter = e.target.value || '';
      dfBulkRenderModelPicker();
    };
  }
  const pickAllBtn = $('#df-bulk-pick-all');
  if (pickAllBtn) {
    pickAllBtn.onclick = () => {
      const q = String(dfBulk.filter || '').trim().toLowerCase();
      const set = new Set(dfBulkSelectedModelIds());
      for (const m of (dfBulk.fetchedModels || [])) {
        if (!q || String(m.id || '').toLowerCase().includes(q) || String(m.name || '').toLowerCase().includes(q)) {
          set.add(m.id);
        }
      }
      dfBulkSetSelectedModelIds([...set]);
    };
  }
  const pickClearBtn = $('#df-bulk-pick-clear');
  if (pickClearBtn) pickClearBtn.onclick = () => dfBulkSetSelectedModelIds([]);

  const pickerList = $('#df-bulk-picker-list');
  if (pickerList) {
    pickerList.onclick = (e) => {
      const chip = e.target && e.target.closest ? e.target.closest('[data-df-bmodel]') : null;
      if (!chip) return;
      const mid = chip.getAttribute('data-df-bmodel');
      if (!mid) return;
      const cur = dfBulkSelectedModelIds();
      const idx = cur.indexOf(mid);
      if (idx >= 0) cur.splice(idx, 1);
      else cur.push(mid);
      dfBulkSetSelectedModelIds(cur);
    };
  }

  const submitBtn = $('#df-bulk-submit');
  if (submitBtn) submitBtn.onclick = dfSubmitBulkKeys;

  const provList = $('#providers-list');
  if (provList && typeof provList.addEventListener === 'function') {
    provList.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.p-bulk') : null;
      if (!btn) return;
      const card = btn.closest('.prov-card');
      const pid = card ? card.dataset.id : '';
      if (pid) dfOpenBulkModal(pid, 'bulk');
    });
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', (e) => {
      const modal = $('#df-bulk-modal');
      if (e.key === 'Escape' && modal && !modal.hidden) dfCloseBulkModal();
    });
  }
}