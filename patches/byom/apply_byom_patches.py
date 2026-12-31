#!/usr/bin/env python3
"""Fail-closed patcher for minhdevtry/agy-byom v1.5.13 (Android Build #5).

Applies:
  1. Android etc/resolv.conf Go DNS resolver (cmd/agy-byom/android_dns_fix.go)
  2. Multi-account API provider pool (off / fill-first / sticky round-robin + same-model 429 failover)
  3. Top-level browser GET /studio navigation guard (keeps /api/v1/* & proxy strictly blocked cross-site)
  4. BYOM Studio UI controls in Routing card (ui.tmpl.html + en/vi/zh locales)
"""

import json
import os
import shutil
import sys


def replace_once(path: str, old: str, new: str, label: str) -> None:
    with open(path, "r", encoding="utf-8") as f:
        src = f.read()
    count = src.count(old)
    if count != 1:
        raise RuntimeError(f"[{label}] expected 1 occurrence in {path}, found {count}")
    out = src.replace(old, new, 1)
    with open(path, "w", encoding="utf-8") as f:
        f.write(out)
    print(f"OK: {label} ({os.path.basename(path)})")


def patch_types(root: str) -> None:
    p = os.path.join(root, "internal/config/types.go")
    old = (
        '\tFallbackOnStatuses     []string                       `json:"fallbackOnStatuses,omitempty"` // Extra upstream statuses that continue to the next fallback: "400".."599", "4xx", "5xx", "any". Empty keeps transport errors, 5xx, 429, 408 and context-budget overflow\n'
        '\tPromptCacheControl     bool                           `json:"promptCacheControl"`           // Inject Anthropic ephemeral cache_control breakpoints\n'
        "}"
    )
    new = (
        '\tFallbackOnStatuses      []string                       `json:"fallbackOnStatuses,omitempty"` // Extra upstream statuses that continue to the next fallback: "400".."599", "4xx", "5xx", "any". Empty keeps transport errors, 5xx, 429, 408 and context-budget overflow\n'
        '\tPromptCacheControl      bool                           `json:"promptCacheControl"`           // Inject Anthropic ephemeral cache_control breakpoints\n'
        '\tProviderPoolStrategy    string                         `json:"providerPoolStrategy,omitempty"`    // "", "off", "fill-first", "round-robin"\n'
        '\tProviderPoolStickyLimit int                            `json:"providerPoolStickyLimit,omitempty"` // 1..50, default 3 when <= 0\n'
        '\tImageProvider           string                         `json:"imageProvider,omitempty"`           // "", "auto", "mistral", "codex", "fireworks", "openai"\n'
        '\tImageFallbackEnabled    *bool                          `json:"imageFallbackEnabled,omitempty"`    // nil defaults to true\n'
        '\tFireworksImageModel     string                         `json:"fireworksImageModel,omitempty"`     // "", "flux-1-schnell-fp8", "flux-1-dev-fp8"\n'
        "}"
    )
    replace_once(p, old, new, "config/types.go RoutingConfig pool + image fields")
    replace_once(
        p,
        "func (r RoutingConfig) SubagentRoutingActive() bool {\n\treturn r.SubagentRoutingEnabled == nil || *r.SubagentRoutingEnabled\n}",
        "func (r RoutingConfig) SubagentRoutingActive() bool {\n\treturn r.SubagentRoutingEnabled == nil || *r.SubagentRoutingEnabled\n}\n\nfunc (r RoutingConfig) ImageFallbackActive() bool {\n\treturn r.ImageFallbackEnabled == nil || *r.ImageFallbackEnabled\n}",
        "config/types.go ImageFallbackActive helper",
    )


def patch_validate(root: str) -> None:
    p = os.path.join(root, "internal/config/validate.go")
    old = (
        "\tnormalizedStatuses, err := normalizeFallbackOnStatuses(cfg.Routing.FallbackOnStatuses)\n"
        "\tif err != nil {\n"
        "\t\treturn err\n"
        "\t}\n"
        "\tcfg.Routing.FallbackOnStatuses = normalizedStatuses"
    )
    new = (
        "\tnormalizedStatuses, err := normalizeFallbackOnStatuses(cfg.Routing.FallbackOnStatuses)\n"
        "\tif err != nil {\n"
        "\t\treturn err\n"
        "\t}\n"
        "\tcfg.Routing.FallbackOnStatuses = normalizedStatuses\n"
        "\n"
        "\tcfg.Routing.ProviderPoolStrategy = strings.ToLower(strings.TrimSpace(cfg.Routing.ProviderPoolStrategy))\n"
        '\tswitch cfg.Routing.ProviderPoolStrategy {\n'
        '\tcase "", "off", "fill-first", "round-robin":\n'
        "\tdefault:\n"
        '\t\treturn fmt.Errorf("routing.providerPoolStrategy must be off, fill-first, or round-robin (got %q)", cfg.Routing.ProviderPoolStrategy)\n'
        "\t}\n"
        "\tif cfg.Routing.ProviderPoolStickyLimit < 0 || cfg.Routing.ProviderPoolStickyLimit > 50 {\n"
        '\t\treturn fmt.Errorf("routing.providerPoolStickyLimit must be between 0 and 50 (got %d)", cfg.Routing.ProviderPoolStickyLimit)\n'
        "\t}\n"
        "\tcfg.Routing.ImageProvider = strings.ToLower(strings.TrimSpace(cfg.Routing.ImageProvider))\n"
        "\tswitch cfg.Routing.ImageProvider {\n"
        '\tcase "", "auto", "mistral", "codex", "fireworks", "openai":\n'
        "\tdefault:\n"
        '\t\treturn fmt.Errorf("routing.imageProvider must be auto, mistral, codex, fireworks, or openai (got %q)", cfg.Routing.ImageProvider)\n'
        "\t}\n"
        "\tcfg.Routing.FireworksImageModel = strings.ToLower(strings.TrimSpace(cfg.Routing.FireworksImageModel))\n"
        "\tswitch cfg.Routing.FireworksImageModel {\n"
        '\tcase "", "flux-1-schnell-fp8", "flux-1-dev-fp8":\n'
        "\tdefault:\n"
        '\t\treturn fmt.Errorf("routing.fireworksImageModel must be flux-1-schnell-fp8 or flux-1-dev-fp8 (got %q)", cfg.Routing.FireworksImageModel)\n'
        "\t}"
    )
    replace_once(p, old, new, "config/validate.go providerPool + image routing validation")


def patch_breaker(root: str) -> None:
    p = os.path.join(root, "internal/router/breaker.go")
    replace_once(
        p,
        "\tbreakers     map[string]*providerBreaker\n\twindowStamps []time.Time",
        "\tbreakers     map[string]*providerBreaker\n\tpoolCursors  map[string]*poolCursor\n\twindowStamps []time.Time",
        "router/breaker.go Guard.poolCursors field",
    )
    replace_once(
        p,
        "\treturn &Guard{\n\t\tcfg:      cfg,\n\t\tbreakers: make(map[string]*providerBreaker),\n\t}",
        "\treturn &Guard{\n\t\tcfg:         cfg,\n\t\tbreakers:    make(map[string]*providerBreaker),\n\t\tpoolCursors: make(map[string]*poolCursor),\n\t}",
        "router/breaker.go NewGuard init poolCursors",
    )
    old_allow = "func (g *Guard) AllowProvider(providerID string) bool {"
    new_helpers = (
        "// IsProviderReady checks breaker health without consuming a half-open probe slot.\n"
        "func (g *Guard) IsProviderReady(providerID string) bool {\n"
        "\tg.mu.Lock()\n"
        "\tdefer g.mu.Unlock()\n"
        "\tb, ok := g.breakers[providerID]\n"
        "\tif !ok || b.openUntil.IsZero() {\n"
        "\t\treturn true\n"
        "\t}\n"
        "\tif time.Now().Before(b.openUntil) {\n"
        "\t\treturn false\n"
        "\t}\n"
        "\treturn !(b.probing && time.Since(b.probeStartedAt) < halfOpenProbeTimeout)\n"
        "}\n\n"
        "// SelectPoolIndex picks the next index in a multi-account provider pool.\n"
        "func (g *Guard) SelectPoolIndex(poolKey string, count int, strategy string, stickyLimit int) int {\n"
        "\tif count <= 1 || strategy != ProviderPoolStrategyRoundRobin {\n"
        "\t\treturn 0\n"
        "\t}\n"
        "\tif stickyLimit <= 0 {\n"
        "\t\tstickyLimit = DefaultProviderPoolStickyLimit\n"
        "\t}\n"
        "\tg.mu.Lock()\n"
        "\tdefer g.mu.Unlock()\n"
        "\tif g.poolCursors == nil {\n"
        "\t\tg.poolCursors = make(map[string]*poolCursor)\n"
        "\t}\n"
        "\tc, ok := g.poolCursors[poolKey]\n"
        "\tif !ok {\n"
        "\t\tc = &poolCursor{}\n"
        "\t\tg.poolCursors[poolKey] = c\n"
        "\t}\n"
        "\tif c.index >= count {\n"
        "\t\tc.index = 0\n"
        "\t\tc.usedCount = 0\n"
        "\t}\n"
        "\tif c.usedCount >= stickyLimit {\n"
        "\t\tc.index = (c.index + 1) % count\n"
        "\t\tc.usedCount = 0\n"
        "\t}\n"
        "\tchosen := c.index\n"
        "\tc.usedCount++\n"
        "\treturn chosen\n"
        "}\n\n"
        "func (g *Guard) AllowProvider(providerID string) bool {"
    )
    replace_once(p, old_allow, new_helpers, "router/breaker.go IsProviderReady + SelectPoolIndex")


def patch_router(root: str) -> None:
    p = os.path.join(root, "internal/router/router.go")
    old = (
        "\tprimary.SubagentMode = subagentMode\n"
        "\n"
        "\t// 6. Build fallback list\n"
        "\tvar fallbacks []ResolvedTarget\n"
        "\tif cfg.Routing.FallbackEnabled {\n"
        "\t\tseen := map[string]bool{primary.Ref: true}"
    )
    new = (
        "\tprimary.SubagentMode = subagentMode\n"
        "\n"
        "\t// 5b. Multi-account API provider pool (opt-in: fill-first / sticky round-robin)\n"
        "\tvar poolFallbacks []ResolvedTarget\n"
        "\tprimary, poolFallbacks = applyProviderPool(cfg, primary, sig, guard)\n"
        "\n"
        "\t// 6. Build fallback list (same-model pool siblings always take priority)\n"
        "\tvar fallbacks []ResolvedTarget\n"
        "\tseen := map[string]bool{primary.Ref: true}\n"
        "\tfor _, fb := range poolFallbacks {\n"
        "\t\tif !seen[fb.Ref] {\n"
        "\t\t\tseen[fb.Ref] = true\n"
        "\t\t\tfallbacks = append(fallbacks, fb)\n"
        "\t\t}\n"
        "\t}\n"
        "\tif cfg.Routing.FallbackEnabled {"
    )
    replace_once(p, old, new, "router/router.go wire applyProviderPool")


