/* ---------- Driveflare 9Router-Style Usage Dashboard + Scalable SVG Topology ---------- */
const DF_SERIES = ['var(--df-s1)', 'var(--df-s2)', 'var(--df-s3)', 'var(--df-s4)', 'var(--df-s5)'];
const dfUsage = {
  view: 'overview',
  period: 'all',
  provMode: 'tokens',
  modelMode: 'tokens',
  tableMode: 'tokens',
  sortField: 'requests',
  sortDir: -1,
  logFilter: 'all',
  logQuery: '',
};

const dfTopo = {
  sig: '',
  mode: 'group',      // 'group' | 'all'
  drillGroupId: '',   // group id when inspecting a single group's accounts
  fullscreen: false,
  groups: [],         // [{ id, name, badge, color, strategy, accounts: [{ id, providerId, accountId, name, sub, req, err, lat, hidden }] }]
  edges: [],          // [{ key, path, color }]
  cam: { x: 0, y: 0, scale: 1, w: 540, h: 400 },
  dragMoved: false,
  seenIds: new Set(),
  seeded: false,
  activeTimers: {},
  inFlightMap: new Map(), // reqId -> { providerId, accountId, modelId, modelRef, routeReason }
  inFlightLoop: null,
  lastInFlightCount: 0,
  replayIdx: 0,
  es: null,
  sseLive: false,
};

function dfProviderName(id) {
  const p = (state.config?.providers || []).find((x) => x.id === id);
  return (p && (p.name || p.id)) || id;
}

function dfShortLabel(str, maxLen) {
  const s = String(str || '');
  return s.length > maxLen ? s.slice(0, maxLen - 1) + '…' : s;
}

