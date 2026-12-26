package router

import (
	"testing"
	"time"

	"agy-byom/internal/config"
	"agy-byom/internal/protocol"
)

func makeMistralPoolConfig(strategy string, sticky int, globalFallback bool) config.Config {
	cfg := config.DefaultConfig()
	cfg.Routing.ProviderPoolStrategy = strategy
	cfg.Routing.ProviderPoolStickyLimit = sticky
	cfg.Routing.FallbackEnabled = globalFallback
	cfg.Routing.FallbackOrder = nil
	cfg.Routing.BackgroundGuard = false
	cfg.Routing.MultimodalAutoRoute = false
	cfg.Providers = []config.ProviderConfig{
		{
			ID:       "mistral",
			Name:     "Mistral 1",
			Enabled:  true,
			API:      "openai-compatible",
			BaseURL:  "https://api.mistral.ai/v1",
			AuthType: "bearer",
			APIKey:   config.SecretString("sk-test-1"),
			Models: []config.ModelConfig{
				{ID: "zai-glm-5-4", Alias: "zai-glm-5-4", Name: "zai-glm-5-4", Enabled: true, Inputs: []string{"text"}, ContextWindow: 1048576, MaxTokens: 16384, DefaultMaxOut: 8192},
				{ID: "mistral-large-4", Alias: "mistral-large-4", Name: "mistral-large-4", Enabled: true, Inputs: []string{"text"}, ContextWindow: 1048576, MaxTokens: 16384, DefaultMaxOut: 8192},
			},
		},
		{
			ID:       "mistral-2",
			Name:     "Mistral 2",
			Enabled:  true,
			API:      "openai-compatible",
			BaseURL:  "https://api.mistral.ai/v1",
			AuthType: "bearer",
			APIKey:   config.SecretString("sk-test-2"),
			Models: []config.ModelConfig{
				// hidden:true keeps the secondary account out of the Antigravity picker
				// while still participating in pool rotation and same-model failover.
				{ID: "zai-glm-5-4", Alias: "zai-glm-5-4-2", Name: "zai-glm-5-4", Enabled: true, Hidden: true, Inputs: []string{"text"}, ContextWindow: 1048576, MaxTokens: 16384, DefaultMaxOut: 8192},
			},
		},
		{
			ID:       "fireworks",
			Name:     "Fireworks",
			Enabled:  true,
			API:      "openai-compatible",
			BaseURL:  "https://api.fireworks.ai/inference/v1",
			AuthType: "bearer",
			APIKey:   config.SecretString("fw-test"),
			Models: []config.ModelConfig{
				{ID: "accounts/fireworks/models/glm-5p4", Alias: "fw-glm", Name: "GLM 5.4", Enabled: true, Inputs: []string{"text"}, ContextWindow: 1048576, MaxTokens: 16384, DefaultMaxOut: 8192},
			},
		},
	}
	return cfg
}

func TestProviderPoolOffPreservesLegacyBehavior(t *testing.T) {
	cfg := makeMistralPoolConfig("off", 1, false)
	guard := NewGuard(cfg.Guardrails)

	for i := 0; i < 4; i++ {
		plan, err := Resolve(cfg, "zai-glm-5-4", protocol.RequestSignals{}, guard)
		if err != nil {
			t.Fatalf("Resolve failed: %v", err)
		}
		if plan.Primary.Provider.ID != "mistral" {
			t.Fatalf("iter %d: expected mistral when pool is off, got %s", i, plan.Primary.Provider.ID)
		}
		if len(plan.Fallbacks) != 0 {
			t.Fatalf("iter %d: expected no fallbacks when both pool and global fallback are off, got %d", i, len(plan.Fallbacks))
		}
	}
}