def patch_server_studio_nav(root: str) -> None:
    p = os.path.join(root, "internal/server/server.go")
    old = (
        '\t// Gemini wire proxy endpoints\n'
        '\ts.mux.HandleFunc("/studio", s.protectAdminAPI(s.handleStudioUI))\n'
        '\ts.mux.HandleFunc("/studio/", s.protectAdminAPI(s.handleStudioUI))'
    )
    new = (
        '\ts.mux.HandleFunc("/api/v1/images/providers", s.protectAdminAPI(requireMethod(http.MethodGet, s.handleImageProviders)))\n'
        '\ts.mux.HandleFunc("/api/v1/images/generate", s.protectAdminAPI(requireMethod(http.MethodPost, s.handleImageGenerate)))\n\n'
        '\t// Gemini wire proxy endpoints\n'
        '\ts.mux.HandleFunc("/studio", s.protectStudioNavigation(s.handleStudioUI))\n'
        '\ts.mux.HandleFunc("/studio/", s.protectStudioNavigation(s.handleStudioUI))'
    )
    replace_once(p, old, new, "server/server.go image generation + protectStudioNavigation routes")

    replace_once(
        p,
        "\tproxyMu              sync.Mutex\n\tlastProxyURL         string\n}",
        "\tproxyMu              sync.Mutex\n\tlastProxyURL         string\n\tinflight             inFlightBroker\n\timageCursor          atomic.Uint64\n}",
        "server/server.go add inflightBroker + imageCursor fields",
    )

    proxy_p = os.path.join(root, "internal/server/proxy.go")
    replace_once(
        proxy_p,
        "\t\tvar attempt upstreamAttempt\n\t\tif callErr == nil {\n\t\t\tswitch target.Provider.API {",
        "\t\tvar attempt upstreamAttempt\n\t\tif callErr == nil {\n\t\t\ts.inflight.Start(InFlightEvent{\n\t\t\t\tID:          reqID,\n\t\t\t\tProviderID:  target.Provider.ID,\n\t\t\t\tModelID:     target.Model.ID,\n\t\t\t\tModelRef:    target.Ref,\n\t\t\t\tRouteReason: target.Reason,\n\t\t\t\tActive:      true,\n\t\t\t})\n\t\t\tswitch target.Provider.API {",
        "server/proxy.go emit inflight start",
    )
    replace_once(
        proxy_p,
        "\t\t\tdefault:\n\t\t\t\tstatusCode, ttftMs, usage, callErr = s.executeAnthropicTarget(r.Context(), w, cfg, attemptReq, target, isStream, wantSSE, &attempt.effort, approxIn)\n\t\t\t}\n\t\t}",
        "\t\t\tdefault:\n\t\t\t\tstatusCode, ttftMs, usage, callErr = s.executeAnthropicTarget(r.Context(), w, cfg, attemptReq, target, isStream, wantSSE, &attempt.effort, approxIn)\n\t\t\t}\n\t\t\ts.inflight.End(reqID)\n\t\t}",
        "server/proxy.go emit inflight end",
    )

    api_p = os.path.join(root, "internal/server/api.go")
    replace_once(
        api_p,
        "\tch, unsub := s.telemetry.Subscribe()\n\tdefer unsub()\n\n\tticker := time.NewTicker(15 * time.Second)\n\tdefer ticker.Stop()\n\n\t_, _ = io.WriteString(w, \": connected\\n\\n\")\n\tflusher.Flush()",
        "\tch, unsub := s.telemetry.Subscribe()\n\tdefer unsub()\n\tifCh, ifUnsub := s.inflight.Subscribe()\n\tdefer ifUnsub()\n\n\tticker := time.NewTicker(15 * time.Second)\n\tdefer ticker.Stop()\n\n\t_, _ = io.WriteString(w, \": connected\\n\\n\")\n\tfor _, ev := range s.inflight.Snapshot() {\n\t\tif b, err := json.Marshal(ev); err == nil {\n\t\t\t_, _ = fmt.Fprintf(w, \"event: inflight\\ndata: %s\\n\\n\", b)\n\t\t}\n\t}\n\tflusher.Flush()",
        "server/api.go subscribe inflight SSE + snapshot",
    )
    replace_once(
        api_p,
        "\t\tcase <-ticker.C:\n\t\t\t_, _ = io.WriteString(w, \": ping\\n\\n\")",
        "\t\tcase ev, open := <-ifCh:\n\t\t\tif !open {\n\t\t\t\treturn\n\t\t\t}\n\t\t\tif b, err := json.Marshal(ev); err == nil {\n\t\t\t\t_, _ = fmt.Fprintf(w, \"event: inflight\\ndata: %s\\n\\n\", b)\n\t\t\t\tflusher.Flush()\n\t\t\t}\n\t\tcase <-ticker.C:\n\t\t\t_, _ = io.WriteString(w, \": ping\\n\\n\")",
        "server/api.go stream event: inflight on SSE",
    )

    studio_p = os.path.join(root, "internal/server/studio.go")
    old_studio = "// handleStudioUI serves BYOM Studio at /studio for users who want it in a"
    new_studio = (
        "// protectStudioNavigation allows top-level browser document navigations\n"
        "// (e.g. tapping http://127.0.0.1:24180/studio from another Android app)\n"
        "// strictly on loopback Hosts with no Origin header, while keeping all\n"
        "// /api/v1/* and proxy routes under full cross-site protection.\n"
        "func (s *Server) protectStudioNavigation(next http.HandlerFunc) http.HandlerFunc {\n"
        "\tguarded := s.protectAdminAPI(next)\n"
        "\treturn func(w http.ResponseWriter, r *http.Request) {\n"
        "\t\tif r.Method == http.MethodGet &&\n"
        "\t\t\tisAllowedLoopbackHost(r.Host) &&\n"
        '\t\t\tstrings.TrimSpace(r.Header.Get("Origin")) == "" &&\n'
        '\t\t\tstrings.EqualFold(strings.TrimSpace(r.Header.Get("Sec-Fetch-Mode")), "navigate") &&\n'
        '\t\t\tstrings.EqualFold(strings.TrimSpace(r.Header.Get("Sec-Fetch-Dest")), "document") {\n'
        "\t\t\tnext(w, r)\n"
        "\t\t\treturn\n"
        "\t\t}\n"
        "\t\tguarded(w, r)\n"
        "\t}\n"
        "}\n\n"
        "// handleStudioUI serves BYOM Studio at /studio for users who want it in a"
    )
    replace_once(studio_p, old_studio, new_studio, "server/studio.go protectStudioNavigation")