function dfInitials(name, id) {
  const clean = String(name || id || '?').replace(/[^a-zA-Z0-9\s-]/g, ' ').trim();
  const parts = clean.split(/[\s-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase() || 'AI';
}

function dfTopoDomKey(id) {
  return String(id || 'p').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function dfBezierV(x1, y1, x2, y2) {
  const my = Math.round((y1 + y2) / 2);
  return 'M ' + x1 + ' ' + y1 + ' C ' + x1 + ' ' + my + ', ' + x2 + ' ' + my + ', ' + x2 + ' ' + y2;
}

function dfBezierH(x1, y1, x2, y2) {
  const dx = Math.round(Math.abs(x2 - x1) * 0.5);
  return 'M ' + x1 + ' ' + y1 + ' C ' + (x1 + dx) + ' ' + y1 + ', ' + (x2 - dx) + ' ' + y2 + ', ' + x2 + ' ' + y2;
}

function dfBuildTopoGroups(sum) {
  const ov = state.overview || {};
  const statsByProv = new Map((sum.byProvider || []).map((p) => [p.providerId, p]));
  const statsByAcct = new Map((sum.byAccount || []).map((a) => [a.providerId + '::' + a.accountId, a]));
  const chatgptAccts = (ov.chatgptAccounts || []).filter((a) => !a.disabled);
  const poolStrat = state.config?.routing?.providerPoolStrategy || 'off';
  const stratLabel = poolStrat === 'round-robin'
    ? 'Round-robin'
    : (poolStrat === 'fill-first' ? 'Fill first' : t('insight.topo_direct'));

  const bucketMap = new Map();
  const seenProv = new Set();

  for (const p of (state.config?.providers || [])) {
    if (!p.enabled) continue;
    seenProv.add(p.id);
    const isOAuth = String(p.auth || '').toLowerCase() === 'chatgpt-oauth';
    const gKey = isOAuth
      ? 'oauth::chatgpt'
      : [String(p.api || '').toLowerCase(), String(p.auth || '').toLowerCase(), String(p.baseUrl || '').replace(/\/+$/, '').toLowerCase()].join('|');
    if (!bucketMap.has(gKey)) bucketMap.set(gKey, { key: gKey, isOAuth, providers: [] });
    bucketMap.get(gKey).providers.push(p);
  }

  for (const st of (sum.byProvider || [])) {
    if (seenProv.has(st.providerId) || Number(st.requests || 0) <= 0) continue;
    seenProv.add(st.providerId);
    const gKey = 'hist::' + st.providerId;
    bucketMap.set(gKey, { key: gKey, isOAuth: false, providers: [{ id: st.providerId, name: st.providerId, baseUrl: '', models: [] }] });
  }

  const groups = [];
  let gi = 0;
  for (const bucket of bucketMap.values()) {
    const color = DF_SERIES[gi % DF_SERIES.length];
    const first = bucket.providers[0];
    const gid = 'g_' + dfTopoDomKey(first.id);
    let rawName = String(first.name || first.id).split('|')[0].trim();
    if (!rawName || rawName.includes('@')) {
      const host = providerHost(first.baseUrl);
      const matchPreset = Object.values(state.presets || {}).find((pv) => pv && pv.baseUrl && String(pv.baseUrl).replace(/\/+$/, '').toLowerCase() === String(first.baseUrl || '').replace(/\/+$/, '').toLowerCase());
      rawName = (matchPreset && matchPreset.name) || host || first.id;
    }
    const accounts = [];

    if (bucket.isOAuth && chatgptAccts.length >= 2) {
      for (const a of chatgptAccts) {
        const st = statsByAcct.get(first.id + '::' + a.id);
        accounts.push({
          id: first.id + '::' + a.id,
          providerId: first.id,
          accountId: a.id,
          name: a.email || a.name || a.id,
          sub: a.plan || 'OAuth',
          req: Number(st?.requests || 0),
          err: Number(st?.errors || 0),
          lat: Number(st?.avgLatencyMs || 0),
          hidden: false,
        });
      }
    } else {
      for (const p of bucket.providers) {
        const st = statsByProv.get(p.id);
        const isHidden = (p.models || []).length > 0 && (p.models || []).every((m) => m.hidden);
        const host = providerHost(p.baseUrl);
        let acctName = String(p.name || p.id).trim();
        const pipe = acctName.indexOf('|');
        if (pipe > 0) {
          const right = acctName.slice(pipe + 1).trim();
          if (right) acctName = right;
        }
        accounts.push({
          id: p.id,
          providerId: p.id,
          accountId: '',
          name: acctName,
          sub: (isHidden ? t('model.badge_hidden') : (host || p.id)),
          req: Number(st?.requests || 0),
          err: Number(st?.errors || 0),
          lat: Number(st?.avgLatencyMs || 0),
          hidden: isHidden,
        });
      }
    }

    const gStrat = bucket.isOAuth
      ? (ov.chatgptPool?.strategy || 'OAuth Pool')
      : (accounts.length >= 2 ? stratLabel : t('insight.topo_direct'));

    groups.push({
      id: gid,
      name: rawName,
      badge: dfInitials(rawName, first.id),
      color,
      strategy: gStrat,
      accounts,
    });
    gi++;
  }
  return groups;
}

function dfTopoApplyCam() {
  const vp = $('#df-topo-vp');
  if (vp && typeof vp.setAttribute === 'function') {
    vp.setAttribute('transform', 'translate(' + dfTopo.cam.x.toFixed(1) + ',' + dfTopo.cam.y.toFixed(1) + ') scale(' + dfTopo.cam.scale.toFixed(3) + ')');
  }
  const pct = $('#df-topo-zoom-pct');
  if (pct) pct.textContent = Math.round(dfTopo.cam.scale * 100) + '%';
}

function dfTopoFitView() {
  if (typeof document === 'undefined') return;
  const stage = $('#df-topo-stage');
  let sw = 0, sh = 0;
  if (stage && typeof stage.getBoundingClientRect === 'function') {
    const rect = stage.getBoundingClientRect();
    sw = rect.width || 0;
    sh = rect.height || 0;
  }
  if (sw < 60) sw = typeof window !== 'undefined' ? Math.min(720, Math.max(310, (window.innerWidth || 380) - 48)) : 360;
  if (sh < 60) sh = dfTopo.fullscreen && typeof window !== 'undefined' ? Math.max(360, (window.innerHeight || 640) - 180) : 360;
  const pad = 18;
  const s = Math.min((sw - pad * 2) / Math.max(1, dfTopo.cam.w), (sh - pad * 2) / Math.max(1, dfTopo.cam.h), 1.15);
  dfTopo.cam.scale = Math.max(0.38, s);
  dfTopo.cam.x = (sw - dfTopo.cam.w * dfTopo.cam.scale) / 2;
  dfTopo.cam.y = (sh - dfTopo.cam.h * dfTopo.cam.scale) / 2;
  dfTopoApplyCam();
}

function dfTopoZoomBy(factor) {
  const stage = $('#df-topo-stage');
  let cx = 180, cy = 180;
  if (stage && typeof stage.getBoundingClientRect === 'function') {
    const r = stage.getBoundingClientRect();
    if (r.width > 40) { cx = r.width / 2; cy = r.height / 2; }
  }
  const next = Math.max(0.35, Math.min(2.4, dfTopo.cam.scale * factor));
  const ratio = next / dfTopo.cam.scale;
  dfTopo.cam.x = cx - (cx - dfTopo.cam.x) * ratio;
  dfTopo.cam.y = cy - (cy - dfTopo.cam.y) * ratio;
  dfTopo.cam.scale = next;
  dfTopoApplyCam();
}

function dfTopoSetBanner(color, titleText, metaText) {
  const dot = $('#df-topo-bdot');
  const txt = $('#df-topo-btext');
  const meta = $('#df-topo-bmeta');
  if (dot && color) dot.style.background = color;
  if (txt) txt.textContent = titleText;
  if (meta) meta.textContent = metaText;
}

function dfTopoSpawnOrb(pathEl, color, radius, opacity, durationMs) {
  const layer = $('#df-topo-pulses');
  if (!layer || !pathEl || typeof document.createElementNS !== 'function') return;
  if (typeof pathEl.getTotalLength !== 'function' || typeof pathEl.getPointAtLength !== 'function') return;
  let totalLen = 0;
  try { totalLen = pathEl.getTotalLength(); } catch { return; }
  if (!totalLen || totalLen < 2) return;

  const ns = 'http://www.w3.org/2000/svg';
  const c = document.createElementNS(ns, 'circle');
  c.setAttribute('r', String(radius));
  c.setAttribute('fill', color);
  c.setAttribute('filter', 'url(#df-orb-glow)');
  c.setAttribute('opacity', String(opacity));
  const p0 = pathEl.getPointAtLength(0);
  c.setAttribute('cx', p0.x.toFixed(1));
  c.setAttribute('cy', p0.y.toFixed(1));
  layer.appendChild(c);

  const start = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(() => fn(Date.now()), 16);

  function step(now) {
    const tNorm = Math.min(1, Math.max(0, (now - start) / durationMs));
    // Smooth cubic ease-in-out along the Bezier path
    const eased = tNorm < 0.5 ? 2 * tNorm * tNorm : 1 - Math.pow(-2 * tNorm + 2, 2) / 2;
    try {
      const pt = pathEl.getPointAtLength(eased * totalLen);
      c.setAttribute('cx', pt.x.toFixed(1));
      c.setAttribute('cy', pt.y.toFixed(1));
      if (tNorm > 0.85) c.setAttribute('opacity', String(opacity * ((1 - tNorm) / 0.15)));
    } catch {
      try { c.remove(); } catch {}
      return;
    }
    if (tNorm < 1) raf(step);
    else { try { c.remove(); } catch {} }
  }
  raf(step);
}

function dfTopoAnimateEdge(edgeKey, nodeKey, color, delayMs, durationMs, holdMs) {
  const edge = dfTopo.edges.find((e) => e.key === edgeKey);
  if (!edge) return;
  setTimeout(() => {
    const ea = $('#df-ea-' + edgeKey);
    const ed = $('#df-ed-' + edgeKey);
    const ng = $('#df-node-' + nodeKey);
    const nb = $('#df-nbox-' + nodeKey);
    const nd = $('#df-ndot-' + nodeKey);

    if (ea) { ea.setAttribute('stroke', color); ea.classList.add('on'); }
    if (ed) { ed.setAttribute('stroke', color); ed.classList.add('on'); }
    if (ng) ng.classList.add('is-active');
    if (nb) nb.style.stroke = color;
    if (nd) { nd.setAttribute('fill', color); nd.setAttribute('opacity', '1'); }

    const reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced && ea) {
      [0, 120, 240].forEach((dly, i) => {
        setTimeout(() => {
          const curPath = $('#df-ea-' + edgeKey);
          if (curPath) dfTopoSpawnOrb(curPath, color, i === 0 ? 5.5 : i === 1 ? 4 : 2.8, i === 0 ? 1 : 0.78, durationMs);
        }, dly);
      });
    }

    clearTimeout(dfTopo.activeTimers[edgeKey]);
    dfTopo.activeTimers[edgeKey] = setTimeout(() => {
      const ea2 = $('#df-ea-' + edgeKey);
      const ed2 = $('#df-ed-' + edgeKey);
      const ng2 = $('#df-node-' + nodeKey);
      const nb2 = $('#df-nbox-' + nodeKey);
      const nd2 = $('#df-ndot-' + nodeKey);
      if (ea2) ea2.classList.remove('on');
      if (ed2) ed2.classList.remove('on');
      if (ng2) ng2.classList.remove('is-active');
      if (nb2) nb2.style.stroke = '';
      if (nd2) { nd2.setAttribute('fill', edge.color); nd2.setAttribute('opacity', '0.55'); }
    }, holdMs || 2400);
  }, delayMs || 0);
}

function dfTopoFindTarget(providerId, accountId) {
  for (const g of dfTopo.groups) {
    if (accountId) {
      const exact = g.accounts.find((a) => a.providerId === providerId && a.accountId === accountId);
      if (exact) return { group: g, acct: exact };
    }
    const byProv = g.accounts.find((a) => a.providerId === providerId || a.id === providerId);
    if (byProv) return { group: g, acct: byProv };
  }
  return null;
}

function dfTopoPulse(providerId, ev) {
  if (typeof document === 'undefined') return;
  const hit = dfTopoFindTarget(providerId, ev && ev.accountId);
  if (!hit) return;
  const { group, acct } = hit;
  const isErr = !!(ev && (Number(ev.statusCode || 200) >= 400 || ev.error));
  const color = isErr ? 'var(--m-error)' : group.color;

  const hubRing = $('#df-topo-hub-pulse');
  if (hubRing && hubRing.classList) {
    hubRing.classList.remove('ring');
    void hubRing.offsetWidth;
    hubRing.classList.add('ring');
  }

  const gk = dfTopoDomKey(group.id);
  const ak = dfTopoDomKey(acct.id);

  if (dfTopo.mode === 'group' && !dfTopo.drillGroupId) {
    dfTopoAnimateEdge(gk, gk, color, 0, 720, ev && ev._inFlight ? 1400 : 2600);
  } else if (dfTopo.drillGroupId === group.id) {
    dfTopoAnimateEdge(ak, ak, color, 0, 660, ev && ev._inFlight ? 1400 : 2600);
  } else if (dfTopo.mode === 'all') {
    dfTopoAnimateEdge('t1_' + gk, 't1_' + gk, color, 0, 460, ev && ev._inFlight ? 1400 : 2600);
    dfTopoAnimateEdge('t2_' + ak, 't2_' + ak, color, 300, 520, ev && ev._inFlight ? 1400 : 2600);
  }

  if (ev) {
    const ref = ev.modelRef || ((acct.name || providerId) + '/' + (ev.modelId || ''));
    const parts = [ev.routeReason || 'direct'];
    if (ev._inFlight) {
      parts.push(t('insight.topo_streaming'));
    } else {
      if (Number(ev.statusCode || 0) > 0) parts.push(String(ev.statusCode));
      if (Number(ev.latencyMs || 0) > 0) parts.push(Number(ev.latencyMs) + 'ms');
      const inT = Number(ev.inputTokens || 0);
      const cT = Number(ev.cacheReadTokens || 0);
      if (cT > 0 && (inT + cT) > 0) parts.push('cache ' + Math.round((cT * 100) / (inT + cT)) + '%');
    }
    dfTopoSetBanner(color, ref, parts.join(' · '));
  }
}

function dfTopoSyncInFlightLoop() {
  const hasExplicit = dfTopo.inFlightMap.size > 0;
  const hasOverviewInFlight = Number(state.overview?.inFlight || 0) > 0;
  if (!hasExplicit && !hasOverviewInFlight) {
    if (dfTopo.inFlightLoop) {
      clearInterval(dfTopo.inFlightLoop);
      dfTopo.inFlightLoop = null;
    }
    return;
  }
  const tick = () => {
    if (dfTopo.inFlightMap.size > 0) {
      for (const item of dfTopo.inFlightMap.values()) {
        dfTopoPulse(item.providerId, { ...item, _inFlight: true });
      }
      return;
    }
    const cnt = Number(state.overview?.inFlight || 0);
    if (cnt <= 0) {
      if (dfTopo.inFlightLoop) { clearInterval(dfTopo.inFlightLoop); dfTopo.inFlightLoop = null; }
      return;
    }
    // Fallback for Build #5 gateway (no event: inflight yet): pulse latest active provider while streaming
    const latest = (state.overview?.summary?.recentRequests || [])[0];
    const fallbackProv = (latest && latest.providerId) || (dfTopo.groups[0]?.accounts[0]?.providerId);
    if (fallbackProv) {
      dfTopoPulse(fallbackProv, {
        providerId: fallbackProv,
        accountId: latest?.accountId || '',
        modelId: latest?.modelId || '',
        modelRef: latest?.modelRef || fallbackProv,
        routeReason: t('status.live_active', { count: cnt }),
        _inFlight: true,
      });
    }
  };
  if (!dfTopo.inFlightLoop) {
    tick();
    dfTopo.inFlightLoop = setInterval(tick, 950);
  }
}

function dfRenderTopology(sum, forceRebuild) {
  const stage = $('#df-topo-stage');
  if (!stage) return;
  const ov = state.overview || {};
  const groups = dfBuildTopoGroups(sum);
  dfTopo.groups = groups;
  const totalAccts = groups.reduce((n, g) => n + g.accounts.length, 0);

  if (dfTopo.drillGroupId && !groups.some((g) => g.id === dfTopo.drillGroupId)) {
    dfTopo.drillGroupId = '';
  }

  const sseBadge = $('#df-topo-sse');
  if (sseBadge) {
    sseBadge.textContent = dfTopo.sseLive ? t('insight.topo_live') : t('insight.topo_ready');
    sseBadge.className = 'badge ' + (dfTopo.sseLive ? 'b-ok' : 'b-gray');
  }
  const allBtn = $('#df-topo-mode-all');
  if (allBtn) allBtn.textContent = t('insight.topo_mode_all', { count: totalAccts });
  dfAll('#df-topo-mode-seg .seg-btn').forEach((b) => {
    const on = b.dataset.dfTmode === dfTopo.mode;
    b.classList.toggle('active', on);
    b.setAttribute?.('aria-pressed', on ? 'true' : 'false');
  });

  const crumbBar = $('#df-topo-crumb');
  const crumbTitle = $('#df-topo-crumb-title');
  const hint = $('#df-topo-hint');

  if (!groups.length) {
    dfTopo.sig = '';
    dfTopo.edges = [];
    if (crumbBar) crumbBar.classList?.toggle?.('hidden', true);
    const svg = $('#df-topo-svg');
    if (svg) svg.innerHTML = '';
    const empty = $('#df-topo-empty');
    if (empty) empty.classList?.toggle?.('hidden', false);
    dfTopoSetBanner('var(--m-outline)', t('insight.topo_idle'), '—');
    return;
  }
  const empty = $('#df-topo-empty');
  if (empty) empty.classList?.toggle?.('hidden', true);

  const sig = [
    dfTopo.mode,
    dfTopo.drillGroupId,
    groups.map((g) => g.id + ':' + g.name + ':' + g.accounts.map((a) => a.id + '=' + a.name).join(',')).join(';'),
  ].join('|');

  const ep = String(ov.endpoint || '127.0.0.1:24180').replace(/^https?:\/\//, '');

  if (forceRebuild || sig !== dfTopo.sig) {
    dfTopo.sig = sig;
    dfTopo.edges = [];
    let edgesSvg = '', hubSvg = '', nodesSvg = '';

    if (dfTopo.mode === 'group' && !dfTopo.drillGroupId) {
      if (crumbBar) crumbBar.classList?.toggle?.('hidden', true);
      if (hint) hint.textContent = t('insight.topo_hint_group');

      const n = groups.length;
      const nw = 216, nh = 68;
      if (n <= 4) {
        const W = n === 1 ? 360 : 530;
        const H = n <= 2 ? 270 : 406;
        dfTopo.cam.w = W; dfTopo.cam.h = H;
        const hub = n <= 2 ? { x: W / 2, y: 54, w: 168, h: 52 } : { x: W / 2, y: 203, w: 168, h: 52 };
        const pts = n === 1
          ? [{ x: W / 2, y: 200 }]
          : n === 2
            ? [{ x: 130, y: 204 }, { x: 400, y: 204 }]
            : n === 3
              ? [{ x: 130, y: 66 }, { x: 400, y: 66 }, { x: W / 2, y: 340 }]
              : [{ x: 130, y: 66 }, { x: 400, y: 66 }, { x: 130, y: 340 }, { x: 400, y: 340 }];

        hubSvg =
          '<rect class="df-hub-pulse" id="df-topo-hub-pulse" x="' + (hub.x - hub.w / 2) + '" y="' + (hub.y - hub.h / 2) + '" width="' + hub.w + '" height="' + hub.h + '" rx="26"></rect>' +
          '<rect class="df-hub-box" x="' + (hub.x - hub.w / 2) + '" y="' + (hub.y - hub.h / 2) + '" width="' + hub.w + '" height="' + hub.h + '" rx="26"></rect>' +
          '<text x="' + hub.x + '" y="' + (hub.y - 3) + '" text-anchor="middle" font-size="13.5" font-weight="700" fill="var(--m-on-primary-container)">BYOM Gateway</text>' +
          '<text x="' + hub.x + '" y="' + (hub.y + 14) + '" text-anchor="middle" font-size="11" fill="var(--m-on-primary-container)" opacity="0.82" class="mono">' + esc(dfShortLabel(ep, 20)) + '</text>';

        groups.forEach((g, i) => {
          const pt = pts[i];
          const gk = dfTopoDomKey(g.id);
          const isTop = pt.y < hub.y;
          const d = dfBezierV(hub.x, isTop ? hub.y - hub.h / 2 : hub.y + hub.h / 2, pt.x, isTop ? pt.y + nh / 2 : pt.y - nh / 2);
          dfTopo.edges.push({ key: gk, path: d, color: g.color });
          edgesSvg +=
            '<path class="df-edge-base" d="' + d + '"></path>' +
            '<path class="df-edge-active" id="df-ea-' + gk + '" d="' + d + '" stroke="' + g.color + '"></path>' +
            '<path class="df-edge-dash" id="df-ed-' + gk + '" d="' + d + '" stroke="' + g.color + '"></path>';

          const tot = g.accounts.reduce((s, a) => s + a.req, 0);
          const nx = pt.x - nw / 2, ny = pt.y - nh / 2;
          nodesSvg +=
            '<g class="df-node" id="df-node-' + gk + '" data-df-group="' + esc(g.id) + '">' +
              '<rect class="df-node-box" id="df-nbox-' + gk + '" x="' + nx + '" y="' + ny + '" width="' + nw + '" height="' + nh + '" rx="20"></rect>' +
              '<rect x="' + (nx + 12) + '" y="' + (ny + 14) + '" width="40" height="40" rx="13" fill="' + g.color + '" opacity="0.18"></rect>' +
              '<text x="' + (nx + 32) + '" y="' + (ny + 39) + '" text-anchor="middle" font-size="13" font-weight="700" fill="' + g.color + '">' + esc(g.badge) + '</text>' +
              '<text x="' + (nx + 62) + '" y="' + (ny + 29) + '" font-size="13.5" font-weight="700" fill="var(--m-on-surface)">' + esc(dfShortLabel(g.name, 14)) + '</text>' +
              '<text x="' + (nx + 62) + '" y="' + (ny + 48) + '" font-size="12" fill="var(--m-on-surface-variant)" id="df-nsub-' + gk + '">' + esc(t('insight.topo_group_sub', { count: g.accounts.length, reqs: fmt(tot) })) + '</text>' +
              (g.accounts.length >= 2
                ? '<rect x="' + (nx + nw - 44) + '" y="' + (ny + 10) + '" width="32" height="20" rx="10" fill="' + g.color + '" opacity="0.2"></rect>' +
                  '<text x="' + (nx + nw - 28) + '" y="' + (ny + 24) + '" text-anchor="middle" font-size="11" font-weight="700" fill="' + g.color + '">×' + g.accounts.length + '</text>'
                : '') +
              '<circle class="df-node-ping" cx="' + (nx + nw - 16) + '" cy="' + (ny + nh - 16) + '" r="4.5" fill="' + g.color + '"></circle>' +
              '<circle id="df-ndot-' + gk + '" cx="' + (nx + nw - 16) + '" cy="' + (ny + nh - 16) + '" r="4" fill="' + g.color + '" opacity="0.55"></circle>' +
            '</g>';
        });
      } else {
        // 5+ provider groups -> spacious horizontal tree
        const rowH = 84;
        const H = n * rowH + 40;
        const W = 560;
        dfTopo.cam.w = W; dfTopo.cam.h = H;
        const hub = { x: 106, y: H / 2, w: 164, h: 56 };
        hubSvg =
          '<rect class="df-hub-pulse" id="df-topo-hub-pulse" x="' + (hub.x - hub.w / 2) + '" y="' + (hub.y - hub.h / 2) + '" width="' + hub.w + '" height="' + hub.h + '" rx="28"></rect>' +
          '<rect class="df-hub-box" x="' + (hub.x - hub.w / 2) + '" y="' + (hub.y - hub.h / 2) + '" width="' + hub.w + '" height="' + hub.h + '" rx="28"></rect>' +
          '<text x="' + hub.x + '" y="' + (hub.y - 3) + '" text-anchor="middle" font-size="13.5" font-weight="700" fill="var(--m-on-primary-container)">BYOM Gateway</text>' +
          '<text x="' + hub.x + '" y="' + (hub.y + 14) + '" text-anchor="middle" font-size="11" fill="var(--m-on-primary-container)" opacity="0.82" class="mono">:24180</text>';
        groups.forEach((g, i) => {
          const gk = dfTopoDomKey(g.id);
          const px = 420, py = 54 + i * rowH;
          const d = dfBezierH(hub.x + hub.w / 2, hub.y, px - nw / 2, py);
          dfTopo.edges.push({ key: gk, path: d, color: g.color });
          edgesSvg +=
            '<path class="df-edge-base" d="' + d + '"></path>' +
            '<path class="df-edge-active" id="df-ea-' + gk + '" d="' + d + '" stroke="' + g.color + '"></path>' +
            '<path class="df-edge-dash" id="df-ed-' + gk + '" d="' + d + '" stroke="' + g.color + '"></path>';
          const tot = g.accounts.reduce((s, a) => s + a.req, 0);
          const nx = px - nw / 2, ny = py - nh / 2;
          nodesSvg +=
            '<g class="df-node" id="df-node-' + gk + '" data-df-group="' + esc(g.id) + '">' +
              '<rect class="df-node-box" id="df-nbox-' + gk + '" x="' + nx + '" y="' + ny + '" width="' + nw + '" height="' + nh + '" rx="20"></rect>' +
              '<rect x="' + (nx + 12) + '" y="' + (ny + 14) + '" width="40" height="40" rx="13" fill="' + g.color + '" opacity="0.18"></rect>' +
              '<text x="' + (nx + 32) + '" y="' + (ny + 39) + '" text-anchor="middle" font-size="13" font-weight="700" fill="' + g.color + '">' + esc(g.badge) + '</text>' +
              '<text x="' + (nx + 62) + '" y="' + (ny + 29) + '" font-size="13.5" font-weight="700" fill="var(--m-on-surface)">' + esc(dfShortLabel(g.name, 14)) + '</text>' +
              '<text x="' + (nx + 62) + '" y="' + (ny + 48) + '" font-size="12" fill="var(--m-on-surface-variant)" id="df-nsub-' + gk + '">' + esc(t('insight.topo_group_sub', { count: g.accounts.length, reqs: fmt(tot) })) + '</text>' +
              '<circle class="df-node-ping" cx="' + (nx + nw - 16) + '" cy="' + (ny + nh - 16) + '" r="4.5" fill="' + g.color + '"></circle>' +
              '<circle id="df-ndot-' + gk + '" cx="' + (nx + nw - 16) + '" cy="' + (ny + nh - 16) + '" r="4" fill="' + g.color + '" opacity="0.55"></circle>' +
            '</g>';
        });
      }
    } else if (dfTopo.drillGroupId) {
      // DRILLDOWN: Focused spacious horizontal tree for one provider group's accounts
      const g = groups.find((x) => x.id === dfTopo.drillGroupId) || groups[0];
      if (crumbBar) crumbBar.classList?.toggle?.('hidden', false);
      if (crumbTitle) crumbTitle.textContent = g.name + ' (' + g.accounts.length + ' · ' + g.strategy + ')';
      if (hint) hint.textContent = t('insight.topo_hint_pan');

      const rowH = 82;
      const H = Math.max(280, g.accounts.length * rowH + 44);
      const W = 560;
      dfTopo.cam.w = W; dfTopo.cam.h = H;
      const hub = { x: 112, y: H / 2, w: 168, h: 56 };
      const nw = 236, nh = 62;

      hubSvg =
        '<rect class="df-hub-pulse" id="df-topo-hub-pulse" x="' + (hub.x - hub.w / 2) + '" y="' + (hub.y - hub.h / 2) + '" width="' + hub.w + '" height="' + hub.h + '" rx="28"></rect>' +
        '<rect class="df-hub-box" x="' + (hub.x - hub.w / 2) + '" y="' + (hub.y - hub.h / 2) + '" width="' + hub.w + '" height="' + hub.h + '" rx="28"></rect>' +
        '<text x="' + hub.x + '" y="' + (hub.y - 3) + '" text-anchor="middle" font-size="13.5" font-weight="700" fill="var(--m-on-primary-container)">' + esc(dfShortLabel(g.name, 16)) + '</text>' +
        '<text x="' + hub.x + '" y="' + (hub.y + 14) + '" text-anchor="middle" font-size="11" fill="var(--m-on-primary-container)" opacity="0.82">' + esc(g.strategy) + '</text>';

      g.accounts.forEach((a, i) => {
        const ak = dfTopoDomKey(a.id);
        const px = 420, py = Math.round((H - (g.accounts.length - 1) * rowH) / 2 + i * rowH);
        const d = dfBezierH(hub.x + hub.w / 2, hub.y, px - nw / 2, py);
        dfTopo.edges.push({ key: ak, path: d, color: g.color });
        edgesSvg +=
          '<path class="df-edge-base" d="' + d + '"></path>' +
          '<path class="df-edge-active" id="df-ea-' + ak + '" d="' + d + '" stroke="' + g.color + '"></path>' +
          '<path class="df-edge-dash" id="df-ed-' + ak + '" d="' + d + '" stroke="' + g.color + '"></path>';

        const nx = px - nw / 2, ny = py - nh / 2;
        nodesSvg +=
          '<g class="df-node" id="df-node-' + ak + '" data-df-acct="' + esc(a.providerId) + '" data-df-aid="' + esc(a.accountId) + '">' +
            '<rect class="df-node-box" id="df-nbox-' + ak + '" x="' + nx + '" y="' + ny + '" width="' + nw + '" height="' + nh + '" rx="18"></rect>' +
            '<rect x="' + (nx + 12) + '" y="' + (ny + 12) + '" width="38" height="38" rx="12" fill="' + g.color + '" opacity="0.18"></rect>' +
            '<text x="' + (nx + 31) + '" y="' + (ny + 36) + '" text-anchor="middle" font-size="12.5" font-weight="700" fill="' + g.color + '">#' + (i + 1) + '</text>' +
            '<text x="' + (nx + 60) + '" y="' + (ny + 27) + '" font-size="13.5" font-weight="600" fill="var(--m-on-surface)">' + esc(dfShortLabel(a.name, 18)) + '</text>' +
            '<text x="' + (nx + 60) + '" y="' + (ny + 46) + '" font-size="11.5" fill="var(--m-on-surface-variant)" id="df-nsub-' + ak + '">' + esc(dfShortLabel(a.sub, 15)) + ' · ' + fmt(a.req) + ' ' + esc(t('usage.metric_req')) + '</text>' +
            '<circle class="df-node-ping" cx="' + (nx + nw - 15) + '" cy="' + (ny + 15) + '" r="4.5" fill="' + g.color + '"></circle>' +
            '<circle id="df-ndot-' + ak + '" cx="' + (nx + nw - 15) + '" cy="' + (ny + 15) + '" r="4" fill="' + g.color + '" opacity="0.55"></circle>' +
          '</g>';
      });
    } else {
      // ALL ACCOUNTS 2-TIER TREE: Gateway -> Groups -> Every Account (scales cleanly to 20+ accounts!)
      if (crumbBar) crumbBar.classList?.toggle?.('hidden', true);
      if (hint) hint.textContent = t('insight.topo_hint_pan');

      const rowH = 74;
      const H = Math.max(280, totalAccts * rowH + 60);
      const W = 790;
      dfTopo.cam.w = W; dfTopo.cam.h = H;

      const hub = { x: 96, y: H / 2, w: 152, h: 54 };
      const gx = 328, gw = 152, gh = 48;
      const ax = 634, aw = 228, ah = 58;

      hubSvg =
        '<rect class="df-hub-pulse" id="df-topo-hub-pulse" x="' + (hub.x - hub.w / 2) + '" y="' + (hub.y - hub.h / 2) + '" width="' + hub.w + '" height="' + hub.h + '" rx="27"></rect>' +
        '<rect class="df-hub-box" x="' + (hub.x - hub.w / 2) + '" y="' + (hub.y - hub.h / 2) + '" width="' + hub.w + '" height="' + hub.h + '" rx="27"></rect>' +
        '<text x="' + hub.x + '" y="' + (hub.y - 3) + '" text-anchor="middle" font-size="13.5" font-weight="700" fill="var(--m-on-primary-container)">BYOM Gateway</text>' +
        '<text x="' + hub.x + '" y="' + (hub.y + 14) + '" text-anchor="middle" font-size="11" fill="var(--m-on-primary-container)" opacity="0.82" class="mono">:24180</text>';

      let cursorY = Math.round((H - (totalAccts - 1) * rowH) / 2);
      groups.forEach((g) => {
        const gk = dfTopoDomKey(g.id);
        const startY = cursorY;
        const pts = g.accounts.map((a) => {
          const y = cursorY;
          cursorY += rowH;
          return { a, y };
        });
        const gy = Math.round((startY + (cursorY - rowH)) / 2);

        const d1 = dfBezierH(hub.x + hub.w / 2, hub.y, gx - gw / 2, gy);
        dfTopo.edges.push({ key: 't1_' + gk, path: d1, color: g.color });
        edgesSvg +=
          '<path class="df-edge-base" d="' + d1 + '"></path>' +
          '<path class="df-edge-active" id="df-ea-t1_' + gk + '" d="' + d1 + '" stroke="' + g.color + '"></path>' +
          '<path class="df-edge-dash" id="df-ed-t1_' + gk + '" d="' + d1 + '" stroke="' + g.color + '"></path>';

        nodesSvg +=
          '<g class="df-node" id="df-node-t1_' + gk + '" data-df-group="' + esc(g.id) + '">' +
            '<rect class="df-node-box" id="df-nbox-t1_' + gk + '" x="' + (gx - gw / 2) + '" y="' + (gy - gh / 2) + '" width="' + gw + '" height="' + gh + '" rx="16"></rect>' +
            '<text x="' + gx + '" y="' + (gy - 2) + '" text-anchor="middle" font-size="13" font-weight="700" fill="' + g.color + '">' + esc(dfShortLabel(g.name, 14)) + '</text>' +
            '<text x="' + gx + '" y="' + (gy + 14) + '" text-anchor="middle" font-size="11" fill="var(--m-on-surface-variant)">' + esc(g.strategy) + ' · ×' + g.accounts.length + '</text>' +
          '</g>';

        pts.forEach(({ a, y }, idx) => {
          const ak = dfTopoDomKey(a.id);
          const d2 = dfBezierH(gx + gw / 2, gy, ax - aw / 2, y);
          dfTopo.edges.push({ key: 't2_' + ak, path: d2, color: g.color });
          edgesSvg +=
            '<path class="df-edge-base" d="' + d2 + '"></path>' +
            '<path class="df-edge-active" id="df-ea-t2_' + ak + '" d="' + d2 + '" stroke="' + g.color + '"></path>' +
            '<path class="df-edge-dash" id="df-ed-t2_' + ak + '" d="' + d2 + '" stroke="' + g.color + '"></path>';

          const nx = ax - aw / 2, ny = y - ah / 2;
          nodesSvg +=
            '<g class="df-node" id="df-node-t2_' + ak + '" data-df-acct="' + esc(a.providerId) + '" data-df-aid="' + esc(a.accountId) + '">' +
              '<rect class="df-node-box" id="df-nbox-t2_' + ak + '" x="' + nx + '" y="' + ny + '" width="' + aw + '" height="' + ah + '" rx="16"></rect>' +
              '<rect x="' + (nx + 10) + '" y="' + (ny + 11) + '" width="36" height="36" rx="11" fill="' + g.color + '" opacity="0.18"></rect>' +
              '<text x="' + (nx + 28) + '" y="' + (ny + 33) + '" text-anchor="middle" font-size="12" font-weight="700" fill="' + g.color + '">#' + (idx + 1) + '</text>' +
              '<text x="' + (nx + 54) + '" y="' + (ny + 25) + '" font-size="13" font-weight="600" fill="var(--m-on-surface)">' + esc(dfShortLabel(a.name, 17)) + '</text>' +
              '<text x="' + (nx + 54) + '" y="' + (ny + 43) + '" font-size="11.5" fill="var(--m-on-surface-variant)" id="df-nsub-t2_' + ak + '">' + esc(dfShortLabel(a.sub, 14)) + ' · ' + fmt(a.req) + ' ' + esc(t('usage.metric_req')) + '</text>' +
              '<circle class="df-node-ping" cx="' + (nx + aw - 14) + '" cy="' + (ny + 14) + '" r="4.5" fill="' + g.color + '"></circle>' +
              '<circle id="df-ndot-t2_' + ak + '" cx="' + (nx + aw - 14) + '" cy="' + (ny + 14) + '" r="4" fill="' + g.color + '" opacity="0.55"></circle>' +
            '</g>';
        });
      });
    }

    const svg = $('#df-topo-svg');
    if (svg) {
      svg.innerHTML =
        '<defs><filter id="df-orb-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>' +
        '<g id="df-topo-vp">' +
          '<g>' + edgesSvg + '</g>' +
          '<g id="df-topo-pulses"></g>' +
          '<g>' + hubSvg + '</g>' +
          '<g>' + nodesSvg + '</g>' +
        '</g>';
    }
    dfTopoFitView();
  } else {
    // Update live counts in place without interrupting pan/zoom or orb animations
    for (const g of groups) {
      const gk = dfTopoDomKey(g.id);
      const tot = g.accounts.reduce((s, a) => s + a.req, 0);
      const gSub = $('#df-nsub-' + gk);
      if (gSub) gSub.textContent = t('insight.topo_group_sub', { count: g.accounts.length, reqs: fmt(tot) });
      for (const a of g.accounts) {
        const ak = dfTopoDomKey(a.id);
        const text = dfShortLabel(a.sub, 14) + ' · ' + fmt(a.req) + ' ' + t('usage.metric_req');
        const s1 = $('#df-nsub-' + ak); if (s1) s1.textContent = text;
        const s2 = $('#df-nsub-t2_' + ak); if (s2) s2.textContent = text;
      }
    }
  }

  // React to newly arrived requests in recentRequests (NOTE: backend returns newest-first at index 0!)
  const recent = sum.recentRequests || [];
  if (!dfTopo.seeded) {
    recent.forEach((r) => { if (r && r.id) dfTopo.seenIds.add(r.id); });
    dfTopo.seeded = true;
    const latest = recent[0];
    if (latest && latest.providerId) {
      const hit = dfTopoFindTarget(latest.providerId, latest.accountId);
      const ref = latest.modelRef || (latest.providerId + '/' + (latest.modelId || ''));
      const meta = (latest.routeReason || 'direct') + ' · ' + Number(latest.latencyMs || 0) + 'ms';
      dfTopoSetBanner(hit ? hit.group.color : 'var(--m-primary)', ref, meta);
    } else {
      dfTopoSetBanner('var(--m-primary)', t('insight.topo_idle'), groups.length + ' · ' + totalAccts);
    }
  } else {
    const fresh = [];
    for (const r of recent.slice(0, 6)) {
      if (r && r.id && !dfTopo.seenIds.has(r.id)) {
        dfTopo.seenIds.add(r.id);
        fresh.push(r);
      }
    }
    if (dfTopo.seenIds.size > 250) {
      dfTopo.seenIds = new Set(recent.slice(0, 100).map((r) => r && r.id).filter(Boolean));
    }
    fresh.reverse().forEach((r, idx) => {
      setTimeout(() => dfTopoPulse(r.providerId, r), idx * 280);
    });
  }
  dfTopoSyncInFlightLoop();
}

function dfConnectTopologySSE() {
  if (typeof EventSource === 'undefined' || dfTopo.es) return;
  try {
    const es = new EventSource('/api/v1/events');
    dfTopo.es = es;
    es.onopen = () => {
      dfTopo.sseLive = true;
      const b = $('#df-topo-sse');
      if (b) { b.textContent = t('insight.topo_live'); b.className = 'badge b-ok'; }
    };
    es.onerror = () => {
      dfTopo.sseLive = false;
      const b = $('#df-topo-sse');
      if (b) { b.textContent = t('insight.topo_ready'); b.className = 'badge b-gray'; }
    };
    es.addEventListener('inflight', (e) => {
      try {
        const ev = JSON.parse(e.data);
        if (!ev || !ev.id) return;
        if (ev.active) {
          dfTopo.inFlightMap.set(ev.id, ev);
          if (ev.providerId) dfTopoPulse(ev.providerId, { ...ev, _inFlight: true });
        } else {
          dfTopo.inFlightMap.delete(ev.id);
        }
        dfTopoSyncInFlightLoop();
      } catch {}
    });
    es.addEventListener('request', (e) => {
      try {
        const ev = JSON.parse(e.data);
        if (ev && ev.id) {
          dfTopo.inFlightMap.delete(ev.id);
          if (dfTopo.seenIds.has(ev.id)) return;
          dfTopo.seenIds.add(ev.id);
        }
        dfTopoSyncInFlightLoop();
        if (ev && ev.providerId) dfTopoPulse(ev.providerId, ev);
      } catch {}
    });
  } catch {}
}

function dfAggregateBuckets(buckets, maxCount) {
  const slice = (buckets || []).slice(-maxCount);
  let req = 0, err = 0, inTok = 0, outTok = 0, cacheTok = 0, cost = 0;
  for (const b of slice) {
    req += Number(b.requests || 0);
    err += Number(b.errors || 0);
    inTok += Number(b.inputTokens || 0);
    outTok += Number(b.outputTokens || 0);
    cacheTok += Number(b.cacheReadTokens || 0);
    cost += Number(b.estimatedCostUsd || 0);
  }
  const hit = (inTok + cacheTok) > 0 ? (cacheTok * 100) / (inTok + cacheTok) : 0;
  return { req, err, inTok, outTok, cacheTok, cost, hit };
}

function dfBarsHtml(rows, mode) {
  if (!rows.length) return '<div class="empty-state">' + esc(t('insight.empty')) + '</div>';
  const sorted = rows.slice().sort((a, b) => b[mode] - a[mode]).slice(0, 8);
  const max = Math.max(1, ...sorted.map((r) => r[mode]));
  return sorted.map((r, i) => {
    const pct = Math.max(4, Math.round((r[mode] / max) * 100));
    const val = mode === 'tokens'
      ? fmt(r.tokens) + ' ' + t('usage.metric_tok')
      : fmt(r.requests) + ' ' + t('usage.metric_req');
    return '<div class="df-bar-row">' +
      '<div class="df-bar-meta"><span class="df-bar-name" title="' + esc(r.name) + '">' + esc(r.name) + '</span>' +
      '<span class="df-bar-val mono">' + esc(val) + '</span></div>' +
      '<div class="track"><div class="fill" style="width:' + pct + '%;background:' + DF_SERIES[i % DF_SERIES.length] + '"></div></div>' +
      '</div>';
  }).join('');
}

function dfRenderPoolsCard(sum) {
  const host = $('#df-pool-card');
  if (!host) return;
  const provs = (state.config?.providers || []).filter((p) => p.enabled && p.auth !== 'chatgpt-oauth');
  const groups = new Map();
  for (const p of provs) {
    const key = [String(p.api || '').toLowerCase(), String(p.auth || '').toLowerCase(), String(p.baseUrl || '').replace(/\/+$/, '').toLowerCase()].join('|');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  const pooled = [...groups.values()].filter((g) => g.length >= 2);
  if (!pooled.length) {
    host.classList?.toggle?.('hidden', true);
    return;
  }
  host.classList?.toggle?.('hidden', false);
  const statsByProv = new Map((sum.byProvider || []).map((x) => [x.providerId, x]));
  const strat = state.config?.routing?.providerPoolStrategy || 'off';
  const sticky = state.config?.routing?.providerPoolStickyLimit || 3;
  const stratBadge = strat === 'round-robin'
    ? 'Round-robin · sticky ' + sticky
    : (strat === 'fill-first' ? 'Fill first' : t('routing.provider_pool_off'));

  host.innerHTML = pooled.map((g) => {
    const hostLabel = providerHost(g[0].baseUrl) || g[0].name || g[0].id;
    const totalReq = g.reduce((n, p) => n + Number(statsByProv.get(p.id)?.requests || 0), 0);
    const totalErr = g.reduce((n, p) => n + Number(statsByProv.get(p.id)?.errors || 0), 0);
    return '<div class="df-pool-group">' +
      '<div class="ch" style="margin-bottom:4px;">' +
        '<span class="ch-title"><span class="usage-prov-dot ok"></span>' + esc(hostLabel) + ' <span class="badge b-primary">' + esc(stratBadge) + '</span></span>' +
        '<span class="mut mono">' + fmt(totalReq) + ' ' + esc(t('usage.metric_req')) + ' · ' + totalErr + ' err</span>' +
      '</div>' +
      '<div class="df-pool-subgrid">' +
        g.map((p, idx) => {
          const st = statsByProv.get(p.id);
          const req = Number(st?.requests || 0);
          const pct = totalReq > 0 ? Math.round((req * 100) / totalReq) : 0;
          const hiddenTag = (p.models || []).every((m) => m.hidden) ? ' · ' + t('model.badge_hidden') : '';
          return '<div>' +
            '<div class="df-bar-meta" style="font-size:12px;">' +
              '<span class="df-bar-name">' + esc((p.name || p.id) + hiddenTag) + '</span>' +
              '<span class="df-bar-val mono">' + fmt(req) + ' · ' + pct + '%</span>' +
            '</div>' +
            '<div class="track"><div class="fill" style="width:' + Math.max(totalReq > 0 ? 4 : 0, pct) + '%;background:' + DF_SERIES[idx % DF_SERIES.length] + '"></div></div>' +
          '</div>';
        }).join('') +
      '</div>' +
    '</div>';
  }).join('');
}

function dfTableCols() {
  if (dfUsage.tableMode === 'cost') {
    return [
      ['name', t('usage.table_model'), false],
      ['requests', t('insight.col_req'), true],
      ['cost', t('insight.col_cost'), true],
      ['hit', t('insight.col_hit'), true],
      ['lat', t('usage.table_latency'), true],
    ];
  }
  return [
    ['name', t('usage.table_model'), false],
    ['requests', t('insight.col_req'), true],
    ['inTok', t('insight.col_in'), true],
    ['cacheTok', t('usage.table_cache'), true],
    ['outTok', t('insight.col_out'), true],
    ['lat', t('usage.table_latency'), true],
  ];
}

function dfRenderLogsView(sum) {
  const host = $('#df-usage-logs-list');
  if (!host) return;
  // Backend already returns recentRequests newest-first at index 0
  const recent = (sum.recentRequests || []).slice();
  const q = dfUsage.logQuery.trim().toLowerCase();
  const list = recent.filter((r) => {
    if (dfUsage.logFilter === 'pool' && !String(r.routeReason || '').includes('pool')) return false;
    if (dfUsage.logFilter === 'cached' && Number(r.cacheReadTokens || 0) <= 0) return false;
    if (dfUsage.logFilter === 'err' && Number(r.statusCode || 200) < 400 && !r.error) return false;
    if (q) {
      const hay = [r.providerId, r.modelId, r.modelRef, r.routeReason, r.statusCode, r.error].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }).slice(0, 60);

  if (!list.length) {
    host.innerHTML = '<div class="empty-state">' + esc(t('routing.feed_empty')) + '</div>';
    return;
  }
  host.innerHTML = list.map((r) => {
    const ok = Number(r.statusCode || 200) < 400 && !r.error;
    const inT = Number(r.inputTokens || 0);
    const cacheT = Number(r.cacheReadTokens || 0);
    const outT = Number(r.outputTokens || 0);
    const hit = (inT + cacheT) > 0 ? Math.round((cacheT * 100) / (inT + cacheT)) : 0;
    const ref = r.modelRef || ((r.providerId || '') + '/' + (r.modelId || ''));
    return '<div class="df-log-row" onclick="this.classList.toggle(\'open\')">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
        '<span class="mono" style="font-size:13px;font-weight:600;overflow-wrap:anywhere;">' + esc(ref) + '</span>' +
        '<span class="badge ' + (ok ? 'b-ok' : 'b-err') + '">' + esc(String(r.statusCode || 200)) + ' · ' + Number(r.latencyMs || 0) + 'ms</span>' +
      '</div>' +
      '<div class="mut" style="margin-top:4px;">' +
        esc(r.routeReason || 'direct') + (cacheT > 0 ? ' · cached ' + hit + '%' : '') +
      '</div>' +
      '<div class="df-log-detail">' +
        '<div><div class="mut">' + esc(t('insight.col_in')) + ' / ' + esc(t('usage.table_cache')) + '</div><div class="mono">' + fmt(inT) + ' / ' + fmt(cacheT) + '</div></div>' +
        '<div><div class="mut">' + esc(t('insight.col_out')) + '</div><div class="mono">' + fmt(outT) + '</div></div>' +
      '</div>' +
    '</div>';
  }).join('');
}

function dfApplyUsageViewVisibility() {
  const isLogs = dfUsage.view === 'logs';
  const overviewEl = $('#df-usage-overview');
  const logsEl = $('#df-usage-logs');
  if (overviewEl) overviewEl.classList.toggle('hidden', isLogs);
  if (logsEl) logsEl.classList.toggle('hidden', !isLogs);
  ['usage-providers', 'chart-wrap'].forEach((id) => {
    const el = $('#' + id);
    if (!el) return;
    const card = id === 'chart-wrap' ? el.closest?.('.card') : el;
    if (card) card.classList.toggle('df-usage-logs-hidden', isLogs);
  });
  const provHead = $('#usage-prov-summary')?.closest?.('.usage-section-head');
  if (provHead) provHead.classList.toggle('df-usage-logs-hidden', isLogs);
  const ctxCard = $('#ctx-bar')?.closest?.('.card');
  if (ctxCard) ctxCard.classList.toggle('df-usage-logs-hidden', isLogs);
}

function renderDfUsageInsights() {
  if (typeof document === 'undefined') return;
  const sum = (state.overview && state.overview.summary) || {};
  const sav = sum.savings || {};

  let kpi;
  if (dfUsage.period === '24h') kpi = dfAggregateBuckets(sum.hourly, 24);
  else if (dfUsage.period === '7d') kpi = dfAggregateBuckets(sum.daily, 7);
  else if (dfUsage.period === '14d') kpi = dfAggregateBuckets(sum.daily, 14);
  else {
    kpi = {
      req: Number(sum.totalRequests || 0),
      err: Number(sum.totalErrors || 0),
      inTok: Number(sum.totalInputTokens || 0),
      outTok: Number(sum.totalOutputTokens || 0),
      cacheTok: Number(sum.totalCacheReadTokens || 0),
      cost: Number(sum.estimatedCostUsd || 0),
      hit: Number(sum.overallCacheHitPct || 0),
    };
  }

  const setTxt = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  setTxt('#df-kpi-req', fmt(kpi.req));
  setTxt('#df-kpi-err', t('usage.errors_pct', { count: kpi.err, pct: kpi.req > 0 ? ((kpi.err * 100) / kpi.req).toFixed(1) : '0.0' }));
  setTxt('#df-tok-in', fmt(kpi.inTok));
  setTxt('#df-tok-cache', fmt(kpi.cacheTok));
  setTxt('#df-tok-cache-sub', t('insight.tok_cached_sub', { pct: kpi.hit.toFixed(0) }));
  setTxt('#df-tok-out', fmt(kpi.outTok));
  const estStr = '$' + kpi.cost.toFixed(kpi.cost > 0 && kpi.cost < 0.01 ? 4 : 2);
  setTxt('#df-kpi-cost', estStr);
  setTxt('#df-kpi-saved', t('usage.cache_saved', { amount: Number(sav.cacheSavedUsd || 0).toFixed(2) }));

  const logTabCnt = $('#df-log-cnt');
  if (logTabCnt) {
    const n = (sum.recentRequests || []).length;
    logTabCnt.textContent = n > 0 ? '(' + n + ')' : '';
  }

  dfRenderTopology(sum, false);
  dfRenderPoolsCard(sum);

  const provRows = (sum.byProvider || [])
    .filter((p) => Number(p.requests) > 0)
    .map((p) => ({
      name: dfProviderName(p.providerId),
      requests: Number(p.requests || 0),
      tokens: Number(p.inputTokens || 0) + Number(p.outputTokens || 0),
    }));
  const modelRows = (sum.byModel || [])
    .filter((m) => Number(m.requests) > 0)
    .map((m) => ({
      name: m.modelRef || (m.providerId + '/' + m.modelId),
      prov: dfProviderName(m.providerId),
      requests: Number(m.requests || 0),
      inTok: Number(m.inputTokens || 0),
      cacheTok: Number(m.cacheReadTokens || 0),
      outTok: Number(m.outputTokens || 0),
      tokens: Number(m.inputTokens || 0) + Number(m.outputTokens || 0),
      cost: Number(m.estimatedCostUsd || 0),
      hit: Number(m.cacheHitRatePct || 0),
      lat: Number(m.avgLatencyMs || 0),
    }));

  const provHost = $('#df-prov-bars');
  if (provHost) provHost.innerHTML = dfBarsHtml(provRows, dfUsage.provMode);
  const modelHost = $('#df-model-bars');
  if (modelHost) modelHost.innerHTML = dfBarsHtml(modelRows, dfUsage.modelMode);

  const cols = dfTableCols();
  if (!cols.some((c) => c[0] === dfUsage.sortField)) dfUsage.sortField = 'requests';
  const head = $('#df-tbl-head');
  if (head) {
    head.innerHTML = cols.map((c) => {
      const on = dfUsage.sortField === c[0];
      const arrow = on ? (dfUsage.sortDir > 0 ? '↑' : '↓') : '↕';
      return '<th class="' + (c[2] ? 'num' : '') + '"><button type="button" class="df-th" data-df-sort="' + c[0] + '">' +
        esc(c[1]) + '<span class="df-sort' + (on ? ' on' : '') + '">' + arrow + '</span></button></th>';
    }).join('');
  }
  const body = $('#df-tbl-body');
  if (body) {
    const sorted = modelRows.slice().sort((a, b) => {
      const av = a[dfUsage.sortField];
      const bv = b[dfUsage.sortField];
      return (typeof av === 'string' ? av.localeCompare(bv) : av - bv) * dfUsage.sortDir;
    });
    body.innerHTML = sorted.length ? sorted.map((m) => {
      const first = '<td><div class="df-cell-name">' + esc(m.name) + '</div><div class="df-cell-sub">' + esc(m.prov) + '</div></td>';
      if (dfUsage.tableMode === 'cost') {
        return '<tr>' + first +
          '<td class="num mono">' + fmt(m.requests) + '</td>' +
          '<td class="num mono">$' + m.cost.toFixed(m.cost > 0 && m.cost < 0.01 ? 4 : 2) + '</td>' +
          '<td class="num mono">' + m.hit.toFixed(0) + '%</td>' +
          '<td class="num mono">' + m.lat + 'ms</td></tr>';
      }
      return '<tr>' + first +
        '<td class="num mono">' + fmt(m.requests) + '</td>' +
        '<td class="num mono">' + fmt(m.inTok) + '</td>' +
        '<td class="num mono df-ok">' + fmt(m.cacheTok) + '</td>' +
        '<td class="num mono">' + fmt(m.outTok) + '</td>' +
        '<td class="num mono">' + m.lat + 'ms</td></tr>';
    }).join('') : '<tr><td colspan="6"><div class="empty-state">' + esc(t('insight.empty')) + '</div></td></tr>';
  }

  dfRenderLogsView(sum);
  dfApplyUsageViewVisibility();

  dfAll('#df-insights [data-df-mode]').forEach((b) => {
    const on = dfUsage[b.dataset.dfTarget + 'Mode'] === b.dataset.dfMode;
    b.classList.toggle('active', on);
    b.setAttribute?.('aria-pressed', on ? 'true' : 'false');
  });
  dfAll('#df-period-row .df-chip').forEach((c) => c.classList.toggle('active', c.dataset.dfPeriod === dfUsage.period));
  dfAll('#df-usage-tabs .df-usage-tab').forEach((b) => {
    const on = b.dataset.dfView === dfUsage.view;
    b.classList.toggle('active', on);
    b.setAttribute?.('aria-pressed', on ? 'true' : 'false');
  });
  dfAll('#df-log-chips .df-chip').forEach((c) => c.classList.toggle('active', c.dataset.dfLogf === dfUsage.logFilter));
}

function dfBindTopoPanZoom() {
  const stage = $('#df-topo-stage');
  if (!stage || typeof stage.addEventListener !== 'function') return;
  const ptrs = new Map();
  let dragStart = null;
  let downPos = null;
  let lastDist = null;

  stage.addEventListener('pointerdown', (e) => {
    if (e.target && e.target.closest && e.target.closest('.df-topo-hud')) return;
    if (typeof stage.setPointerCapture === 'function') {
      try { stage.setPointerCapture(e.pointerId); } catch {}
    }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dfTopo.dragMoved = false;
    if (ptrs.size === 1) {
      downPos = { x: e.clientX, y: e.clientY };
      dragStart = { x: e.clientX - dfTopo.cam.x, y: e.clientY - dfTopo.cam.y };
    } else {
      lastDist = null;
    }
  });

  stage.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1 && dragStart) {
      if (downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) {
        dfTopo.dragMoved = true;
      }
      if (dfTopo.dragMoved) {
        dfTopo.cam.x = e.clientX - dragStart.x;
        dfTopo.cam.y = e.clientY - dragStart.y;
        dfTopoApplyCam();
      }
    } else if (ptrs.size === 2) {
      dfTopo.dragMoved = true;
      const [p1, p2] = [...ptrs.values()];
      const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      if (lastDist && dist > 10) dfTopoZoomBy(dist / lastDist);
      lastDist = dist;
    }
  });

  const endPtr = (e) => {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) lastDist = null;
    if (ptrs.size === 0) { dragStart = null; downPos = null; }
  };
  stage.addEventListener('pointerup', endPtr);
  stage.addEventListener('pointercancel', endPtr);
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    dfTopoZoomBy(e.deltaY < 0 ? 1.12 : 0.89);
  }, { passive: false });
}