func TestProviderPoolRoundRobinStickyRotation(t *testing.T) {
	cfg := makeMistralPoolConfig("round-robin", 2, false)
	guard := NewGuard(cfg.Guardrails)

	wantProviders := []string{"mistral", "mistral", "mistral-2", "mistral-2", "mistral", "mistral"}
	for i, want := range wantProviders {
		plan, err := Resolve(cfg, "zai-glm-5-4", protocol.RequestSignals{}, guard)
		if err != nil {
			t.Fatalf("iter %d: Resolve failed: %v", i, err)
		}
		if plan.Primary.Provider.ID != want {
			t.Fatalf("iter %d: got provider %q, want %q", i, plan.Primary.Provider.ID, want)
		}
		if plan.Primary.Reason != "pool:round-robin" {
			t.Fatalf("iter %d: got reason %q, want pool:round-robin", i, plan.Primary.Reason)
		}
		if len(plan.Fallbacks) != 1 {
			t.Fatalf("iter %d: expected exactly 1 same-model sibling fallback, got %d", i, len(plan.Fallbacks))
		}
		if plan.Fallbacks[0].Model.ID != "zai-glm-5-4" || plan.Fallbacks[0].Provider.ID == want {
			t.Fatalf("iter %d: unexpected fallback %+v", i, plan.Fallbacks[0].Ref)
		}
	}
}

func TestProviderPoolStickyOneAlternatesEveryRequest(t *testing.T) {
	cfg := makeMistralPoolConfig("round-robin", 1, false)
	guard := NewGuard(cfg.Guardrails)

	want := []string{"mistral", "mistral-2", "mistral", "mistral-2"}
	for i, w := range want {
		plan, err := Resolve(cfg, "zai-glm-5-4", protocol.RequestSignals{}, guard)
		if err != nil {
			t.Fatalf("iter %d: Resolve failed: %v", i, err)
		}
		if plan.Primary.Provider.ID != w {
			t.Fatalf("iter %d: got %q, want %q", i, plan.Primary.Provider.ID, w)
		}
	}
}

func TestProviderPoolFillFirstSameModelFailoverEvenWhenGlobalFallbackOff(t *testing.T) {
	cfg := makeMistralPoolConfig("fill-first", 3, false)
	guard := NewGuard(cfg.Guardrails)

	for i := 0; i < 3; i++ {
		plan, err := Resolve(cfg, "zai-glm-5-4", protocol.RequestSignals{}, guard)
		if err != nil {
			t.Fatalf("Resolve failed: %v", err)
		}
		if plan.Primary.Provider.ID != "mistral" || plan.Primary.Reason != "pool:fill-first" {
			t.Fatalf("iter %d: got primary %s (%s)", i, plan.Primary.Ref, plan.Primary.Reason)
		}
		if len(plan.Fallbacks) != 1 || plan.Fallbacks[0].Ref != "mistral-2/zai-glm-5-4" {
			t.Fatalf("iter %d: expected only mistral-2/zai-glm-5-4 fallback, got %v", i, plan.Fallbacks)
		}
	}

	// Single-account model (mistral-large-4 only on mistral) must stay untouched.
	singlePlan, err := Resolve(cfg, "mistral-large-4", protocol.RequestSignals{}, guard)
	if err != nil {
		t.Fatalf("Resolve mistral-large-4 failed: %v", err)
	}
	if singlePlan.Primary.Ref != "mistral/mistral-large-4" || len(singlePlan.Fallbacks) != 0 {
		t.Fatalf("single-account model unexpectedly pooled: primary=%s fallbacks=%d", singlePlan.Primary.Ref, len(singlePlan.Fallbacks))
	}
}