def patch_studio_ui(root: str, patch_dir: str) -> None:
    tmpl = os.path.join(root, "plugin/sidecars/byom_studio/src/ui.tmpl.html")

    # 1. HTML controls in Routing card (matching existing field/select/number tokens)
    old_html = (
        '          <div class="toggle-row">\n'
        '            <div class="toggle-label" data-i18n="routing.fallback_enabled">Automatic fallback on 429 / 5xx</div>\n'
        '            <label class="switch"><input type="checkbox" id="rt-fallback-enabled" aria-label="Automatic fallback on 429 or 5xx" data-i18n-aria-label="routing.fallback_enabled" /><span class="switch-track" aria-hidden="true"></span></label>\n'
        '          </div>'
    )
    new_html = (
        old_html
        + '\n'
        + '          <div class="divider"></div>\n'
        + '          <div class="grid-2" style="margin-top:8px;">\n'
        + '            <div class="field">\n'
        + '              <label for="rt-provider-pool-strategy" data-i18n="routing.provider_pool_label">API provider multi-account pool</label>\n'
        + '              <select id="rt-provider-pool-strategy" aria-label="API provider multi-account pool" data-i18n-aria-label="routing.provider_pool_label">\n'
        + '                <option value="off" data-i18n="routing.provider_pool_off">Off (standard)</option>\n'
        + '                <option value="fill-first" data-i18n="routing.provider_pool_fill_first">Fill first (same-model failover)</option>\n'
        + '                <option value="round-robin" data-i18n="routing.provider_pool_round_robin">Round-robin (sticky rotation)</option>\n'
        + '              </select>\n'
        + '            </div>\n'
        + '            <div class="field hidden" id="rt-provider-pool-sticky-wrap">\n'
        + '              <label for="rt-provider-pool-sticky" data-i18n="routing.provider_pool_sticky">Sticky requests per account</label>\n'
        + '              <input type="number" id="rt-provider-pool-sticky" min="1" max="50" value="3" title="Consecutive requests per account before rotating" data-i18n-title="routing.provider_pool_sticky_title" />\n'
        + '            </div>\n'
        + '          </div>\n'
        + '          <div class="mut" style="margin-top:4px;" data-i18n="routing.provider_pool_desc">Automatically pools enabled API-key providers sharing the same endpoint and model ID (including hidden secondary accounts) for sticky rotation and same-model 429 failover.</div>'
    )
    replace_once(tmpl, old_html, new_html, "ui.tmpl.html add provider pool controls")

    # 2. renderRoutingForm()
    old_render = (
        "  $('#rt-fallback-enabled').checked = !!rt.fallbackEnabled;\n"
        "  $('#rt-fallback-order').value = (rt.fallbackOrder || []).join('\\n');\n"
        "  $('#rt-prompt-cache').checked = !!rt.promptCacheControl;"
    )
    new_render = (
        old_render
        + "\n"
        + "  const poolStrat = rt.providerPoolStrategy || 'off';\n"
        + "  if ($('#rt-provider-pool-strategy')) $('#rt-provider-pool-strategy').value = poolStrat;\n"
        + "  if ($('#rt-provider-pool-sticky')) $('#rt-provider-pool-sticky').value = rt.providerPoolStickyLimit || 3;\n"
        + "  $('#rt-provider-pool-sticky-wrap')?.classList?.toggle('hidden', poolStrat !== 'round-robin');"
    )
    replace_once(tmpl, old_render, new_render, "ui.tmpl.html renderRoutingForm pool fields")

    # 3. collectRoutingFromForm()
    old_collect = (
        "  rt.fallbackEnabled = $('#rt-fallback-enabled').checked;\n"
        "  rt.fallbackOrder = $('#rt-fallback-order').value.split('\\n').map((s) => s.trim()).filter(Boolean);\n"
        "  rt.promptCacheControl = $('#rt-prompt-cache').checked;"
    )
    new_collect = (
        old_collect
        + "\n"
        + "  const poolStratEl = $('#rt-provider-pool-strategy');\n"
        + "  if (poolStratEl) rt.providerPoolStrategy = poolStratEl.value || 'off';\n"
        + "  const poolStickyEl = $('#rt-provider-pool-sticky');\n"
        + "  if (poolStickyEl) {\n"
        + "    const parsedSticky = Math.max(1, Math.min(50, parseInt(poolStickyEl.value, 10) || 3));\n"
        + "    rt.providerPoolStickyLimit = parsedSticky;\n"
        + "  }"
    )
    replace_once(tmpl, old_collect, new_collect, "ui.tmpl.html collectRoutingFromForm pool fields")

    # 4. Toggle sticky field visibility live when user changes strategy select
    old_listener = (
        "  ['#sub-routing', '#sub-integration', '#panel-advanced'].forEach((s) => {\n"
        "    $(s).addEventListener('change', () => markDirty(true));\n"
        "    $(s).addEventListener('input', () => markDirty(true));\n"
        "  });"
    )
    new_listener = (
        "  $('#rt-provider-pool-strategy')?.addEventListener('change', () => {\n"
        "    const v = $('#rt-provider-pool-strategy')?.value || 'off';\n"
        "    $('#rt-provider-pool-sticky-wrap')?.classList?.toggle('hidden', v !== 'round-robin');\n"
        "  });\n"
        + old_listener
    )
    replace_once(tmpl, old_listener, new_listener, "ui.tmpl.html pool strategy change listener")

    # 5. Driveflare Material 3 Expressive visual overhaul + mobile bottom nav + Appearance sheet + Indonesian default
    replace_once(
        tmpl,
        '<meta name="viewport" content="width=device-width, initial-scale=1" />',
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />\n<meta name="theme-color" content="#111317" />',
        "ui.tmpl.html viewport-fit=cover + theme-color meta",
    )

    with open(os.path.join(patch_dir, "driveflare_studio.css"), "r", encoding="utf-8") as f:
        df_css = f.read()
    replace_once(
        tmpl,
        "  @media (max-width: 460px) {\n    :root { --pad-x: 12px; }\n    .grid-2, .kpi-strip, .quota-grid { grid-template-columns: 1fr; }\n    .kpi-cell { border-right: none; }\n    .kpi-cell:nth-last-child(-n+2) { border-bottom: 1px solid var(--by-line); }\n    .kpi-cell:last-child { border-bottom: none; }\n    .hdr-row { grid-template-columns: 1fr; }\n  }\n</style>",
        "  @media (max-width: 460px) {\n    :root { --pad-x: 12px; }\n    .grid-2, .kpi-strip, .quota-grid { grid-template-columns: 1fr; }\n    .kpi-cell { border-right: none; }\n    .kpi-cell:nth-last-child(-n+2) { border-bottom: 1px solid var(--by-line); }\n    .kpi-cell:last-child { border-bottom: none; }\n    .hdr-row { grid-template-columns: 1fr; }\n  }\n"
        + df_css
        + "\n</style>",
        "ui.tmpl.html inject driveflare_studio.css",
    )

    old_header_nav = (
        '        <div class="segmented lang-toggle" id="lang-toggle" role="group" aria-label="Language" data-i18n-aria-label="nav.lang_aria">\n'
        '          <button type="button" class="seg-btn active" data-lang="en" aria-pressed="true">EN</button>\n'
        '          <button type="button" class="seg-btn" data-lang="vi" aria-pressed="false">VI</button>\n'
        '          <button type="button" class="seg-btn" data-lang="zh" aria-pressed="false">中文</button>\n'
        '        </div>\n'
        '        <button type="button" class="icon-btn" id="btn-refresh" title="Refresh" aria-label="Refresh status" data-i18n-title="nav.refresh" data-i18n-aria-label="nav.refresh_aria">\n'
        '          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.67L13.5 5.5"/><path d="M13.5 2.5v3h-3"/></svg>\n'
        '        </button>\n'
        '        <button type="button" class="icon-btn" id="btn-theme" title="Theme: following host" aria-label="Toggle color theme">\n'
        '          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2.75"/><path d="M8 1.75v1.5M8 12.75v1.5M3.58 3.58l1.06 1.06M11.36 11.36l1.06 1.06M1.75 8h1.5M12.75 8h1.5M3.58 12.42l1.06-1.06M11.36 4.64l1.06-1.06"/></svg>\n'
        '        </button>\n'
        '      </div>\n'
        '    </div>\n'
        '    <nav class="tabs" id="tabs" role="tablist" aria-label="BYOM Studio sections" data-i18n-aria-label="nav.tabs_aria">\n'
        '      <button type="button" role="tab" id="tabbtn-models" class="tab active" data-tab="models" aria-controls="panel-models" aria-selected="true"><span data-i18n="nav.models">Models</span> <span class="tab-count" id="cnt-models"></span></button>\n'
        '      <button type="button" role="tab" id="tabbtn-usage" class="tab" data-tab="usage" aria-controls="panel-usage" aria-selected="false" tabindex="-1" data-i18n="nav.usage">Usage</button>\n'
        '      <button type="button" role="tab" id="tabbtn-connect" class="tab" data-tab="connect" aria-controls="panel-connect" aria-selected="false" tabindex="-1"><span data-i18n="nav.connect">Connect</span> <span class="tab-count" id="cnt-prov"></span></button>\n'
        '      <button type="button" role="tab" id="tabbtn-more" class="tab" data-tab="more" aria-controls="panel-more" aria-selected="false" tabindex="-1" data-i18n="nav.more">More</button>\n'
        '      <button type="button" role="tab" id="tabbtn-advanced" class="tab" data-tab="advanced" aria-controls="panel-advanced" aria-selected="false" tabindex="-1" data-i18n="nav.advanced">Advanced</button>\n'
        '    </nav>'
    )
    new_header_nav = (
        '        <button type="button" class="icon-btn" id="btn-refresh" title="Refresh" aria-label="Refresh status" data-i18n-title="nav.refresh" data-i18n-aria-label="nav.refresh_aria">\n'
        '          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>\n'
        '        </button>\n'
        '        <button type="button" class="icon-btn" id="btn-theme" title="Appearance &amp; Language" aria-label="Appearance &amp; Language">\n'
        '          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.72 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9z"/></svg>\n'
        '        </button>\n'
        '      </div>\n'
        '    </div>\n'
        '    <nav class="tabs" id="tabs" role="tablist" aria-label="BYOM Studio sections" data-i18n-aria-label="nav.tabs_aria">\n'
        '      <button type="button" role="tab" id="tabbtn-models" class="tab active" data-tab="models" aria-controls="panel-models" aria-selected="true"><span class="tab-pill"><svg class="tab-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg><span class="tab-count" id="cnt-models"></span></span><span class="tab-label" id="tabbtn-models-label" data-i18n="nav.models">Model</span></button>\n'
        '      <button type="button" role="tab" id="tabbtn-usage" class="tab" data-tab="usage" aria-controls="panel-usage" aria-selected="false" tabindex="-1"><span class="tab-pill"><svg class="tab-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19h16"/><rect x="6" y="11" width="3" height="8" rx="1"/><rect x="11" y="6" width="3" height="13" rx="1"/><rect x="16" y="9" width="3" height="10" rx="1"/></svg></span><span class="tab-label" id="tabbtn-usage-label" data-i18n="nav.usage">Pemakaian</span></button>\n'
        '      <button type="button" role="tab" id="tabbtn-connect" class="tab" data-tab="connect" aria-controls="panel-connect" aria-selected="false" tabindex="-1"><span class="tab-pill"><svg class="tab-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg><span class="tab-count" id="cnt-prov"></span></span><span class="tab-label" id="tabbtn-connect-label" data-i18n="nav.connect">Koneksi</span></button>\n'
        '      <button type="button" role="tab" id="tabbtn-more" class="tab" data-tab="more" aria-controls="panel-more" aria-selected="false" tabindex="-1"><span class="tab-pill"><svg class="tab-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg></span><span class="tab-label" id="tabbtn-more-label" data-i18n="nav.more">Lainnya</span></button>\n'
        '      <button type="button" role="tab" id="tabbtn-advanced" class="tab" data-tab="advanced" aria-controls="panel-advanced" aria-selected="false" tabindex="-1"><span class="tab-pill"><svg class="tab-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></span><span class="tab-label" id="tabbtn-advanced-label" data-i18n="nav.advanced">Lanjutan</span></button>\n'
        '    </nav>'
    )
    replace_once(tmpl, old_header_nav, new_header_nav, "ui.tmpl.html Driveflare header & icon bottom nav")

    appearance_sheet_html = (
        '<div class="df-scrim" id="appearance-scrim" hidden></div>\n'
        '<div class="df-sheet" id="appearance-sheet" role="dialog" aria-labelledby="appearance-title" hidden>\n'
        '  <div class="df-sheet-handle" aria-hidden="true"></div>\n'
        '  <div class="df-sheet-head">\n'
        '    <span class="df-sheet-title" id="appearance-title" data-i18n="appearance.title">Tampilan &amp; Bahasa</span>\n'
        '    <button type="button" class="icon-btn" id="btn-appearance-close" aria-label="Close" data-i18n-aria-label="common.close">\n'
        '      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>\n'
        '    </button>\n'
        '  </div>\n'
        '  <div class="df-stack">\n'
        '    <div class="df-stack-card">\n'
        '      <div class="df-stack-label" data-i18n="appearance.theme">Tema</div>\n'
        '      <div class="df-seg" id="df-theme-seg" role="group">\n'
        '        <button type="button" class="seg-btn active" data-df-theme="auto" aria-pressed="true" data-i18n="appearance.theme_auto">Sistem</button>\n'
        '        <button type="button" class="seg-btn" data-df-theme="light" aria-pressed="false" data-i18n="appearance.theme_light">Terang</button>\n'
        '        <button type="button" class="seg-btn" data-df-theme="dark" aria-pressed="false" data-i18n="appearance.theme_dark">Gelap</button>\n'
        '      </div>\n'
        '    </div>\n'
        '    <div class="df-stack-card">\n'
        '      <div class="df-stack-label" data-i18n="appearance.accent">Warna aksen</div>\n'
        '      <div class="df-hue-row" id="df-hue-row">\n'
        '        <button type="button" class="df-hue-btn active" data-df-hue="230" aria-label="Biru" aria-pressed="true" style="background:hsl(230 60% 52%)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg></button>\n'
        '        <button type="button" class="df-hue-btn" data-df-hue="175" aria-label="Toska" aria-pressed="false" style="background:hsl(175 60% 42%)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg></button>\n'
        '        <button type="button" class="df-hue-btn" data-df-hue="330" aria-label="Merah Muda" aria-pressed="false" style="background:hsl(330 60% 52%)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg></button>\n'
        '        <button type="button" class="df-hue-btn" data-df-hue="25" aria-label="Jingga" aria-pressed="false" style="background:hsl(25 70% 50%)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg></button>\n'
        '        <button type="button" class="df-hue-btn" data-df-hue="285" aria-label="Ungu" aria-pressed="false" style="background:hsl(285 60% 54%)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg></button>\n'
        '        <button type="button" class="df-hue-btn" data-df-hue="140" aria-label="Hijau" aria-pressed="false" style="background:hsl(140 55% 42%)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg></button>\n'
        '      </div>\n'
        '    </div>\n'
        '    <div class="df-stack-card">\n'
        '      <div class="df-stack-label" data-i18n="appearance.language">Bahasa</div>\n'
        '      <div class="segmented lang-toggle df-seg" id="lang-toggle" role="group" aria-label="Language" data-i18n-aria-label="nav.lang_aria">\n'
        '        <button type="button" class="seg-btn active" data-lang="id" aria-pressed="true">ID</button>\n'
        '        <button type="button" class="seg-btn" data-lang="en" aria-pressed="false">EN</button>\n'
        '        <button type="button" class="seg-btn" data-lang="vi" aria-pressed="false">VI</button>\n'
        '        <button type="button" class="seg-btn" data-lang="zh" aria-pressed="false">中文</button>\n'
        '      </div>\n'
        '    </div>\n'
        '  </div>\n'
        '</div>\n\n'
    )
    replace_once(
        tmpl,
        '<div class="confirm-backdrop" id="confirm-backdrop" hidden>',
        appearance_sheet_html + '<div class="confirm-backdrop" id="confirm-backdrop" hidden>',
        "ui.tmpl.html add Driveflare Appearance & Language sheet",
    )

    replace_once(
        tmpl,
        "const LANGS = ['en', 'vi', 'zh'];\nconst HTML_LANG = { en: 'en', vi: 'vi', zh: 'zh-CN' };\nfunction normLang(v) { return LANGS.includes(v) ? v : 'en'; }\n\nfunction getStoredLang() {\n  try {\n    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(LANG_KEY) : '';\n    return normLang(v);\n  } catch {\n    return 'en';\n  }\n}",
        "const LANGS = ['id', 'en', 'vi', 'zh'];\nconst HTML_LANG = { id: 'id', en: 'en', vi: 'vi', zh: 'zh-CN' };\nfunction normLang(v) { return LANGS.includes(v) ? v : 'id'; }\n\nfunction getStoredLang() {\n  try {\n    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(LANG_KEY) : '';\n    return normLang(v);\n  } catch {\n    return 'id';\n  }\n}",
        "ui.tmpl.html default Bahasa Indonesia (id) + 4 locales",
    )

    replace_once(
        tmpl,
        "  updateThemeButton(override, root.dataset.theme || 'light');\n}",
        "  updateThemeButton(override, root.dataset.theme || 'light');\n  if (typeof updateDriveflareChromeMeta === 'function') updateDriveflareChromeMeta();\n}",
        "ui.tmpl.html syncTheme updates Driveflare chrome meta",
    )

    with open(os.path.join(patch_dir, "driveflare_studio.js"), "r", encoding="utf-8") as f:
        df_js = f.read()
    replace_once(
        tmpl,
        "/* ---------- Init ---------- */",
        df_js + "\n/* ---------- Init ---------- */",
        "ui.tmpl.html inject driveflare_studio.js",
    )
    replace_once(
        tmpl,
        "  loadAll(false);\n  setInterval(() => loadAll(true), 3500);\n}",
        "  initDriveflareAppearance();\n  loadAll(false);\n  setInterval(() => loadAll(true), 3500);\n}",
        "ui.tmpl.html wire initDriveflareAppearance() in init()",
    )

    # 6. Update build_studio.mjs, copy id.json, and add pool + appearance keys to en/vi/zh
    build_mjs = os.path.join(root, "scripts/build_studio.mjs")
    replace_once(
        build_mjs,
        "const OTHER_LOCALES = ['vi', 'zh'];",
        "const OTHER_LOCALES = ['id', 'vi', 'zh'];",
        "scripts/build_studio.mjs include id locale",
    )
    shutil.copy2(
        os.path.join(patch_dir, "id.json"),
        os.path.join(root, "plugin/sidecars/byom_studio/src/id.json"),
    )
    print("OK: copied Bahasa Indonesia locale id.json")

    locales = {
        "en.json": {
            "appearance.accent": "Accent color",
            "appearance.language": "Language",
            "appearance.theme": "Theme",
            "appearance.theme_auto": "System",
            "appearance.theme_dark": "Dark",
            "appearance.theme_light": "Light",
            "appearance.title": "Appearance & Language",
            "routing.provider_pool_label": "API provider multi-account pool",
            "routing.provider_pool_off": "Off (standard)",
            "routing.provider_pool_fill_first": "Fill first (same-model failover)",
            "routing.provider_pool_round_robin": "Round-robin (sticky rotation)",
            "routing.provider_pool_sticky": "Sticky requests per account",
            "routing.provider_pool_sticky_title": "Consecutive requests per account before rotating (1–50)",
            "routing.provider_pool_desc": "Automatically pools enabled API-key providers sharing the same endpoint and model ID (including hidden secondary accounts) for sticky rotation and same-model 429 failover.",
        },
        "vi.json": {
            "appearance.accent": "Màu nhấn",
            "appearance.language": "Ngôn ngữ",
            "appearance.theme": "Giao diện",
            "appearance.theme_auto": "Hệ thống",
            "appearance.theme_dark": "Tối",
            "appearance.theme_light": "Sáng",
            "appearance.title": "Giao diện & Ngôn ngữ",
            "routing.provider_pool_label": "Nhóm nhiều tài khoản API",
            "routing.provider_pool_off": "Tắt (mặc định)",
            "routing.provider_pool_fill_first": "Dùng hết từng tài khoản (dự phòng cùng model)",
            "routing.provider_pool_round_robin": "Xoay vòng (round-robin theo lượt)",
            "routing.provider_pool_sticky": "Số lượt liên tiếp mỗi tài khoản",
            "routing.provider_pool_sticky_title": "Số yêu cầu liên tiếp trên mỗi tài khoản trước khi xoay vòng (1–50)",
            "routing.provider_pool_desc": "Tự động gộp các nhà cung cấp API key có cùng endpoint và model ID (gồm cả tài khoản phụ đang ẩn) để xoay vòng và tự động chuyển dự phòng cùng model khi gặp 429.",
        },
        "zh.json": {
            "appearance.accent": "强调色",
            "appearance.language": "语言",
            "appearance.theme": "主题",
            "appearance.theme_auto": "跟随系统",
            "appearance.theme_dark": "深色",
            "appearance.theme_light": "浅色",
            "appearance.title": "外观与语言",
            "routing.provider_pool_label": "API 多账号轮询池",
            "routing.provider_pool_off": "关闭（标准模式）",
            "routing.provider_pool_fill_first": "优先用满（同模型故障转移）",
            "routing.provider_pool_round_robin": "轮询（粘性轮换）",
            "routing.provider_pool_sticky": "单账号连续请求数",
            "routing.provider_pool_sticky_title": "轮换前每个账号连续处理的请求数（1–50）",
            "routing.provider_pool_desc": "自动将具有相同接口地址与模型 ID 的已启用 API Key 提供商（含已隐藏的备用账号）归为同一池，支持粘性轮询与同模型 429 自动故障转移。",
        },
    }
    for fname, additions in locales.items():
        lp = os.path.join(root, "plugin/sidecars/byom_studio/src", fname)
        with open(lp, "r", encoding="utf-8") as f:
            data = json.load(f)
        for k, v in additions.items():
            if k in data:
                raise RuntimeError(f"Duplicate locale key {k} in {fname}")
            data[k] = v
        with open(lp, "w", encoding="utf-8") as f:
            json.dump(dict(sorted(data.items())), f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"OK: updated locale {fname} (+{len(additions)} keys)")

    # 7. Align studio_i18n_test.go with Indonesian default, icon tab labels, and 4 locales (id/en/vi/zh)
    i18n_test = os.path.join(root, "internal/server/studio_i18n_test.go")
    replace_once(
        i18n_test,
        "const langEnBtn = makeEl('', { dataset: { lang: 'en' } });\nconst langViBtn = makeEl('', { dataset: { lang: 'vi' } });\nconst langZhBtn = makeEl('', { dataset: { lang: 'zh' } });\nconst langToggle = ensure('lang-toggle');\nlangToggle.querySelectorAll = () => [langEnBtn, langViBtn, langZhBtn];",
        "const langIdBtn = makeEl('', { dataset: { lang: 'id' } });\nconst langEnBtn = makeEl('', { dataset: { lang: 'en' } });\nconst langViBtn = makeEl('', { dataset: { lang: 'vi' } });\nconst langZhBtn = makeEl('', { dataset: { lang: 'zh' } });\nconst langToggle = ensure('lang-toggle');\nlangToggle.querySelectorAll = () => [langIdBtn, langEnBtn, langViBtn, langZhBtn];",
        "studio_i18n_test.go add langIdBtn mock",
    )
    replace_once(
        i18n_test,
        "    if (s === '#lang-toggle .seg-btn') return [langEnBtn, langViBtn];",
        "    if (s === '#lang-toggle .seg-btn') return [langIdBtn, langEnBtn, langViBtn, langZhBtn];",
        "studio_i18n_test.go querySelectorAll #lang-toggle",
    )
    replace_once(
        i18n_test,
        "// 1. Default must be 'en' even when navigator.language is 'vi-VN' and localStorage is empty.\nassert.strictEqual(state.lang, 'en');\nassert.strictEqual(localStorage.getItem('byom_studio_lang'), null);",
        "// 1. Default must be 'id' (Bahasa Indonesia) even when navigator.language is 'vi-VN' and localStorage is empty.\nassert.strictEqual(state.lang, 'id');\nassert.strictEqual(localStorage.getItem('byom_studio_lang'), null);\napplyI18n();\nassert.strictEqual(doc.documentElement.lang, 'id');\nassert.strictEqual(byId['tabbtn-usage-label'].textContent, 'Pemakaian');",
        "studio_i18n_test.go assert default id locale",
    )
    replace_once(
        i18n_test,
        "assert.strictEqual(byId['tabbtn-usage'].textContent, 'Thống kê');",
        "assert.strictEqual(byId['tabbtn-usage-label'].textContent, 'Thống kê');",
        "studio_i18n_test.go check tabbtn-usage-label VI",
    )
    replace_once(
        i18n_test,
        "assert.strictEqual(byId['tabbtn-usage'].textContent, 'Usage');",
        "assert.strictEqual(byId['tabbtn-usage-label'].textContent, 'Usage');",
        "studio_i18n_test.go check tabbtn-usage-label EN",
    )
    replace_once(
        i18n_test,
        "  for (const lang of ['en', 'vi', 'zh']) {",
        "  for (const lang of ['id', 'en', 'vi', 'zh']) {",
        "studio_i18n_test.go verify placeholder interpolation across all 4 locales",
    )

    upgrade_test = os.path.join(root, "internal/server/studio_upgrade_test.go")
    replace_once(
        upgrade_test,
        "const { state, renderUsage } = ctx.test;\nstate.config = { providers: [{ id: 'p', name: 'Provider', enabled: true, api: 'openai-compatible', models: [] }] };",
        "const { state, renderUsage } = ctx.test;\nstate.lang = 'en';\nstate.config = { providers: [{ id: 'p', name: 'Provider', enabled: true, api: 'openai-compatible', models: [] }] };",
        "studio_upgrade_test.go set en locale for English cost label assertions",
    )

    # 8. 9Router-style Usage Dashboard (1:1 with Driveflare mockup, zero legacy KPI duplication)
    insights_html = """      <div id="df-insights">
        <div class="df-usage-tabs" id="df-usage-tabs" role="tablist">
          <button type="button" class="df-usage-tab active" data-df-view="overview" aria-pressed="true" data-i18n="insight.tab_overview">Ringkasan</button>
          <button type="button" class="df-usage-tab" data-df-view="logs" aria-pressed="false"><span data-i18n="insight.tab_logs">Log Request</span> <span class="mono" id="df-log-cnt"></span></button>
        </div>
        <div id="df-usage-overview">
          <div class="df-period-row" id="df-period-row" role="group">
            <button type="button" class="df-chip" data-df-period="24h" data-i18n="insight.period_24h">24 Jam</button>
            <button type="button" class="df-chip" data-df-period="7d" data-i18n="insight.period_7d">7 Hari</button>
            <button type="button" class="df-chip" data-df-period="14d" data-i18n="insight.period_14d">14 Hari</button>
            <button type="button" class="df-chip active" data-df-period="all" data-i18n="insight.period_all">Semua</button>
          </div>
          <div class="df-kpi-grid">
            <div class="df-tile"><div class="df-tile-lbl" data-i18n="usage.kpi_requests">Request</div><div class="df-tile-val" id="df-kpi-req">—</div><div class="df-tile-sub" id="df-kpi-err">—</div></div>
            <div class="df-tile"><div class="df-tile-lbl" data-i18n="insight.tok_in">Token masuk</div><div class="df-tile-val pri" id="df-tok-in">—</div></div>
            <div class="df-tile"><div class="df-tile-lbl" data-i18n="insight.tok_cached">Token cached</div><div class="df-tile-val ok" id="df-tok-cache">—</div><div class="df-tile-sub" id="df-tok-cache-sub"></div></div>
            <div class="df-tile"><div class="df-tile-lbl" data-i18n="insight.tok_out">Token keluar</div><div class="df-tile-val" id="df-tok-out">—</div></div>
            <div class="df-tile span-mob"><div><div class="df-tile-lbl" data-i18n="insight.col_cost">Est. biaya</div><div class="df-tile-val" id="df-kpi-cost">$0.00</div></div><div class="df-tile-sub" id="df-kpi-saved"></div></div>
          </div>
          <div class="card" id="df-topo-card">
            <div class="ch" style="margin-bottom:0;">
              <span class="ch-title"><span data-i18n="insight.topo_title">Topologi aliran</span> <span class="badge b-gray" id="df-topo-sse">Siaga</span></span>
              <div class="df-topo-controls">
                <div class="segmented" id="df-topo-mode-seg" role="group">
                  <button type="button" class="seg-btn active" data-df-tmode="group" aria-pressed="true" data-i18n="insight.topo_mode_group">Grup</button>
                  <button type="button" class="seg-btn" id="df-topo-mode-all" data-df-tmode="all" aria-pressed="false">Semua</button>
                </div>
                <button type="button" class="btn btn-sm" id="df-topo-replay" data-i18n="insight.topo_replay">Uji aliran</button>
                <button type="button" class="icon-btn sm" id="df-topo-fs" aria-label="Layar penuh topologi" data-i18n-aria-label="insight.topo_fs_aria">
                  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>
                </button>
              </div>
            </div>
            <div class="df-topo-crumb hidden" id="df-topo-crumb">
              <button type="button" class="btn btn-sm" id="df-topo-back" data-i18n="insight.topo_back">← Semua Grup</button>
              <span id="df-topo-crumb-title"></span>
            </div>
            <div class="df-topo-stage" id="df-topo-stage">
              <div class="empty-state hidden" id="df-topo-empty" style="position:absolute;inset:0;display:grid;place-items:center;" data-i18n="insight.topo_empty">Tambahkan provider aktif di tab Koneksi untuk melihat cabang topologi.</div>
              <svg class="df-topo-svg" id="df-topo-svg" role="img" aria-label="Topologi aliran" data-i18n-aria-label="insight.topo_title"></svg>
              <div class="df-topo-hint" id="df-topo-hint"></div>
              <div class="df-topo-hud">
                <button type="button" class="df-hud-btn" id="df-topo-zoom-out" aria-label="Zoom out">−</button>
                <button type="button" class="df-hud-btn" id="df-topo-zoom-pct">100%</button>
                <button type="button" class="df-hud-btn" id="df-topo-zoom-in" aria-label="Zoom in">+</button>
                <button type="button" class="df-hud-btn" id="df-topo-fs-hud" aria-label="Layar penuh topologi" data-i18n-aria-label="insight.topo_fs_aria">
                  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>
                </button>
              </div>
            </div>
            <div class="df-route-banner">
              <div class="df-route-main"><span class="df-route-dot" id="df-topo-bdot"></span><span class="mono" id="df-topo-btext">—</span></div>
              <span class="mut mono" id="df-topo-bmeta">—</span>
            </div>
          </div>
          <div class="card hidden" id="df-pool-card"></div>
          <div class="df-two-col">
            <div class="card">
              <div class="ch">
                <span class="ch-title" data-i18n="insight.by_provider">Per provider / akun</span>
                <div class="segmented" role="group">
                  <button type="button" class="seg-btn active" data-df-target="prov" data-df-mode="tokens" aria-pressed="true" data-i18n="insight.mode_tokens">Token</button>
                  <button type="button" class="seg-btn" data-df-target="prov" data-df-mode="requests" aria-pressed="false" data-i18n="insight.mode_requests">Request</button>
                </div>
              </div>
              <div id="df-prov-bars"></div>
            </div>
            <div class="card">
              <div class="ch">
                <span class="ch-title" data-i18n="insight.top_models">Model teratas</span>
                <div class="segmented" role="group">
                  <button type="button" class="seg-btn active" data-df-target="model" data-df-mode="tokens" aria-pressed="true" data-i18n="insight.mode_tokens">Token</button>
                  <button type="button" class="seg-btn" data-df-target="model" data-df-mode="requests" aria-pressed="false" data-i18n="insight.mode_requests">Request</button>
                </div>
              </div>
              <div id="df-model-bars"></div>
            </div>
          </div>
          <div class="card">
            <div class="ch">
              <span class="ch-title" data-i18n="insight.table_title">Rincian per model</span>
              <div class="segmented" role="group">
                <button type="button" class="seg-btn active" data-df-target="table" data-df-mode="tokens" aria-pressed="true" data-i18n="insight.mode_tokens">Token</button>
                <button type="button" class="seg-btn" data-df-target="table" data-df-mode="cost" aria-pressed="false" data-i18n="insight.mode_cost">Biaya</button>
              </div>
            </div>
            <div class="df-tbl-wrap">
              <table class="df-tbl">
                <thead><tr id="df-tbl-head"></tr></thead>
                <tbody id="df-tbl-body"></tbody>
              </table>
            </div>
          </div>
        </div>
        <div id="df-usage-logs" class="hidden">
          <label class="search" style="margin-bottom:10px;">
            <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.25"/><path d="m10.25 10.25 3.25 3.25"/></svg>
            <input type="search" id="df-log-search" placeholder="Filter model, akun, atau status…" data-i18n-placeholder="insight.log_search_ph" autocomplete="off" />
          </label>
          <div class="df-period-row" id="df-log-chips" role="group">
            <button type="button" class="df-chip active" data-df-logf="all" data-i18n="insight.log_all">Semua</button>
            <button type="button" class="df-chip" data-df-logf="pool" data-i18n="insight.log_pool">Pool</button>
            <button type="button" class="df-chip" data-df-logf="cached" data-i18n="insight.log_cached">Cached</button>
            <button type="button" class="df-chip" data-df-logf="err" data-i18n="insight.log_err">Error</button>
          </div>
          <div class="card" style="padding:8px 10px;" id="df-usage-logs-list"></div>
        </div>
      </div>

"""
    usage_anchor = """      <div class="usage-section-head">
        <span class="usage-section-title" data-i18n="usage.providers_heading">"""
    replace_once(tmpl, usage_anchor, insights_html + usage_anchor, "ui.tmpl.html add usage insights block")
    replace_once(
        tmpl,
        "  renderProviderUsageCards();\n  renderChart(state.chartRange",
        "  renderDfUsageInsights();\n  renderProviderUsageCards();\n  renderChart(state.chartRange",
        "ui.tmpl.html renderUsage calls renderDfUsageInsights",
    )
    with open(os.path.join(patch_dir, "driveflare_usage.js"), "r", encoding="utf-8") as f:
        usage_js = f.read()
    replace_once(
        tmpl,
        "/* ---------- Init ---------- */",
        usage_js + "\n/* ---------- Init ---------- */",
        "ui.tmpl.html inject driveflare_usage.js",
    )
    replace_once(
        tmpl,
        "  initDriveflareAppearance();\n",
        "  initDriveflareAppearance();\n  initDfUsageInsights();\n",
        "ui.tmpl.html wire initDfUsageInsights()",
    )
    with open(os.path.join(patch_dir, "driveflare_usage.css"), "r", encoding="utf-8") as f:
        usage_css = f.read()
    replace_once(
        tmpl,
        "\n</style>\n</head>",
        "\n" + usage_css + "\n</style>\n</head>",
        "ui.tmpl.html inject driveflare_usage.css",
    )
    with open(os.path.join(patch_dir, "driveflare_usage_locales.json"), "r", encoding="utf-8") as f:
        usage_locales = json.load(f)
    for code, additions in usage_locales.items():
        lp = os.path.join(root, "plugin/sidecars/byom_studio/src", code + ".json")
        with open(lp, "r", encoding="utf-8") as f:
            data = json.load(f)
        for k, v in additions.items():
            if k in data:
                raise RuntimeError(f"Duplicate locale key {k} in {code}.json")
            data[k] = v
        with open(lp, "w", encoding="utf-8") as f:
            json.dump(dict(sorted(data.items())), f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"OK: usage insights locale {code}.json (+{len(additions)} keys)")

    # 9. 9Router-style Bulk API Key Adder (Single | Bulk Add modal + card quick button)
    replace_once(
        tmpl,
        '          <button type="button" class="btn btn-primary btn-sm" id="btn-add-provider" data-i18n="provider.add_btn">Add provider</button>',
        '          <button type="button" class="btn btn-primary btn-sm" id="btn-add-provider" data-i18n="provider.add_btn">Add provider</button>\n'
        '          <button type="button" class="btn btn-sm" id="btn-bulk-add" data-i18n="bulk.open_btn">+ Tambah Massal</button>',
        "ui.tmpl.html add + Bulk keys button in Connect tab",
    )
    replace_once(
        tmpl,
        """          '<button type="button" class="btn btn-sm p-toggle">' + esc(settingsOpen ? t('common.close') : t('common.settings')) + '</button>' +""",
        """          (!isOAuth && p.api !== 'kiro' ? '<button type="button" class="btn btn-sm p-bulk" aria-label="' + esc(t('bulk.card_aria', { name: p.name || p.id })) + '">' + esc(t('bulk.card_btn')) + '</button>' : '') +\n          '<button type="button" class="btn btn-sm p-toggle">' + esc(settingsOpen ? t('common.close') : t('common.settings')) + '</button>' +""",
        "ui.tmpl.html add + Bulk button on API provider cards",
    )
    bulk_modal_html = """  <div class="df-bulk-scrim" id="df-bulk-scrim" hidden></div>
  <div class="df-bulk-modal" id="df-bulk-modal" role="dialog" aria-modal="true" aria-labelledby="df-bulk-title" hidden>
    <div class="df-bulk-head">
      <div class="df-bulk-title" id="df-bulk-title" data-i18n="bulk.title">Tambah API Key Massal</div>
      <button type="button" class="icon-btn sm" id="df-bulk-close" aria-label="Tutup jendela tambah massal" data-i18n-aria-label="bulk.close_aria">×</button>
    </div>
    <div class="df-bulk-mode" id="df-bulk-mode" role="group">
      <button type="button" class="df-bulk-mode-btn" data-df-bmode="single" aria-pressed="false" data-i18n="bulk.mode_single">Satu Key</button>
      <button type="button" class="df-bulk-mode-btn active" data-df-bmode="bulk" aria-pressed="true" data-i18n="bulk.mode_bulk">Tambah Massal</button>
    </div>
    <div class="grid-2" id="df-bulk-endpoint-grid">
      <div class="field span-2 hidden" id="df-bulk-custom-name-field">
        <label for="df-bulk-custom-name" data-i18n="hub.custom_name_label">Nama provider</label>
        <input type="text" id="df-bulk-custom-name" placeholder="cth. River AI" data-i18n-placeholder="hub.custom_name_ph" autocomplete="off" />
      </div>
      <div class="field">
        <label for="df-bulk-preset" data-i18n="bulk.preset_label">Provider / Preset</label>
        <select id="df-bulk-preset"></select>
      </div>
      <div class="field">
        <label for="df-bulk-api" data-i18n="bulk.api_label">Format API</label>
        <select id="df-bulk-api">
          <option value="openai-compatible">openai-compatible</option>
          <option value="openai-responses">openai-responses</option>
          <option value="anthropic-messages">anthropic-messages</option>
        </select>
      </div>
      <div class="field span-2">
        <label for="df-bulk-url" data-i18n="bulk.url_label">Base URL</label>
        <input type="text" id="df-bulk-url" placeholder="https://api.mistral.ai/v1" autocomplete="off" />
      </div>
    </div>
    <div id="df-bulk-single-pane" class="hidden">
      <div class="grid-2">
        <div class="field span-2">
          <label for="df-bulk-single-name" data-i18n="bulk.single_name_label">Nama tampilan (opsional)</label>
          <input type="text" id="df-bulk-single-name" placeholder="cth. Mistral | akun1@gmail.com" data-i18n-placeholder="bulk.single_name_ph" autocomplete="off" />
        </div>
        <div class="field span-2">
          <label for="df-bulk-single-key" data-i18n="bulk.single_key_label">API Key</label>
          <input type="password" id="df-bulk-single-key" placeholder="Tempel API key di sini…" data-i18n-placeholder="bulk.single_key_ph" autocomplete="off" />
        </div>
      </div>
    </div>
    <div id="df-bulk-multi-pane">
      <div class="df-bulk-hint" style="margin-bottom:8px;">
        <span data-i18n="bulk.hint_prefix">Satu key per baris. Format:</span>
        <code>name|apiKey</code>
        <span data-i18n="bulk.hint_or">atau cukup</span>
        <code>apiKey</code>
        <span data-i18n="bulk.hint_suffix">(nama otomatis berurutan).</span>
      </div>
      <textarea class="df-bulk-textarea" id="df-bulk-text" rows="5" spellcheck="false" autocomplete="off" placeholder="akun1@gmail.com|sk-key1&#10;akun2@gmail.com|sk-key2&#10;sk-key-saja-otomatis" data-i18n-placeholder="bulk.textarea_ph"></textarea>
    </div>
    <div class="df-bulk-meta">
      <span class="badge b-gray" id="df-bulk-count" data-i18n="bulk.count_zero">Belum ada key</span>
    </div>
    <div class="df-bulk-box">
      <div class="field" style="margin:0;">
        <label for="df-bulk-models" data-i18n="bulk.models_label">Model awal (opsional, pisah koma)</label>
        <div class="df-bulk-model-row">
          <input type="text" id="df-bulk-models" placeholder="cth. mistral-large-4, deepseek-v4-1-flash-1017, zai-glm-5-4" data-i18n-placeholder="bulk.models_ph" autocomplete="off" />
          <button type="button" class="btn btn-sm" id="df-bulk-fetch" data-i18n="bulk.fetch_btn">Ambil model</button>
        </div>
      </div>
      <div class="df-bulk-picker hidden" id="df-bulk-picker">
        <div class="df-bulk-picker-bar">
          <input type="search" id="df-bulk-model-filter" placeholder="Cari model… (cth. large-4, deepseek, glm-5)" data-i18n-placeholder="bulk.picker_search_ph" autocomplete="off" />
          <button type="button" class="ghost-btn sm" id="df-bulk-pick-all" data-i18n="bulk.picker_all">Pilih semua</button>
          <button type="button" class="ghost-btn sm" id="df-bulk-pick-clear" data-i18n="bulk.picker_clear">Bersihkan</button>
        </div>
        <div class="df-bulk-picker-meta">
          <span class="mut" id="df-bulk-picker-count"></span>
        </div>
        <div class="df-bulk-picker-list" id="df-bulk-picker-list"></div>
      </div>
      <label class="df-bulk-check">
        <input type="checkbox" id="df-bulk-hide-secondary" checked />
        <span data-i18n="bulk.hide_secondary">Sembunyikan akun cadangan (hidden) untuk Pool agar daftar model tidak duplikat</span>
      </label>
    </div>
    <div class="df-bulk-foot">
      <button type="button" class="btn btn-primary" id="df-bulk-submit" disabled data-i18n="bulk.submit">Tambah Semua Key</button>
      <button type="button" class="btn df-bulk-cancel" id="df-bulk-cancel" data-i18n="common.cancel">Batal</button>
    </div>
  </div>
"""
    replace_once(
        tmpl,
        '<div class="confirm-backdrop" id="confirm-backdrop" hidden>',
        bulk_modal_html + '<div class="confirm-backdrop" id="confirm-backdrop" hidden>',
        "ui.tmpl.html add Bulk API Keys modal",
    )
    with open(os.path.join(patch_dir, "driveflare_bulk_keys.css"), "r", encoding="utf-8") as f:
        bulk_css = f.read()
    replace_once(
        tmpl,
        "\n</style>\n</head>",
        "\n" + bulk_css + "\n</style>\n</head>",
        "ui.tmpl.html inject driveflare_bulk_keys.css",
    )
    with open(os.path.join(patch_dir, "driveflare_bulk_keys.js"), "r", encoding="utf-8") as f:
        bulk_js = f.read()
    replace_once(
        tmpl,
        "/* ---------- Init ---------- */",
        bulk_js + "\n/* ---------- Init ---------- */",
        "ui.tmpl.html inject driveflare_bulk_keys.js",
    )
    replace_once(
        tmpl,
        "  initDfUsageInsights();\n",
        "  initDfUsageInsights();\n  initDfBulkKeys();\n",
        "ui.tmpl.html wire initDfBulkKeys()",
    )
    with open(os.path.join(patch_dir, "driveflare_bulk_locales.json"), "r", encoding="utf-8") as f:
        bulk_locales = json.load(f)
    for code, additions in bulk_locales.items():
        lp = os.path.join(root, "plugin/sidecars/byom_studio/src", code + ".json")
        with open(lp, "r", encoding="utf-8") as f:
            data = json.load(f)
        for k, v in additions.items():
            if k in data:
                raise RuntimeError(f"Duplicate locale key {k} in {code}.json")
            data[k] = v
        with open(lp, "w", encoding="utf-8") as f:
            json.dump(dict(sorted(data.items())), f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"OK: bulk keys locale {code}.json (+{len(additions)} keys)")

    # 10. 9Router x Driveflare Connect Hub + Official Brand SVG Logos
    connect_hub_html = """      <div id="df-connect-hub">
        <div id="df-hub-list-view">
          <div class="df-hub-toolbar">
            <select class="df-hub-filter" id="df-hub-filter" aria-label="Filter kategori provider" data-i18n-aria-label="hub.filter_aria">
              <option value="all" data-i18n="hub.filter_all">Semua</option>
              <option value="connected" data-i18n="hub.filter_connected">Terhubung</option>
              <option value="custom" data-i18n="hub.filter_custom">Custom</option>
              <option value="apikey" data-i18n="hub.filter_apikey">API Key</option>
              <option value="oauth" data-i18n="hub.filter_oauth">OAuth</option>
            </select>
            <div class="df-hub-search">
              <svg viewBox="0 0 24 24" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>
              </svg>
              <input type="text" id="df-hub-search" placeholder="Cari provider…" data-i18n-placeholder="hub.search_ph" autocomplete="off" />
              <button type="button" class="df-hub-clear hidden" id="df-hub-search-clear" aria-label="Clear">×</button>
            </div>
          </div>
          <div id="df-hub-sections" style="margin-top:14px;"></div>
        </div>
        <div id="df-hub-detail-view" class="hidden" style="display:flex;flex-direction:column;gap:12px;"></div>
      </div>
      <div class="df-hub-scrim" id="df-hub-sheet-scrim" hidden></div>
      <div class="df-hub-sheet" id="df-hub-sheet" role="dialog" aria-modal="true" hidden></div>

"""
    replace_once(
        tmpl,
        '    <section class="panel" id="panel-connect" role="tabpanel" aria-labelledby="tabbtn-connect">\n',
        '    <section class="panel" id="panel-connect" role="tabpanel" aria-labelledby="tabbtn-connect">\n' + connect_hub_html,
        "ui.tmpl.html add 9Router Connect Hub container",
    )
    with open(os.path.join(patch_dir, "driveflare_connect_hub.css"), "r", encoding="utf-8") as f:
        hub_css = f.read()
    replace_once(
        tmpl,
        "\n</style>\n</head>",
        "\n" + hub_css + "\n</style>\n</head>",
        "ui.tmpl.html inject driveflare_connect_hub.css",
    )
    with open(os.path.join(patch_dir, "driveflare_connect_hub.js"), "r", encoding="utf-8") as f:
        hub_js = f.read()
    replace_once(
        tmpl,
        "/* ---------- Init ---------- */",
        hub_js + "\n/* ---------- Init ---------- */",
        "ui.tmpl.html inject driveflare_connect_hub.js",
    )
    replace_once(
        tmpl,
        "  initDfBulkKeys();\n",
        "  initDfBulkKeys();\n  initDfConnectHub();\n",
        "ui.tmpl.html wire initDfConnectHub()",
    )
    replace_once(
        tmpl,
        "  if (!(isBackgroundPoll && isConfirmOpen())) renderChatGPTAccounts();",
        "  if (!(isBackgroundPoll && isConfirmOpen())) renderChatGPTAccounts();\n  if (typeof renderDfConnectHub === 'function') renderDfConnectHub(isBackgroundPoll);",
        "ui.tmpl.html renderAll calls renderDfConnectHub",
    )
    replace_once(
        tmpl,
        "  renderModelCatalog();\n  renderProviders();",
        "  renderModelCatalog();\n  renderProviders();\n  if (typeof renderDfConnectHub === 'function') renderDfConnectHub(false);",
        "ui.tmpl.html setLang refreshes renderDfConnectHub",
    )
    with open(os.path.join(patch_dir, "driveflare_connect_locales.json"), "r", encoding="utf-8") as f:
        hub_locales = json.load(f)
    for code, additions in hub_locales.items():
        lp = os.path.join(root, "plugin/sidecars/byom_studio/src", code + ".json")
        with open(lp, "r", encoding="utf-8") as f:
            data = json.load(f)
        for k, v in additions.items():
            if k in data:
                raise RuntimeError(f"Duplicate locale key {k} in {code}.json")
            data[k] = v
        with open(lp, "w", encoding="utf-8") as f:
            json.dump(dict(sorted(data.items())), f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"OK: connect hub locale {code}.json (+{len(additions)} keys)")

    # 11. Build #13 Multi-Provider Image Generation Studio ("Studio Gambar" subtab in Lainnya)
    replace_once(
        tmpl,
        '        <button type="button" role="tab" id="subbtn-routing" class="subtab" data-sub="routing" aria-controls="sub-routing" aria-selected="false" tabindex="-1" data-i18n="nav.routing">Routing</button>',
        '        <button type="button" role="tab" id="subbtn-images" class="subtab" data-sub="images" aria-controls="sub-images" aria-selected="false" tabindex="-1" data-i18n="nav.images">Studio Gambar</button>\n'
        '        <button type="button" role="tab" id="subbtn-routing" class="subtab" data-sub="routing" aria-controls="sub-routing" aria-selected="false" tabindex="-1" data-i18n="nav.routing">Routing</button>',
        "ui.tmpl.html add Studio Gambar subtab button",
    )
    image_studio_html = """      <!-- SUBVIEW 2: IMAGE GENERATION STUDIO -->
      <div class="subview" id="sub-images" role="tabpanel" aria-labelledby="subbtn-images">
        <div class="df-img-wrap" id="df-img-studio-card">
          <div class="card">
            <div class="ch">
              <span class="ch-title"><span data-i18n="imggen.cfg_title">Mesin Gambar BYOM</span> <span class="badge b-gray" id="df-img-ready-badge">0 aktif</span></span>
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="mut mono" id="df-img-cfg-status"></span>
                <button type="button" class="btn btn-primary btn-sm" id="df-img-save-btn" data-i18n="imggen.save_btn">Simpan Default</button>
              </div>
            </div>
            <div class="mut" style="margin-bottom:10px;" data-i18n="imggen.cfg_desc">Pilih mesin pembuat gambar default untuk agent MCP (byom_generate_image) dan Studio.</div>
            <div class="df-img-pills" id="df-img-prov-pills"></div>
            <div class="divider"></div>
            <div class="grid-2" style="margin-top:8px;">
              <div class="field">
                <label for="rt-img-provider" data-i18n="imggen.provider_label">Provider gambar utama</label>
                <select id="rt-img-provider">
                  <option value="auto" data-i18n="imggen.opt_auto">Otomatis (Mistral FLUX → Codex → Fireworks → OpenAI)</option>
                  <option value="mistral" data-i18n="imggen.opt_mistral">Mistral AI (Black Forest Labs FLUX · Pool Multi-Akun)</option>
                  <option value="codex" data-i18n="imggen.opt_codex">ChatGPT Codex OAuth (gpt-image-2 · Buat &amp; Edit)</option>
                  <option value="fireworks" data-i18n="imggen.opt_fireworks">Fireworks AI (FLUX.1)</option>
                  <option value="openai" data-i18n="imggen.opt_openai">OpenAI Images (/v1/images/generations)</option>
                </select>
              </div>
              <div class="field">
                <label for="rt-fw-img-model" data-i18n="imggen.fw_model_label">Model gambar Fireworks AI</label>
                <select id="rt-fw-img-model">
                  <option value="flux-1-schnell-fp8" data-i18n="imggen.fw_schnell">FLUX.1 Schnell FP8 (cepat · 4 langkah)</option>
                  <option value="flux-1-dev-fp8" data-i18n="imggen.fw_dev">FLUX.1 Dev FP8 (detail tinggi · 28 langkah)</option>
                </select>
              </div>
            </div>
            <div class="toggle-row" style="margin-top:8px;">
              <div>
                <div class="toggle-label" data-i18n="imggen.fallback_label">Failover gambar otomatis</div>
                <div class="mut" data-i18n="imggen.fallback_desc">Otomatis pindah ke akun/provider gambar berikutnya saat kena limit 429 atau gangguan</div>
              </div>
              <label class="switch"><input type="checkbox" id="rt-img-fallback" checked aria-label="Automatic image failover" data-i18n-aria-label="imggen.fallback_label" /><span class="switch-track" aria-hidden="true"></span></label>
            </div>
            <div class="mut" style="margin-top:8px;" data-i18n="imggen.mcp_hint">Tips: Di chat Antigravity Dev, semua model otomatis bisa membuat &amp; mengedit gambar lewat tool MCP byom_generate_image.</div>
          </div>

          <div class="card">
            <div class="ch">
              <span class="ch-title" data-i18n="imggen.play_title">Playground Uji Buat Gambar</span>
            </div>
            <div class="mut" style="margin-bottom:10px;" data-i18n="imggen.play_desc">Uji langsung pembuatan gambar dari provider BYOM yang terhubung dan unduh hasilnya.</div>
            <div class="grid-2">
              <div class="field">
                <label for="df-img-play-provider" data-i18n="imggen.play_provider_label">Mesin uji</label>
                <select id="df-img-play-provider">
                  <option value="auto" data-i18n="imggen.opt_follow_default">Ikuti Default Routing</option>
                  <option value="mistral" data-i18n="imggen.opt_mistral">Mistral AI (Black Forest Labs FLUX · Pool Multi-Akun)</option>
                  <option value="codex" data-i18n="imggen.opt_codex">ChatGPT Codex OAuth (gpt-image-2 · Buat &amp; Edit)</option>
                  <option value="fireworks" data-i18n="imggen.opt_fireworks">Fireworks AI (FLUX.1)</option>
                  <option value="openai" data-i18n="imggen.opt_openai">OpenAI Images (/v1/images/generations)</option>
                </select>
              </div>
              <div class="field">
                <label data-i18n="imggen.aspect_label">Rasio aspek</label>
                <div class="df-img-ratios" id="df-img-ratios" role="group">
                  <button type="button" class="df-img-ratio-btn active" data-ratio="1:1" aria-pressed="true">1:1</button>
                  <button type="button" class="df-img-ratio-btn" data-ratio="16:9" aria-pressed="false">16:9</button>
                  <button type="button" class="df-img-ratio-btn" data-ratio="9:16" aria-pressed="false">9:16</button>
                  <button type="button" class="df-img-ratio-btn" data-ratio="4:3" aria-pressed="false">4:3</button>
                  <button type="button" class="df-img-ratio-btn" data-ratio="3:4" aria-pressed="false">3:4</button>
                </div>
              </div>
              <div class="field span-2">
                <label for="df-img-prompt" data-i18n="imggen.prompt_label">Deskripsi gambar (prompt)</label>
                <textarea id="df-img-prompt" rows="3" placeholder="cth. Ilustrasi kedai kopi futuristik di Jakarta saat senja…" data-i18n-placeholder="imggen.prompt_ph"></textarea>
              </div>
            </div>
            <div class="df-img-actions">
              <button type="button" class="btn btn-primary" id="df-img-gen-btn" data-i18n="imggen.gen_btn">🎨 Buat Gambar</button>
              <span class="mut mono" id="df-img-status"></span>
            </div>
            <div class="df-img-err hidden" id="df-img-err"></div>
            <div class="df-img-result hidden" id="df-img-result">
              <div class="df-img-frame"><img id="df-img-preview" alt="Generated BYOM image" /></div>
              <div class="df-img-meta-bar">
                <div class="df-img-meta-tags" id="df-img-meta"></div>
                <a class="btn btn-primary btn-sm" id="df-img-download" href="#" download="byom-image.png" data-i18n="imggen.download_btn">⬇ Unduh Gambar</a>
              </div>
              <div class="mut hidden" id="df-img-revised"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- SUBVIEW 3: ROUTING -->"""
    replace_once(
        tmpl,
        "      <!-- SUBVIEW 3: ROUTING -->",
        image_studio_html,
        "ui.tmpl.html add sub-images Studio Gambar subview",
    )
    replace_once(
        tmpl,
        "  $('#rt-provider-pool-sticky-wrap')?.classList?.toggle('hidden', poolStrat !== 'round-robin');",
        "  $('#rt-provider-pool-sticky-wrap')?.classList?.toggle('hidden', poolStrat !== 'round-robin');\n"
        "  if (typeof syncDfImageRoutingToForm === 'function') syncDfImageRoutingToForm(rt);",
        "ui.tmpl.html renderRoutingForm syncs image routing fields",
    )
    replace_once(
        tmpl,
        "    rt.providerPoolStickyLimit = parsedSticky;\n  }",
        "    rt.providerPoolStickyLimit = parsedSticky;\n  }\n"
        "  if (typeof collectDfImageRoutingFromForm === 'function') collectDfImageRoutingFromForm(rt);",
        "ui.tmpl.html collectRoutingAndSync collects image routing fields",
    )
    with open(os.path.join(patch_dir, "driveflare_image_gen.css"), "r", encoding="utf-8") as f:
        img_css = f.read()
    replace_once(
        tmpl,
        "\n</style>\n</head>",
        "\n" + img_css + "\n</style>\n</head>",
        "ui.tmpl.html inject driveflare_image_gen.css",
    )
    with open(os.path.join(patch_dir, "driveflare_image_gen.js"), "r", encoding="utf-8") as f:
        img_js = f.read()
    replace_once(
        tmpl,
        "/* ---------- Init ---------- */",
        img_js + "\n/* ---------- Init ---------- */",
        "ui.tmpl.html inject driveflare_image_gen.js",
    )
    replace_once(
        tmpl,
        "  initDfConnectHub();\n",
        "  initDfConnectHub();\n  initDfImageStudio();\n",
        "ui.tmpl.html wire initDfImageStudio()",
    )
    replace_once(
        tmpl,
        "  if (typeof renderDfConnectHub === 'function') renderDfConnectHub(isBackgroundPoll);",
        "  if (typeof renderDfConnectHub === 'function') renderDfConnectHub(isBackgroundPoll);\n"
        "  if (!isBackgroundPoll && typeof refreshDfImageProviders === 'function') refreshDfImageProviders();",
        "ui.tmpl.html renderAll refreshes image provider pills",
    )
    with open(os.path.join(patch_dir, "driveflare_image_locales.json"), "r", encoding="utf-8") as f:
        img_locales = json.load(f)
    for code, additions in img_locales.items():
        lp = os.path.join(root, "plugin/sidecars/byom_studio/src", code + ".json")
        with open(lp, "r", encoding="utf-8") as f:
            data = json.load(f)
        for k, v in additions.items():
            if k in data:
                raise RuntimeError(f"Duplicate locale key {k} in {code}.json")
            data[k] = v
        with open(lp, "w", encoding="utf-8") as f:
            json.dump(dict(sorted(data.items())), f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"OK: image studio locale {code}.json (+{len(additions)} keys)")


