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
        "}"
    )
    replace_once(p, old, new, "config/types.go RoutingConfig pool fields")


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
        "\t}"
    )
    replace_once(p, old, new, "config/validate.go providerPool validation")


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
        '\t// Gemini wire proxy endpoints\n'
        '\ts.mux.HandleFunc("/studio", s.protectStudioNavigation(s.handleStudioUI))\n'
        '\ts.mux.HandleFunc("/studio/", s.protectStudioNavigation(s.handleStudioUI))'
    )
    replace_once(p, old, new, "server/server.go protectStudioNavigation routes")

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


def patch_studio_ui(root: str) -> None:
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

    # 5. Update all 3 locale files cleanly (required by scripts/build_studio.mjs & studio_i18n_test.go)
    locales = {
        "en.json": {
            "routing.provider_pool_label": "API provider multi-account pool",
            "routing.provider_pool_off": "Off (standard)",
            "routing.provider_pool_fill_first": "Fill first (same-model failover)",
            "routing.provider_pool_round_robin": "Round-robin (sticky rotation)",
            "routing.provider_pool_sticky": "Sticky requests per account",
            "routing.provider_pool_sticky_title": "Consecutive requests per account before rotating (1–50)",
            "routing.provider_pool_desc": "Automatically pools enabled API-key providers sharing the same endpoint and model ID (including hidden secondary accounts) for sticky rotation and same-model 429 failover.",
        },
        "vi.json": {
            "routing.provider_pool_label": "Nhóm nhiều tài khoản API",
            "routing.provider_pool_off": "Tắt (mặc định)",
            "routing.provider_pool_fill_first": "Dùng hết từng tài khoản (dự phòng cùng model)",
            "routing.provider_pool_round_robin": "Xoay vòng (round-robin theo lượt)",
            "routing.provider_pool_sticky": "Số lượt liên tiếp mỗi tài khoản",
            "routing.provider_pool_sticky_title": "Số yêu cầu liên tiếp trên mỗi tài khoản trước khi xoay vòng (1–50)",
            "routing.provider_pool_desc": "Tự động gộp các nhà cung cấp API key có cùng endpoint và model ID (gồm cả tài khoản phụ đang ẩn) để xoay vòng và tự động chuyển dự phòng cùng model khi gặp 429.",
        },
        "zh.json": {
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
    print("OK: copied Go files (android_dns_fix.go, provider_pool.go, provider_pool_test.go, studio_nav_test.go)")

    patch_types(repo_dir)
    patch_validate(repo_dir)
    patch_breaker(repo_dir)
    patch_router(repo_dir)
    patch_server_studio_nav(repo_dir)
    patch_studio_ui(repo_dir)
    print("ALL BYOM PATCHES APPLIED CLEANLY")


if __name__ == "__main__":
    main()