func TestProviderPoolSkipsCoolingWithoutLeakingHalfOpenProbe(t *testing.T) {
	cfg := makeMistralPoolConfig("round-robin", 1, false)
	cfg.Guardrails.BreakerFailureLimit = 1
	cfg.Guardrails.BreakerCooldownSec = 30
	guard := NewGuard(cfg.Guardrails)

	// Trip mistral breaker -> pool must route directly to healthy mistral-2.
	guard.RecordFailure("mistral", "429 rate limited")
	if guard.IsProviderReady("mistral") {
		t.Fatal("expected mistral to be cooling after breaker trip")
	}
	plan, err := Resolve(cfg, "zai-glm-5-4", protocol.RequestSignals{}, guard)
	if err != nil {
		t.Fatalf("Resolve failed: %v", err)
	}
	if plan.Primary.Provider.ID != "mistral-2" {
		t.Fatalf("expected healthy mistral-2 when mistral is cooling, got %s", plan.Primary.Provider.ID)
	}

	// Simulate cooldown expiry (half-open state) and verify IsProviderReady does NOT
	// consume the single half-open probe slot (b.probing must remain false).
	guard.mu.Lock()
	guard.breakers["mistral"].openUntil = time.Now().Add(-time.Second)
	guard.mu.Unlock()

	if !guard.IsProviderReady("mistral") {
		t.Fatal("expected mistral to report ready once openUntil passed")
	}
	guard.mu.Lock()
	probingAfterRead := guard.breakers["mistral"].probing
	guard.mu.Unlock()
	if probingAfterRead {
		t.Fatal("IsProviderReady must be read-only and never set probing=true")
	}
}

func TestProviderPoolIgnoresChatGPTOAuth(t *testing.T) {
	cfg := config.DefaultConfig()
	cfg.Routing.ProviderPoolStrategy = "round-robin"
	cfg.Routing.ProviderPoolStickyLimit = 1
	cfg.Routing.FallbackEnabled = false
	cfg.Providers = []config.ProviderConfig{
		{
			ID:       "chatgpt-1",
			Name:     "ChatGPT 1",
			Enabled:  true,
			API:      "openai-responses",
			BaseURL:  "https://api.openai.com/v1",
			AuthType: "chatgpt-oauth",
			Models:   []config.ModelConfig{{ID: "gpt-6.2-sol", Alias: "gpt-6.2-sol", Name: "GPT-6.2-Sol", Enabled: true, Inputs: []string{"text"}}},
		},
		{
			ID:       "chatgpt-2",
			Name:     "ChatGPT 2",
			Enabled:  true,
			API:      "openai-responses",
			BaseURL:  "https://api.openai.com/v1",
			AuthType: "chatgpt-oauth",
			Models:   []config.ModelConfig{{ID: "gpt-6.2-sol", Alias: "gpt-6.2-sol-2", Name: "GPT-6.2-Sol", Enabled: true, Hidden: true, Inputs: []string{"text"}}},
		},
	}
	guard := NewGuard(cfg.Guardrails)
	for i := 0; i < 3; i++ {
		plan, err := Resolve(cfg, "gpt-6.2-sol", protocol.RequestSignals{}, guard)
		if err != nil {
			t.Fatalf("Resolve failed: %v", err)
		}
		if plan.Primary.Provider.ID != "chatgpt-1" || plan.Primary.Reason != "direct" {
			t.Fatalf("chatgpt-oauth should bypass API provider pool, got %s (%s)", plan.Primary.Provider.ID, plan.Primary.Reason)
		}
	}
}

func TestProviderPoolConfigValidation(t *testing.T) {
	for _, valid := range []string{"", "off", "fill-first", "round-robin", "ROUND-ROBIN"} {
		cfg := makeMistralPoolConfig(valid, 3, false)
		if err := config.ValidateConfig(&cfg); err != nil {
			t.Fatalf("expected strategy %q to be valid, got error: %v", valid, err)
		}
	}

	badStrategy := makeMistralPoolConfig("random", 3, false)
	if err := config.ValidateConfig(&badStrategy); err == nil {
		t.Fatal("expected invalid providerPoolStrategy to fail validation")
	}

	badStickyHigh := makeMistralPoolConfig("round-robin", 51, false)
	if err := config.ValidateConfig(&badStickyHigh); err == nil {
		t.Fatal("expected providerPoolStickyLimit=51 to fail validation")
	}

	badStickyNeg := makeMistralPoolConfig("round-robin", -1, false)
	if err := config.ValidateConfig(&badStickyNeg); err == nil {
		t.Fatal("expected negative providerPoolStickyLimit to fail validation")
	}
}