def patch_mcp(root: str) -> None:
    mcp_p = os.path.join(root, "internal/antigravity/mcp.go")
    old_list = (
        '\t\t\t\t\t\t\t"offset":     map[string]any{"type": "integer", "minimum": 0},\n'
        '\t\t\t\t\t\t\t"limit":      map[string]any{"type": "integer", "minimum": 1, "maximum": 100},\n'
        "\t\t\t\t\t\t}},\n"
        "\t\t\t\t\t},\n"
        "\t\t\t\t},"
    )
    new_list = (
        '\t\t\t\t\t\t\t"offset":     map[string]any{"type": "integer", "minimum": 0},\n'
        '\t\t\t\t\t\t\t"limit":      map[string]any{"type": "integer", "minimum": 1, "maximum": 100},\n'
        "\t\t\t\t\t\t}},\n"
        "\t\t\t\t\t},\n"
        "\t\t\t\t\tmcpGenerateImageToolDef(),\n"
        "\t\t\t\t},"
    )
    replace_once(mcp_p, old_list, new_list, "antigravity/mcp.go register byom_generate_image in tools/list")

    replace_once(
        mcp_p,
        "func handleMCPToolWithArgs(client *http.Client, baseURL, name string, args map[string]any) (string, bool) {\n\tendpoint := baseURL + \"/api/v1/overview\"",
        "func handleMCPToolWithArgs(client *http.Client, baseURL, name string, args map[string]any) (string, bool) {\n\tif name == \"byom_generate_image\" {\n\t\treturn handleMCPGenerateImage(baseURL, args)\n\t}\n\tendpoint := baseURL + \"/api/v1/overview\"",
        "antigravity/mcp.go dispatch byom_generate_image",
    )

    mcp_test_p = os.path.join(root, "internal/antigravity/mcp_test.go")
    replace_once(
        mcp_test_p,
        '\twantNames := []string{"byom_status", "byom_stats", "byom_routes", "byom_models"}',
        '\twantNames := []string{"byom_status", "byom_stats", "byom_routes", "byom_models", "byom_generate_image"}',
        "antigravity/mcp_test.go include byom_generate_image in wantNames",
    )