function dfToggleTopoFullscreen() {
  const card = $('#df-topo-card');
  if (!card) return;
  dfTopo.fullscreen = !dfTopo.fullscreen;
  card.classList.toggle('is-fs', dfTopo.fullscreen);
  setTimeout(dfTopoFitView, 40);
}

function initDfUsageInsights() {
  dfConnectTopologySSE();
  dfBindTopoPanZoom();

  dfAll('#df-usage-tabs .df-usage-tab').forEach((b) => {
    b.onclick = () => {
      dfUsage.view = b.dataset.dfView || 'overview';
      renderDfUsageInsights();
      if (dfUsage.view === 'overview') setTimeout(dfTopoFitView, 30);
    };
  });
  dfAll('#df-period-row .df-chip').forEach((c) => {
    c.onclick = () => {
      dfUsage.period = c.dataset.dfPeriod || 'all';
      state.chartRange = dfUsage.period === '24h' ? 'hourly' : 'daily';
      dfAll('#chart-range .seg-btn').forEach((x) => x.classList.toggle('active', x.dataset.range === state.chartRange));
      renderUsage();
    };
  });
  dfAll('#df-insights [data-df-mode]').forEach((b) => {
    b.onclick = () => {
      dfUsage[b.dataset.dfTarget + 'Mode'] = b.dataset.dfMode;
      renderDfUsageInsights();
    };
  });
  dfAll('#df-topo-mode-seg .seg-btn').forEach((b) => {
    b.onclick = () => {
      dfTopo.mode = b.dataset.dfTmode || 'group';
      dfTopo.drillGroupId = '';
      dfRenderTopology((state.overview && state.overview.summary) || {}, true);
    };
  });
  const backBtn = $('#df-topo-back');
  if (backBtn) {
    backBtn.onclick = () => {
      dfTopo.drillGroupId = '';
      dfRenderTopology((state.overview && state.overview.summary) || {}, true);
    };
  }
  const zIn = $('#df-topo-zoom-in'); if (zIn) zIn.onclick = () => dfTopoZoomBy(1.22);
  const zOut = $('#df-topo-zoom-out'); if (zOut) zOut.onclick = () => dfTopoZoomBy(0.82);
  const zFit = $('#df-topo-zoom-pct'); if (zFit) zFit.onclick = () => dfTopoFitView();
  const fsBtn = $('#df-topo-fs'); if (fsBtn) fsBtn.onclick = dfToggleTopoFullscreen;
  const fsBtn2 = $('#df-topo-fs-hud'); if (fsBtn2) fsBtn2.onclick = dfToggleTopoFullscreen;

  const usageTabBtn = $('#tabbtn-usage');
  if (usageTabBtn && typeof usageTabBtn.addEventListener === 'function') {
    usageTabBtn.addEventListener('click', () => setTimeout(dfTopoFitView, 40));
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', () => setTimeout(dfTopoFitView, 60));
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && dfTopo.fullscreen) dfToggleTopoFullscreen();
    });
  }

  dfAll('#df-log-chips .df-chip').forEach((c) => {
    c.onclick = () => {
      dfUsage.logFilter = c.dataset.dfLogf || 'all';
      renderDfUsageInsights();
    };
  });
  const logSearch = $('#df-log-search');
  if (logSearch) {
    logSearch.oninput = (e) => {
      dfUsage.logQuery = e.target.value || '';
      renderDfUsageInsights();
    };
  }
  const head = $('#df-tbl-head');
  if (head) {
    head.onclick = (e) => {
      const th = e.target && e.target.closest ? e.target.closest('[data-df-sort]') : null;
      if (!th) return;
      const f = th.dataset.dfSort;
      if (dfUsage.sortField === f) dfUsage.sortDir *= -1;
      else { dfUsage.sortField = f; dfUsage.sortDir = f === 'name' ? 1 : -1; }
      renderDfUsageInsights();
    };
  }
  const topoStage = $('#df-topo-stage');
  if (topoStage) {
    topoStage.onclick = (e) => {
      if (dfTopo.dragMoved) return;
      const gEl = e.target && e.target.closest ? e.target.closest('[data-df-group]') : null;
      if (gEl) {
        const gid = gEl.getAttribute('data-df-group');
        const grp = dfTopo.groups.find((x) => x.id === gid);
        if (!grp) return;
        if (grp.accounts.length >= 2) {
          dfTopo.drillGroupId = grp.id;
          dfRenderTopology((state.overview && state.overview.summary) || {}, true);
        } else if (grp.accounts[0]) {
          const a = grp.accounts[0];
          dfTopoPulse(a.providerId, { providerId: a.providerId, accountId: a.accountId, modelId: a.name, routeReason: grp.strategy, statusCode: 200, latencyMs: a.lat });
        }
        return;
      }
      const aEl = e.target && e.target.closest ? e.target.closest('[data-df-acct]') : null;
      if (aEl) {
        const pid = aEl.getAttribute('data-df-acct');
        const aid = aEl.getAttribute('data-df-aid') || '';
        const hit = dfTopoFindTarget(pid, aid);
        if (hit) {
          dfTopoPulse(pid, { providerId: pid, accountId: aid, modelId: hit.acct.name, routeReason: hit.group.strategy, statusCode: 200, latencyMs: hit.acct.lat });
        }
      }
    };
  }
  const replayBtn = $('#df-topo-replay');
  if (replayBtn) {
    replayBtn.onclick = () => {
      const allAccts = dfTopo.groups.flatMap((g) => g.accounts);
      if (!allAccts.length) return;
      const target = allAccts[dfTopo.replayIdx % allAccts.length];
      dfTopo.replayIdx++;
      dfTopoPulse(target.providerId, {
        providerId: target.providerId,
        accountId: target.accountId,
        modelId: target.name,
        routeReason: t('insight.topo_preview'),
        statusCode: 200,
        latencyMs: target.lat || 0,
      });
    };
  }
}
