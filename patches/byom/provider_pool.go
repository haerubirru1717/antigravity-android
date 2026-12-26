package router

import (
	"strings"

	"agy-byom/internal/config"
	"agy-byom/internal/protocol"
)

const (
	ProviderPoolStrategyOff        = "off"
	ProviderPoolStrategyFillFirst  = "fill-first"
	ProviderPoolStrategyRoundRobin = "round-robin"
	DefaultProviderPoolStickyLimit = 3
)

type poolCursor struct {
	index     int
	usedCount int
}

// NormalizeProviderPoolStrategy returns the canonical pool strategy ("off",
// "fill-first", or "round-robin"). Empty defaults to "off" so existing configs
// stay 100% backward compatible.
func NormalizeProviderPoolStrategy(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case ProviderPoolStrategyFillFirst:
		return ProviderPoolStrategyFillFirst
	case ProviderPoolStrategyRoundRobin:
		return ProviderPoolStrategyRoundRobin
	default:
		return ProviderPoolStrategyOff
	}
}

func normalizeProviderPoolStickyLimit(limit int) int {
	if limit <= 0 {
		return DefaultProviderPoolStickyLimit
	}
	if limit > 50 {
		return 50
	}
	return limit
}

func providerPoolGroupKey(p config.ProviderConfig) string {
	api := strings.ToLower(strings.TrimSpace(p.API))
	auth := strings.ToLower(strings.TrimSpace(p.AuthType))
	base := strings.TrimRight(strings.ToLower(strings.TrimSpace(p.BaseURL)), "/")
	return api + "|" + auth + "|" + base
}

// applyProviderPool rotates across enabled sibling providers that share the
// exact same endpoint (BaseURL + API + AuthType) and upstream Model.ID (such as
// mistral + mistral-2 + mistral-3). Sibling models with hidden:true remain
// eligible so secondary accounts stay out of the Antigravity model picker while
// participating in sticky round-robin rotation and same-model 429 failover.
func applyProviderPool(
	cfg config.Config,
	primary *ResolvedTarget,
	sig protocol.RequestSignals,
	guard *Guard,
) (*ResolvedTarget, []ResolvedTarget) {
	if primary == nil {
		return nil, nil
	}
	strategy := NormalizeProviderPoolStrategy(cfg.Routing.ProviderPoolStrategy)
	if strategy == ProviderPoolStrategyOff {
		return primary, nil
	}
	// Never interfere with ChatGPT OAuth's own native multi-account pool.
	if strings.EqualFold(strings.TrimSpace(primary.Provider.AuthType), "chatgpt-oauth") {
		return primary, nil
	}

	groupKey := providerPoolGroupKey(primary.Provider)
	if groupKey == "||" {
		return primary, nil
	}

	var siblings []ResolvedTarget
	for _, p := range cfg.Providers {
		if !p.Enabled || providerPoolGroupKey(p) != groupKey {
			continue
		}
		for _, m := range p.Models {
			if !m.Enabled || m.ID != primary.Model.ID {
				continue
			}
			if sig.HasVideo && !m.SupportsMedia("video") {
				continue
			}
			if sig.HasImage && !m.SupportsMedia("image") {
				continue
			}
			siblings = append(siblings, ResolvedTarget{
				Provider:       p,
				Model:          m,
				Ref:            p.ID + "/" + m.ID,
				Reason:         primary.Reason,
				EffortOverride: primary.EffortOverride,
				SubagentMode:   primary.SubagentMode,
				SkipCache:      primary.SkipCache,
			})
			break
		}
	}
	if len(siblings) < 2 {
		return primary, nil
	}

	var ready, cooling []ResolvedTarget
	for _, s := range siblings {
		if guard == nil || guard.IsProviderReady(s.Provider.ID) {
			ready = append(ready, s)
		} else {
			cooling = append(cooling, s)
		}
	}

	candidates := ready
	if len(candidates) == 0 {
		// All siblings are currently cooling down; fall back to full list so
		// upstream error reporting still works deterministically.
		candidates = siblings
		cooling = nil
	}

	stickyLimit := normalizeProviderPoolStickyLimit(cfg.Routing.ProviderPoolStickyLimit)
	poolKey := groupKey + "|" + primary.Model.ID
	chosenIdx := 0
	if guard != nil {
		chosenIdx = guard.SelectPoolIndex(poolKey, len(candidates), strategy, stickyLimit)
	}

	chosen := candidates[chosenIdx]
	chosen.Reason = "pool:" + strategy

	var siblingFallbacks []ResolvedTarget
	for step := 1; step < len(candidates); step++ {
		fb := candidates[(chosenIdx+step)%len(candidates)]
		fb.Reason = "pool:failover"
		siblingFallbacks = append(siblingFallbacks, fb)
	}
	for _, fb := range cooling {
		fb.Reason = "pool:failover"
		siblingFallbacks = append(siblingFallbacks, fb)
	}

	return &chosen, siblingFallbacks
}