def patch_protocol_schema(root: str) -> None:
    """Backports minhdevtry/agy-byom PR #133: avoid injecting empty properties:{}
    into nested free-form object schemas such as call_mcp_tool.Arguments."""
    tr_p = os.path.join(root, "internal/protocol/translate_req.go")
    old_fn = (
        "func normalizeJSONSchema(in map[string]any) map[string]any {\n"
        "\tif in == nil {\n"
        "\t\treturn nil\n"
        "\t}\n"
        "\tout := make(map[string]any, len(in))\n"
        "\tfor k, v := range in {\n"
        '\t\tif k == "$schema" {\n'
        "\t\t\tcontinue\n"
        "\t\t}\n"
        '\t\tif k == "type" {\n'
        "\t\t\tif s, ok := v.(string); ok {\n"
        "\t\t\t\tout[k] = strings.ToLower(s)\n"
        "\t\t\t\tcontinue\n"
        "\t\t\t}\n"
        "\t\t}\n"
        "\t\tif isSchemaIntKeyword(k) {\n"
        "\t\t\tif s, ok := v.(string); ok {\n"
        "\t\t\t\tif n, err := strconv.ParseInt(strings.TrimSpace(s), 10, 64); err == nil {\n"
        "\t\t\t\t\tout[k] = n\n"
        "\t\t\t\t\tcontinue\n"
        "\t\t\t\t}\n"
        "\t\t\t}\n"
        "\t\t}\n"
        "\t\tswitch typed := v.(type) {\n"
        "\t\tcase map[string]any:\n"
        "\t\t\tout[k] = normalizeJSONSchema(typed)\n"
        "\t\tcase []any:\n"
        "\t\t\tarr := make([]any, len(typed))\n"
        "\t\t\tfor i, elem := range typed {\n"
        "\t\t\t\tif m, ok := elem.(map[string]any); ok {\n"
        "\t\t\t\t\tarr[i] = normalizeJSONSchema(m)\n"
        "\t\t\t\t} else {\n"
        "\t\t\t\t\tarr[i] = elem\n"
        "\t\t\t\t}\n"
        "\t\t\t}\n"
        "\t\t\tout[k] = arr\n"
        "\t\tdefault:\n"
        "\t\t\tout[k] = v\n"
        "\t\t}\n"
        "\t}\n"
        '\tif t, _ := out["type"].(string); t == "object" {\n'
        '\t\tif _, hasProps := out["properties"]; !hasProps {\n'
        '\t\t\tout["properties"] = map[string]any{}\n'
        "\t\t}\n"
        "\t}\n"
        "\treturn out\n"
        "}"
    )
    new_fn = (
        "func normalizeJSONSchema(in map[string]any) map[string]any {\n"
        "\treturn normalizeJSONSchemaNode(in, true)\n"
        "}\n\n"
        "func normalizeJSONSchemaNode(in map[string]any, isRoot bool) map[string]any {\n"
        "\tif in == nil {\n"
        "\t\treturn nil\n"
        "\t}\n"
        "\tout := make(map[string]any, len(in))\n"
        "\tfor k, v := range in {\n"
        '\t\tif k == "$schema" {\n'
        "\t\t\tcontinue\n"
        "\t\t}\n"
        '\t\tif k == "type" {\n'
        "\t\t\tif s, ok := v.(string); ok {\n"
        "\t\t\t\tout[k] = strings.ToLower(s)\n"
        "\t\t\t\tcontinue\n"
        "\t\t\t}\n"
        "\t\t}\n"
        "\t\tif isSchemaIntKeyword(k) {\n"
        "\t\t\tif s, ok := v.(string); ok {\n"
        "\t\t\t\tif n, err := strconv.ParseInt(strings.TrimSpace(s), 10, 64); err == nil {\n"
        "\t\t\t\t\tout[k] = n\n"
        "\t\t\t\t\tcontinue\n"
        "\t\t\t\t}\n"
        "\t\t\t}\n"
        "\t\t}\n"
        "\t\tswitch typed := v.(type) {\n"
        "\t\tcase map[string]any:\n"
        "\t\t\tout[k] = normalizeJSONSchemaNode(typed, false)\n"
        "\t\tcase []any:\n"
        "\t\t\tarr := make([]any, len(typed))\n"
        "\t\t\tfor i, elem := range typed {\n"
        "\t\t\t\tif m, ok := elem.(map[string]any); ok {\n"
        "\t\t\t\t\tarr[i] = normalizeJSONSchemaNode(m, false)\n"
        "\t\t\t\t} else {\n"
        "\t\t\t\t\tarr[i] = elem\n"
        "\t\t\t\t}\n"
        "\t\t\t}\n"
        "\t\t\tout[k] = arr\n"
        "\t\tdefault:\n"
        "\t\t\tout[k] = v\n"
        "\t\t}\n"
        "\t}\n"
        "\tif isRoot {\n"
        '\t\tif t, _ := out["type"].(string); t == "object" {\n'
        '\t\t\tif _, hasProps := out["properties"]; !hasProps {\n'
        '\t\t\t\tout["properties"] = map[string]any{}\n'
        "\t\t\t}\n"
        "\t\t}\n"
        "\t}\n"
        "\treturn out\n"
        "}"
    )
    replace_once(tr_p, old_fn, new_fn, "protocol/translate_req.go backport PR #133 normalizeJSONSchemaNode")

    ta_test_p = os.path.join(root, "internal/protocol/tool_args_test.go")
    old_test_tail = (
        '\tif _, ok := back["Arguments"].(map[string]any); !ok {\n'
        '\t\tt.Fatalf("normalized args do not round-trip as an object: %s", b)\n'
        "\t}\n"
        "}"
    )
    new_test_tail = (
        old_test_tail
        + "\n\n"
        + "func TestNormalizeJSONSchemaPreservesNestedFreeFormObject(t *testing.T) {\n"
        '\trootEmpty := normalizeJSONSchema(map[string]any{"type": "OBJECT"})\n'
        '\tif props, ok := rootEmpty["properties"].(map[string]any); !ok || len(props) != 0 {\n'
        '\t\tt.Fatalf("expected root empty object to get properties:{}, got %#v", rootEmpty)\n'
        "\t}\n"
        "\tin := map[string]any{\n"
        '\t\t"type": "OBJECT",\n'
        '\t\t"properties": map[string]any{\n'
        '\t\t\t"ServerName": map[string]any{"type": "STRING"},\n'
        '\t\t\t"ToolName":   map[string]any{"type": "STRING"},\n'
        '\t\t\t"Arguments":  map[string]any{"type": "OBJECT", "description": "Arguments to pass to the tool."},\n'
        "\t\t},\n"
        '\t\t"required": []any{"ServerName", "ToolName", "Arguments"},\n'
        "\t}\n"
        "\tgot := normalizeJSONSchema(in)\n"
        '\tprops := got["properties"].(map[string]any)\n'
        '\targSchema := props["Arguments"].(map[string]any)\n'
        '\tif argSchema["type"] != "object" {\n'
        '\t\tt.Fatalf("expected lowercase type object, got %#v", argSchema["type"])\n'
        "\t}\n"
        '\tif _, hasProps := argSchema["properties"]; hasProps {\n'
        '\t\tt.Fatalf("nested free-form object must not get synthesized empty properties, got %#v", argSchema)\n'
        "\t}\n"
        "}"
    )
    replace_once(ta_test_p, old_test_tail, new_test_tail, "protocol/tool_args_test.go add PR #133 regression test")


def main() -> None:
    if len(sys.argv) != 3:
        print(f"Usage: {sys.argv[0]} <patches_byom_dir> <agy_byom_repo_dir>", file=sys.stderr)
        sys.exit(2)
    patch_dir = os.path.abspath(sys.argv[1])
    repo_dir = os.path.abspath(sys.argv[2])

    shutil.copy2(os.path.join(patch_dir, "android_dns_fix.go"), os.path.join(repo_dir, "cmd/agy-byom/android_dns_fix.go"))
    shutil.copy2(os.path.join(patch_dir, "provider_pool.go"), os.path.join(repo_dir, "internal/router/provider_pool.go"))
    shutil.copy2(os.path.join(patch_dir, "provider_pool_test.go"), os.path.join(repo_dir, "internal/router/provider_pool_test.go"))
    shutil.copy2(os.path.join(patch_dir, "studio_nav_test.go"), os.path.join(repo_dir, "internal/server/studio_nav_test.go"))
    shutil.copy2(os.path.join(patch_dir, "inflight_broker.go"), os.path.join(repo_dir, "internal/server/inflight_broker.go"))
    shutil.copy2(os.path.join(patch_dir, "inflight_broker_test.go"), os.path.join(repo_dir, "internal/server/inflight_broker_test.go"))
    shutil.copy2(os.path.join(patch_dir, "image_gen.go"), os.path.join(repo_dir, "internal/server/image_gen.go"))
    shutil.copy2(os.path.join(patch_dir, "image_gen_test.go"), os.path.join(repo_dir, "internal/server/image_gen_test.go"))
    shutil.copy2(os.path.join(patch_dir, "mcp_image.go"), os.path.join(repo_dir, "internal/antigravity/mcp_image.go"))
    shutil.copy2(os.path.join(patch_dir, "mcp_image_test.go"), os.path.join(repo_dir, "internal/antigravity/mcp_image_test.go"))
    print("OK: copied Go files (android_dns_fix, provider_pool, studio_nav, inflight_broker, image_gen, mcp_image)")

    patch_types(repo_dir)
    patch_validate(repo_dir)
    patch_breaker(repo_dir)
    patch_router(repo_dir)
    patch_server_studio_nav(repo_dir)
    patch_protocol_schema(repo_dir)
    patch_mcp(repo_dir)
    patch_studio_ui(repo_dir, patch_dir)
    print("ALL BYOM PATCHES APPLIED CLEANLY")


if __name__ == "__main__":
    main()
