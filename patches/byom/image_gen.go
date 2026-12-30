package server

import (
	"bufio"
	"bytes"
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"

	"agy-byom/internal/auth"
	"agy-byom/internal/config"
	"agy-byom/internal/telemetry"
)

const (
	maxImageGenerateReqBytes = 25 << 20 // 25 MB request ceiling (fits reference inputImages)
	maxImageUpstreamBytes    = 32 << 20 // 32 MB upstream image/JSON ceiling
	maxCodexSSELineBytes     = 32 << 20 // 32 MB single SSE line ceiling for gpt-image-2 base64
	imageUpstreamTimeout     = 175 * time.Second

	defaultFireworksImageModel = "flux-1-schnell-fp8"
)

var mistralSignedImageURLRe = regexp.MustCompile(`(?i)https?://[^\s)"'<>]+\.(?:jpg|jpeg|png|webp)(?:\?[^\s)"'<>]+)?`)

type ImageInput struct {
	MimeType string `json:"mimeType,omitempty"`
	Data     string `json:"data"`
}

type ImageGenerateRequest struct {
	Prompt          string       `json:"prompt"`
	Provider        string       `json:"provider,omitempty"`        // "", "auto", "mistral", "codex", "fireworks", "openai"
	AspectRatio     string       `json:"aspectRatio,omitempty"`     // "1:1", "16:9", "9:16", "4:3", "3:4"
	Size            string       `json:"size,omitempty"`            // optional OpenAI size override
	OutputFormat    string       `json:"outputFormat,omitempty"`    // "png", "jpeg", "webp"
	FireworksModel  string       `json:"fireworksModel,omitempty"`  // "flux-1-schnell-fp8" | "flux-1-dev-fp8"
	FallbackEnabled *bool        `json:"fallbackEnabled,omitempty"` // optional per-request override
	InputImages     []ImageInput `json:"inputImages,omitempty"`     // optional reference images for editing
}

type ImageGenerateResponse struct {
	OK            bool   `json:"ok"`
	ProviderID    string `json:"providerId"`
	AccountID     string `json:"accountId,omitempty"`
	Engine        string `json:"engine"`
	Model         string `json:"model"`
	MimeType      string `json:"mimeType"`
	ImageBase64   string `json:"imageBase64"`
	Bytes         int    `json:"bytes"`
	LatencyMs     int64  `json:"latencyMs"`
	RevisedPrompt string `json:"revisedPrompt,omitempty"`
	RouteReason   string `json:"routeReason"`
	FallbackUsed  bool   `json:"fallbackUsed,omitempty"`
}

type ImageProviderSummary struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Ready        bool   `json:"ready"`
	Accounts     int    `json:"accounts"`
	SupportsEdit bool   `json:"supportsEdit"`
	Model        string `json:"model"`
}

type imageEngineResult struct {
	providerID    string
	accountID     string
	engine        string
	model         string
	mimeType      string
	rawBytes      []byte
	revisedPrompt string
	statusCode    int
}

type imageAttemptError struct {
	engine     string
	providerID string
	status     int
	err        error
}

func (e *imageAttemptError) Error() string {
	if e.providerID != "" {
		return fmt.Sprintf("%s (%s): %v", e.engine, e.providerID, e.err)
	}
	return fmt.Sprintf("%s: %v", e.engine, e.err)
}

func (s *Server) imageHTTPClient() *http.Client {
	if s.httpClient != nil {
		return s.httpClient
	}
	return http.DefaultClient
}

func newImageReqID() string {
	var b [8]byte
	if _, err := rand.Read(b[:]); err != nil {
		return fmt.Sprintf("img-%d", time.Now().UnixNano())
	}
	return "img-" + hex.EncodeToString(b[:])
}

func isFireworksProvider(p config.ProviderConfig) bool {
	if !p.Enabled || p.AuthType == "chatgpt-oauth" || p.API == "kiro" || p.APIKey.IsEmpty() {
		return false
	}
	u := strings.ToLower(strings.TrimSpace(p.BaseURL))
	id := strings.ToLower(strings.TrimSpace(p.ID))
	name := strings.ToLower(strings.TrimSpace(p.Name))
	return strings.Contains(u, "fireworks.ai") || strings.HasPrefix(id, "fireworks") || strings.Contains(name, "fireworks")
}

func isMistralProvider(p config.ProviderConfig) bool {
	if !p.Enabled || p.AuthType == "chatgpt-oauth" || p.API == "kiro" || p.APIKey.IsEmpty() || isFireworksProvider(p) {
		return false
	}
	u := strings.ToLower(strings.TrimSpace(p.BaseURL))
	id := strings.ToLower(strings.TrimSpace(p.ID))
	name := strings.ToLower(strings.TrimSpace(p.Name))
	return strings.Contains(u, "mistral.ai") || strings.HasPrefix(id, "mistral") || strings.Contains(name, "mistral")
}

func isOpenAIImageProvider(p config.ProviderConfig, allowGenericOpenAICompat bool) bool {
	if !p.Enabled || p.AuthType == "chatgpt-oauth" || p.API == "kiro" || p.APIKey.IsEmpty() {
		return false
	}
	if p.API != "openai-compatible" && p.API != "openai-responses" {
		return false
	}
	if isMistralProvider(p) || isFireworksProvider(p) {
		return false
	}
	u := strings.ToLower(strings.TrimSpace(p.BaseURL))
	id := strings.ToLower(strings.TrimSpace(p.ID))
	name := strings.ToLower(strings.TrimSpace(p.Name))
	if strings.Contains(u, "api.openai.com") || strings.HasPrefix(id, "openai") || strings.Contains(name, "openai") {
		return true
	}
	for _, m := range p.Models {
		if !m.Enabled {
			continue
		}
		lm := strings.ToLower(m.ID)
		if strings.HasPrefix(lm, "gpt-image") || strings.HasPrefix(lm, "dall-e") {
			return true
		}
	}
	return allowGenericOpenAICompat
}

func (s *Server) collectMistralProviders(cfg config.Config) []config.ProviderConfig {
	var out []config.ProviderConfig
	for _, p := range cfg.Providers {
		if isMistralProvider(p) {
			out = append(out, p)
		}
	}
	return out
}

func (s *Server) collectFireworksProviders(cfg config.Config) []config.ProviderConfig {
	var out []config.ProviderConfig
	for _, p := range cfg.Providers {
		if isFireworksProvider(p) {
			out = append(out, p)
		}
	}
	return out
}

func (s *Server) collectOpenAIImageProviders(cfg config.Config, explicitOpenAI bool) []config.ProviderConfig {
	var strict []config.ProviderConfig
	for _, p := range cfg.Providers {
		if isOpenAIImageProvider(p, false) {
			strict = append(strict, p)
		}
	}
	if len(strict) > 0 || !explicitOpenAI {
		return strict
	}
	var generic []config.ProviderConfig
	for _, p := range cfg.Providers {
		if isOpenAIImageProvider(p, true) {
			generic = append(generic, p)
		}
	}
	return generic
}

func (s *Server) countCodexAccounts(cfg config.Config) (int, bool) {
	hasOAuthProv := false
	for _, p := range cfg.Providers {
		if p.Enabled && p.AuthType == "chatgpt-oauth" {
			hasOAuthProv = true
			break
		}
	}
	if s.siwc == nil {
		return 0, false
	}
	accts, err := s.siwc.List()
	if err != nil {
		return 0, false
	}
	readyCount := 0
	for _, a := range accts {
		if a.Status == "connected" && !a.Disabled {
			readyCount++
		}
	}
	if readyCount == 0 {
		return 0, false
	}
	// Ready if there is at least one connected account (either linked via provider or directly in SIWC vault).
	return readyCount, hasOAuthProv || readyCount > 0
}

func effectiveFireworksModel(reqModel, cfgModel string) string {
	for _, cand := range []string{reqModel, cfgModel} {
		v := strings.ToLower(strings.TrimSpace(cand))
		if v == "flux-1-schnell-fp8" || v == "flux-1-dev-fp8" {
			return v
		}
	}
	return defaultFireworksImageModel
}

func effectiveDefaultImageProvider(cfg config.Config) string {
	v := strings.ToLower(strings.TrimSpace(cfg.Routing.ImageProvider))
	switch v {
	case "mistral", "codex", "fireworks", "openai":
		return v
	default:
		return "auto"
	}
}

func (s *Server) handleImageProviders(w http.ResponseWriter, _ *http.Request) {
	cfg := s.store.Get()
	mistralCount := len(s.collectMistralProviders(cfg))
	codexCount, codexReady := s.countCodexAccounts(cfg)
	fwCount := len(s.collectFireworksProviders(cfg))
	oaiCount := len(s.collectOpenAIImageProviders(cfg, false))
	fwModel := effectiveFireworksModel("", cfg.Routing.FireworksImageModel)

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":              true,
		"defaultProvider": effectiveDefaultImageProvider(cfg),
		"fallbackEnabled": cfg.Routing.ImageFallbackActive(),
		"fireworksModel":  fwModel,
		"providers": []ImageProviderSummary{
			{
				ID:           "mistral",
				Name:         "Mistral FLUX",
				Ready:        mistralCount > 0,
				Accounts:     mistralCount,
				SupportsEdit: false,
				Model:        "flux-pro (mistral-conversations)",
			},
			{
				ID:           "codex",
				Name:         "ChatGPT Codex (gpt-image-2)",
				Ready:        codexReady,
				Accounts:     codexCount,
				SupportsEdit: true,
				Model:        "gpt-image-2",
			},
			{
				ID:           "fireworks",
				Name:         "Fireworks AI (FLUX.1)",
				Ready:        fwCount > 0,
				Accounts:     fwCount,
				SupportsEdit: false,
				Model:        fwModel,
			},
			{
				ID:           "openai",
				Name:         "OpenAI Images (gpt-image-1)",
				Ready:        oaiCount > 0,
				Accounts:     oaiCount,
				SupportsEdit: false,
				Model:        "gpt-image-1",
			},
		},
	})
}

func normalizeAspectAndOpenAISize(aspectRaw, sizeRaw string) (string, string) {
	sz := strings.ToLower(strings.TrimSpace(sizeRaw))
	ar := strings.TrimSpace(aspectRaw)

	switch sz {
	case "1536x1024", "1792x1024":
		if ar == "" {
			ar = "16:9"
		}
		return normalizeAspectRatioToken(ar, "16:9"), "1536x1024"
	case "1024x1536", "1024x1792":
		if ar == "" {
			ar = "9:16"
		}
		return normalizeAspectRatioToken(ar, "9:16"), "1024x1536"
	case "1024x1024":
		return "1:1", "1024x1024"
	}

	normAR := normalizeAspectRatioToken(ar, "1:1")
	switch normAR {
	case "16:9", "4:3":
		return normAR, "1536x1024"
	case "9:16", "3:4":
		return normAR, "1024x1536"
	default:
		return "1:1", "1024x1024"
	}
}

func normalizeAspectRatioToken(ar, fallback string) string {
	switch strings.TrimSpace(ar) {
	case "1:1", "16:9", "9:16", "4:3", "3:4":
		return strings.TrimSpace(ar)
	case "landscape", "wide":
		return "16:9"
	case "portrait", "tall":
		return "9:16"
	case "square":
		return "1:1"
	default:
		return fallback
	}
}

func normalizeOutputFormat(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "jpg", "jpeg":
		return "jpeg"
	case "webp":
		return "webp"
	default:
		return "png"
	}
}

func detectImageMime(data []byte) (string, bool) {
	if len(data) >= 8 && bytes.Equal(data[:8], []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}) {
		return "image/png", true
	}
	if len(data) >= 3 && data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF {
		return "image/jpeg", true
	}
	if len(data) >= 12 && bytes.Equal(data[:4], []byte("RIFF")) && bytes.Equal(data[8:12], []byte("WEBP")) {
		return "image/webp", true
	}
	return "", false
}

func resolveImageEngineOrder(cfg config.Config, req ImageGenerateRequest) ([]string, bool, error) {
	requested := strings.ToLower(strings.TrimSpace(req.Provider))
	if requested == "" {
		requested = "auto"
	}
	switch requested {
	case "auto", "mistral", "codex", "fireworks", "openai":
	default:
		return nil, false, fmt.Errorf("unsupported image provider %q (want auto, mistral, codex, fireworks, or openai)", req.Provider)
	}

	if len(req.InputImages) > 0 {
		if requested != "auto" && requested != "codex" {
			return nil, false, fmt.Errorf("editing reference images (inputImages) requires provider \"codex\" (ChatGPT gpt-image-2) or \"auto\"")
		}
		return []string{"codex"}, false, nil
	}

	fallbackActive := cfg.Routing.ImageFallbackActive()
	if req.FallbackEnabled != nil {
		fallbackActive = *req.FallbackEnabled
	}

	primary := requested
	if primary == "auto" {
		pref := effectiveDefaultImageProvider(cfg)
		if pref != "auto" {
			primary = pref
		} else {
			primary = "mistral"
		}
	}

	if !fallbackActive && requested != "auto" {
		return []string{primary}, false, nil
	}

	defaultChain := []string{"mistral", "codex", "fireworks", "openai"}
	seen := map[string]bool{primary: true}
	order := []string{primary}
	if fallbackActive || requested == "auto" {
		for _, eng := range defaultChain {
			if !seen[eng] {
				seen[eng] = true
				order = append(order, eng)
			}
		}
	}
	return order, fallbackActive, nil
}

func (s *Server) orderPoolProviders(providers []config.ProviderConfig) []config.ProviderConfig {
	if len(providers) <= 1 {
		return providers
	}
	ready := make([]config.ProviderConfig, 0, len(providers))
	cooling := make([]config.ProviderConfig, 0)
	for _, p := range providers {
		if s.guard == nil || s.guard.IsProviderReady(p.ID) {
			ready = append(ready, p)
		} else {
			cooling = append(cooling, p)
		}
	}
	if len(ready) == 0 {
		ready = cooling
		cooling = nil
	}
	start := int(s.imageCursor.Add(1)-1) % len(ready)
	ordered := make([]config.ProviderConfig, 0, len(providers))
	for i := 0; i < len(ready); i++ {
		ordered = append(ordered, ready[(start+i)%len(ready)])
	}
	ordered = append(ordered, cooling...)
	return ordered
}

func (s *Server) handleImageGenerate(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxImageGenerateReqBytes)
	var req ImageGenerateRequest
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{
			"ok":    false,
			"error": "invalid image generation JSON payload: " + err.Error(),
		})
		return
	}
	req.Prompt = strings.TrimSpace(req.Prompt)
	if req.Prompt == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{
			"ok":    false,
			"error": "prompt is required",
		})
		return
	}
	if len(req.Prompt) > 16000 {
		writeJSON(w, http.StatusBadRequest, map[string]any{
			"ok":    false,
			"error": "prompt exceeds 16000 characters",
		})
		return
	}
	if len(req.InputImages) > 4 {
		writeJSON(w, http.StatusBadRequest, map[string]any{
			"ok":    false,
			"error": "at most 4 inputImages are supported per request",
		})
		return
	}

	cfg := s.store.Get()
	engineOrder, fallbackActive, err := resolveImageEngineOrder(cfg, req)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{
			"ok":    false,
			"error": err.Error(),
		})
		return
	}

	aspectRatio, openAISize := normalizeAspectAndOpenAISize(req.AspectRatio, req.Size)
	outputFmt := normalizeOutputFormat(req.OutputFormat)
	explicitProvider := strings.ToLower(strings.TrimSpace(req.Provider))

	ctx, cancel := context.WithTimeout(r.Context(), imageUpstreamTimeout)
	defer cancel()

	start := time.Now()
	var errs []string
	attemptedRealProvider := 0

	for _, engine := range engineOrder {
		var (
			res        imageEngineResult
			attempted  int
			attemptErr error
		)
		routeReason := "image-" + engine
		if attemptedRealProvider > 0 {
			routeReason = "image-fallback-" + engine
		}

		switch engine {
		case "mistral":
			res, attempted, attemptErr = s.generateViaMistral(ctx, cfg, req.Prompt, aspectRatio, fallbackActive, routeReason)
		case "codex":
			res, attempted, attemptErr = s.generateViaCodex(ctx, cfg, req.Prompt, openAISize, outputFmt, req.InputImages, routeReason)
		case "fireworks":
			fwModel := effectiveFireworksModel(req.FireworksModel, cfg.Routing.FireworksImageModel)
			res, attempted, attemptErr = s.generateViaFireworks(ctx, cfg, req.Prompt, aspectRatio, fwModel, fallbackActive, routeReason)
		case "openai":
			res, attempted, attemptErr = s.generateViaOpenAI(ctx, cfg, req.Prompt, openAISize, outputFmt, explicitProvider == "openai", fallbackActive, routeReason)
		}

		if attempted == 0 {
			if explicitProvider == engine {
				errs = append(errs, fmt.Sprintf("%s: no enabled account/provider configured in BYOM", engine))
			}
			continue
		}
		wasFallback := attemptedRealProvider > 0 || attempted > 1
		attemptedRealProvider += attempted

		if attemptErr == nil {
			latencyMs := time.Since(start).Milliseconds()
			modelRef := res.providerID + "/" + res.model
			if s.telemetry != nil {
				s.telemetry.Record(telemetry.RequestEvent{
					ID:             newImageReqID(),
					Timestamp:      time.Now().UTC(),
					RequestedModel: "image/" + engine,
					ProviderID:     res.providerID,
					AccountID:      res.accountID,
					ModelID:        res.model,
					ModelRef:       modelRef,
					RouteReason:    routeReason,
					FallbackUsed:   wasFallback,
					StatusCode:     http.StatusOK,
					LatencyMs:      latencyMs,
				})
			}
			writeJSON(w, http.StatusOK, ImageGenerateResponse{
				OK:            true,
				ProviderID:    res.providerID,
				AccountID:     res.accountID,
				Engine:        res.engine,
				Model:         res.model,
				MimeType:      res.mimeType,
				ImageBase64:   base64.StdEncoding.EncodeToString(res.rawBytes),
				Bytes:         len(res.rawBytes),
				LatencyMs:     latencyMs,
				RevisedPrompt: res.revisedPrompt,
				RouteReason:   routeReason,
				FallbackUsed:  wasFallback,
			})
			return
		}

		errs = append(errs, attemptErr.Error())
		if !fallbackActive || ctx.Err() != nil {
			break
		}
	}

	status := http.StatusBadGateway
	errMsg := "no image generation provider configured in BYOM (connect Mistral, ChatGPT Codex OAuth, Fireworks AI, or OpenAI)"
	if len(errs) > 0 {
		errMsg = strings.Join(errs, "; ")
		if attemptedRealProvider == 0 {
			status = http.StatusBadRequest
		}
	}
	writeJSON(w, status, map[string]any{
		"ok":    false,
		"error": errMsg,
	})
}

func normalizeV1BaseURL(raw string) string {
	b := strings.TrimRight(strings.TrimSpace(raw), "/")
	for _, suffix := range []string{"/conversations", "/chat/completions", "/images/generations", "/responses"} {
		if strings.HasSuffix(strings.ToLower(b), suffix) {
			b = b[:len(b)-len(suffix)]
		}
	}
	lb := strings.ToLower(b)
	if strings.HasSuffix(lb, "/v1") || strings.Contains(lb, "/v1/") {
		return b
	}
	return b + "/v1"
}

func extractMistralImageRefs(node any) (urls []string, fileIDs []string) {
	var walk func(any)
	walk = func(v any) {
		switch t := v.(type) {
		case map[string]any:
			for k, val := range t {
				lk := strings.ToLower(strings.TrimSpace(k))
				if (lk == "file_id" || lk == "fileid") && val != nil {
					if s, ok := val.(string); ok && strings.TrimSpace(s) != "" {
						fileIDs = append(fileIDs, strings.TrimSpace(s))
					}
					continue
				}
				walk(val)
			}
		case []any:
			for _, item := range t {
				walk(item)
			}
		case string:
			unescaped := html.UnescapeString(strings.ReplaceAll(t, `\u0026`, "&"))
			matches := mistralSignedImageURLRe.FindAllString(unescaped, -1)
			for _, m := range matches {
				clean := strings.TrimRight(m, ".,;)")
				if clean != "" {
					urls = append(urls, clean)
				}
			}
		}
	}
	walk(node)
	return urls, fileIDs
}

func (s *Server) generateViaMistral(
	ctx context.Context,
	cfg config.Config,
	prompt string,
	aspectRatio string,
	allowPoolFailover bool,
	routeReason string,
) (imageEngineResult, int, error) {
	providers := s.orderPoolProviders(s.collectMistralProviders(cfg))
	if len(providers) == 0 {
		return imageEngineResult{}, 0, nil
	}

	effectivePrompt := prompt
	if aspectRatio != "" && aspectRatio != "1:1" && !strings.Contains(strings.ToLower(prompt), "aspect") {
		effectivePrompt = fmt.Sprintf("%s (aspect ratio %s)", prompt, aspectRatio)
	}

	rotatePool := allowPoolFailover || cfg.Routing.ProviderPoolStrategy == "round-robin" || cfg.Routing.ProviderPoolStrategy == "fill-first"
	maxTries := 1
	if rotatePool {
		maxTries = len(providers)
	}

	var lastErr error
	attempted := 0
	for i := 0; i < maxTries; i++ {
		p := providers[i]
		attempted++
		baseURL, err := config.ExpandProviderURL(p.BaseURL, p.AccountID)
		if err != nil {
			lastErr = &imageAttemptError{engine: "mistral", providerID: p.ID, err: err}
			continue
		}
		v1Base := normalizeV1BaseURL(baseURL)
		convURL := v1Base + "/conversations"

		bodyBytes, _ := json.Marshal(map[string]any{
			"model":  "mistral-medium-latest",
			"inputs": effectivePrompt,
			"tools":  []map[string]string{{"type": "image_generation"}},
		})

		reqID := newImageReqID()
		s.inflight.Start(InFlightEvent{
			ID:          reqID,
			ProviderID:  p.ID,
			ModelID:     "flux-image",
			ModelRef:    p.ID + "/flux-image",
			RouteReason: routeReason,
			Active:      true,
		})

		rawImg, mimeType, status, callErr := s.doMistralImageAttempt(ctx, cfg, p, v1Base, convURL, bodyBytes)
		s.inflight.End(reqID)

		if callErr == nil {
			if s.guard != nil {
				s.guard.RecordSuccess(p.ID)
			}
			return imageEngineResult{
				providerID: p.ID,
				engine:     "mistral",
				model:      "flux-image",
				mimeType:   mimeType,
				rawBytes:   rawImg,
				statusCode: http.StatusOK,
			}, attempted, nil
		}

		if s.guard != nil {
			if status == http.StatusTooManyRequests || status >= 500 || status == 0 {
				s.guard.RecordFailure(p.ID, redactProviderSecrets(callErr.Error(), p))
			} else {
				s.guard.RecordNeutral(p.ID)
			}
		}
		lastErr = &imageAttemptError{
			engine:     "mistral",
			providerID: p.ID,
			status:     status,
			err:        errors.New(redactProviderSecrets(callErr.Error(), p)),
		}
		if ctx.Err() != nil {
			break
		}
	}
	return imageEngineResult{}, attempted, lastErr
}

func (s *Server) doMistralImageAttempt(
	ctx context.Context,
	cfg config.Config,
	p config.ProviderConfig,
	v1Base string,
	convURL string,
	bodyBytes []byte,
) ([]byte, string, int, error) {
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, convURL, bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, "", 0, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "application/json")
	applyProviderAuth(httpReq, p)

	resp, err := s.imageHTTPClient().Do(httpReq)
	if err != nil {
		return nil, "", 0, err
	}
	respBody, readErr := io.ReadAll(io.LimitReader(resp.Body, maxImageUpstreamBytes))
	_ = resp.Body.Close()
	if readErr != nil {
		return nil, "", resp.StatusCode, readErr
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, "", resp.StatusCode, fmt.Errorf("HTTP %d: %s", resp.StatusCode, truncateErrText(respBody))
	}

	var parsed any
	if err := json.Unmarshal(respBody, &parsed); err != nil {
		return nil, "", resp.StatusCode, fmt.Errorf("invalid Mistral conversations JSON: %w", err)
	}

	urls, fileIDs := extractMistralImageRefs(parsed)
	var dlURL string
	sendMistralAuth := false
	if len(urls) > 0 {
		dlURL = urls[0]
		if err := config.ValidateUpstreamURL(dlURL, cfg.Server.AllowInsecureLAN); err != nil {
			return nil, "", http.StatusBadGateway, fmt.Errorf("blocked unsafe image URL: %w", err)
		}
		// CRITICAL: External signed URLs (e.g. Azure Blob Storage SAS) reject requests
		// with HTTP 401 when an Authorization: Bearer header is attached!
		sendMistralAuth = config.SameBaseURLOrigin(dlURL, v1Base)
	} else if len(fileIDs) > 0 {
		dlURL = v1Base + "/files/" + fileIDs[0] + "/content"
		sendMistralAuth = true
	} else {
		return nil, "", http.StatusBadGateway, errors.New("Mistral conversation completed without returning an image URL or file_id")
	}

	dlReq, err := http.NewRequestWithContext(ctx, http.MethodGet, dlURL, nil)
	if err != nil {
		return nil, "", 0, err
	}
	if sendMistralAuth {
		applyProviderAuth(dlReq, p)
	}

	dlResp, err := s.imageHTTPClient().Do(dlReq)
	if err != nil {
		return nil, "", 0, fmt.Errorf("download generated image: %w", err)
	}
	imgBytes, readErr := io.ReadAll(io.LimitReader(dlResp.Body, maxImageUpstreamBytes))
	_ = dlResp.Body.Close()
	if readErr != nil {
		return nil, "", dlResp.StatusCode, readErr
	}
	if dlResp.StatusCode < 200 || dlResp.StatusCode >= 300 {
		return nil, "", dlResp.StatusCode, fmt.Errorf("image download HTTP %d: %s", dlResp.StatusCode, truncateErrText(imgBytes))
	}
	mimeType, ok := detectImageMime(imgBytes)
	if !ok {
		return nil, "", http.StatusBadGateway, errors.New("downloaded Mistral asset did not match PNG/JPEG/WEBP magic bytes")
	}
	return imgBytes, mimeType, http.StatusOK, nil
}

func (s *Server) pickCodexCarrierProviderAndModel(ctx context.Context, cfg config.Config) (string, string, string) {
	var provID, preferredAccountID, firstEnabled, flagship string
	for _, p := range cfg.Providers {
		if !p.Enabled || p.AuthType != "chatgpt-oauth" {
			continue
		}
		if provID == "" {
			provID = p.ID
			preferredAccountID = strings.TrimSpace(p.AccountID)
		}
		for _, m := range p.Models {
			if !m.Enabled || strings.TrimSpace(m.ID) == "" {
				continue
			}
			id := strings.TrimSpace(m.ID)
			if firstEnabled == "" {
				firstEnabled = id
			}
			lid := strings.ToLower(id)
			if flagship == "" && !strings.Contains(lid, "mini") && !strings.Contains(lid, "nano") {
				flagship = id
			}
		}
	}
	if provID == "" {
		provID = "chatgpt"
	}
	if flagship != "" {
		return provID, preferredAccountID, flagship
	}
	if firstEnabled != "" {
		return provID, preferredAccountID, firstEnabled
	}
	if s.siwc != nil {
		if models, _, err := s.siwc.FetchModels(ctx, preferredAccountID); err == nil {
			for _, m := range models {
				if strings.TrimSpace(m.ID) != "" {
					return provID, preferredAccountID, strings.TrimSpace(m.ID)
				}
			}
		}
	}
	return provID, preferredAccountID, "gpt-5.5"
}

func normalizeInputImageDataURL(in ImageInput) (string, error) {
	raw := strings.TrimSpace(in.Data)
	if raw == "" {
		return "", errors.New("inputImages entry has empty data")
	}
	if strings.HasPrefix(strings.ToLower(raw), "data:image/") {
		return raw, nil
	}
	decoded, err := base64.StdEncoding.DecodeString(raw)
	if err != nil {
		return "", fmt.Errorf("invalid base64 in inputImages: %w", err)
	}
	detectedMime, ok := detectImageMime(decoded)
	if !ok {
		detectedMime = strings.TrimSpace(in.MimeType)
		if !strings.HasPrefix(strings.ToLower(detectedMime), "image/") {
			return "", errors.New("inputImages payload is not a valid PNG, JPEG, or WEBP image")
		}
	}
	return "data:" + detectedMime + ";base64," + base64.StdEncoding.EncodeToString(decoded), nil
}

func (s *Server) generateViaCodex(
	ctx context.Context,
	cfg config.Config,
	prompt string,
	openAISize string,
	outputFmt string,
	inputImages []ImageInput,
	routeReason string,
) (imageEngineResult, int, error) {
	codexCount, codexReady := s.countCodexAccounts(cfg)
	if !codexReady || codexCount == 0 || s.siwc == nil {
		return imageEngineResult{}, 0, nil
	}

	provID, preferredAccountID, carrierModel := s.pickCodexCarrierProviderAndModel(ctx, cfg)
	contentParts := make([]map[string]any, 0, 1+len(inputImages))
	contentParts = append(contentParts, map[string]any{
		"type": "input_text",
		"text": prompt,
	})
	for _, img := range inputImages {
		dataURL, err := normalizeInputImageDataURL(img)
		if err != nil {
			return imageEngineResult{}, 1, &imageAttemptError{engine: "codex", providerID: provID, status: http.StatusBadRequest, err: err}
		}
		contentParts = append(contentParts, map[string]any{
			"type":      "input_image",
			"image_url": dataURL,
			"detail":    "auto",
		})
	}

	payloadMap := map[string]any{
		"model":        carrierModel,
		"store":        false,
		"stream":       true,
		"instructions": "Use the image_generation tool when asked to draw, create, generate, or edit an image.",
		"input": []map[string]any{{
			"type":    "message",
			"role":    "user",
			"content": contentParts,
		}},
		"tools": []map[string]any{{
			"type":          "image_generation",
			"model":         "gpt-image-2",
			"size":          openAISize,
			"output_format": outputFmt,
			"background":    "auto",
		}},
		"tool_choice": map[string]any{
			"type": "image_generation",
		},
	}
	payloadBytes, err := json.Marshal(payloadMap)
	if err != nil {
		return imageEngineResult{}, 1, err
	}

	excludeIDs := make(map[string]bool)
	var lastErr error
	attempted := 0

	for attempt := 0; attempt < 16; attempt++ {
		ti, terr := s.siwc.SelectPoolCandidate(ctx, preferredAccountID, carrierModel, excludeIDs)
		if terr != nil {
			if attempted == 0 {
				return imageEngineResult{}, 1, &imageAttemptError{engine: "codex", providerID: provID, status: http.StatusTooManyRequests, err: terr}
			}
			break
		}
		attempted++
		reqID := newImageReqID()
		s.inflight.Start(InFlightEvent{
			ID:          reqID,
			ProviderID:  provID,
			AccountID:   ti.Account.ID,
			ModelID:     "gpt-image-2",
			ModelRef:    provID + "/gpt-image-2",
			RouteReason: routeReason,
			Active:      true,
		})

		rawImg, mimeType, revised, status, errBody, retryAfter, callErr := s.doCodexImageAttempt(ctx, ti, payloadBytes)
		s.inflight.End(reqID)

		if callErr == nil {
			s.siwc.MarkAccountSuccess(ti.Account.ID, carrierModel)
			return imageEngineResult{
				providerID:    provID,
				accountID:     ti.Account.ID,
				engine:        "codex",
				model:         "gpt-image-2",
				mimeType:      mimeType,
				rawBytes:      rawImg,
				revisedPrompt: revised,
				statusCode:    http.StatusOK,
			}, attempted, nil
		}

		lastErr = &imageAttemptError{
			engine:     "codex",
			providerID: provID,
			status:     status,
			err:        callErr,
		}
		if status > 0 {
			shouldFailover, _ := s.siwc.MarkAccountFailed(ti.Account.ID, carrierModel, status, errBody, retryAfter)
			if !shouldFailover {
				break
			}
		}
		excludeIDs[ti.Account.ID] = true
		if preferredAccountID != "" || ctx.Err() != nil {
			break
		}
	}
	return imageEngineResult{}, attempted, lastErr
}

func (s *Server) doCodexImageAttempt(
	ctx context.Context,
	ti auth.TokenInfo,
	payloadBytes []byte,
) ([]byte, string, string, int, []byte, string, error) {
	endpoint := s.subscriptionResponsesURL(ti.AuthMode)
	accessToken := ti.AccessToken
	accountHeaderID := ti.ChatGPTAccountID
	sessionID := "agy-byom-img-" + newImageReqID()
	refreshedOn401 := false

	for {
		httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(payloadBytes))
		if err != nil {
			return nil, "", "", 0, nil, "", err
		}
		httpReq.Header.Set("Content-Type", "application/json")
		httpReq.Header.Set("Accept", "text/event-stream")
		httpReq.Header.Set("OpenAI-Beta", "responses=experimental")
		if ti.AuthMode == auth.AuthModeCodex {
			auth.ApplyCodexHeaders(httpReq, accountHeaderID, sessionID)
		}
		httpReq.Header.Set("Authorization", "Bearer "+accessToken)

		resp, err := s.imageHTTPClient().Do(httpReq)
		if err != nil {
			return nil, "", "", 0, nil, "", err
		}
		if resp.StatusCode == http.StatusUnauthorized && !refreshedOn401 && s.siwc != nil {
			refreshedOn401 = true
			_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
			_ = resp.Body.Close()
			rti, terr := s.siwc.RefreshTokenForAccount(ctx, ti.Account.ID, accessToken)
			if terr != nil {
				return nil, "", "", http.StatusUnauthorized, nil, "", terr
			}
			accessToken = rti.AccessToken
			accountHeaderID = rti.ChatGPTAccountID
			continue
		}

		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			errBody, _ := io.ReadAll(io.LimitReader(resp.Body, 64*1024))
			_ = resp.Body.Close()
			return nil, "", "", resp.StatusCode, errBody, resp.Header.Get("Retry-After"),
				fmt.Errorf("HTTP %d: %s", resp.StatusCode, truncateErrText(errBody))
		}

		b64Result, revised, parseErr := parseCodexImageSSE(resp.Body)
		_ = resp.Body.Close()
		if parseErr != nil {
			return nil, "", "", http.StatusBadGateway, nil, "", parseErr
		}
		rawBytes, decErr := base64.StdEncoding.DecodeString(b64Result)
		if decErr != nil {
			return nil, "", "", http.StatusBadGateway, nil, "", fmt.Errorf("decode gpt-image-2 base64: %w", decErr)
		}
		mimeType, ok := detectImageMime(rawBytes)
		if !ok {
			return nil, "", "", http.StatusBadGateway, nil, "", errors.New("gpt-image-2 payload did not match PNG/JPEG/WEBP magic bytes")
		}
		return rawBytes, mimeType, revised, http.StatusOK, nil, "", nil
	}
}

func parseCodexImageSSE(r io.Reader) (string, string, error) {
	scanner := bufio.NewScanner(io.LimitReader(r, 48<<20))
	// Single SSE line for 1024x1024/1536x1024 PNG base64 easily exceeds 2-4 MB;
	// default 64 KB bufio.Scanner would fail with bufio.ErrTooLong ("token too long").
	scanner.Buffer(make([]byte, 64*1024), maxCodexSSELineBytes)

	var (
		b64Result     string
		revisedPrompt string
		upstreamErr   string
		rawJSONLines  []string
	)

	extractFromItem := func(item map[string]any) {
		if item == nil {
			return
		}
		itemType, _ := item["type"].(string)
		if itemType != "" && itemType != "image_generation_call" {
			return
		}
		if res, _ := item["result"].(string); strings.TrimSpace(res) != "" && b64Result == "" {
			b64Result = strings.TrimSpace(res)
		}
		if rp, _ := item["revised_prompt"].(string); strings.TrimSpace(rp) != "" && revisedPrompt == "" {
			revisedPrompt = strings.TrimSpace(rp)
		}
	}

	processEventMap := func(ev map[string]any) {
		evType, _ := ev["type"].(string)
		if evType == "error" || evType == "response.failed" {
			if errObj, ok := ev["error"].(map[string]any); ok {
				if msg, _ := errObj["message"].(string); msg != "" {
					upstreamErr = msg
				}
			}
			if respObj, ok := ev["response"].(map[string]any); ok {
				if errObj, ok := respObj["error"].(map[string]any); ok {
					if msg, _ := errObj["message"].(string); msg != "" {
						upstreamErr = msg
					}
				}
			}
		}
		if item, ok := ev["item"].(map[string]any); ok {
			extractFromItem(item)
		}
		if respObj, ok := ev["response"].(map[string]any); ok {
			if outArr, ok := respObj["output"].([]any); ok {
				for _, rawItem := range outArr {
					if m, ok := rawItem.(map[string]any); ok {
						extractFromItem(m)
					}
				}
			}
		}
		if outArr, ok := ev["output"].([]any); ok {
			for _, rawItem := range outArr {
				if m, ok := rawItem.(map[string]any); ok {
					extractFromItem(m)
				}
			}
		}
	}

	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, ":") || strings.HasPrefix(line, "event:") {
			continue
		}
		if strings.HasPrefix(line, "data:") {
			data := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
			if data == "" || data == "[DONE]" {
				continue
			}
			var ev map[string]any
			if err := json.Unmarshal([]byte(data), &ev); err == nil {
				processEventMap(ev)
			}
			continue
		}
		if len(rawJSONLines) < 64 {
			rawJSONLines = append(rawJSONLines, line)
		}
	}
	if err := scanner.Err(); err != nil {
		return "", "", fmt.Errorf("read Codex image SSE stream: %w", err)
	}
	if b64Result == "" && len(rawJSONLines) > 0 {
		var unary map[string]any
		if err := json.Unmarshal([]byte(strings.Join(rawJSONLines, "\n")), &unary); err == nil {
			processEventMap(unary)
		}
	}
	if b64Result != "" {
		return b64Result, revisedPrompt, nil
	}
	if upstreamErr != "" {
		return "", "", errors.New(upstreamErr)
	}
	return "", "", errors.New("Codex response completed without an image_generation_call result")
}

func buildFireworksWorkflowURL(baseURL, fwModel string) string {
	b := strings.TrimRight(strings.TrimSpace(baseURL), "/")
	for _, suffix := range []string{"/chat/completions", "/responses", "/images/generations"} {
		if strings.HasSuffix(strings.ToLower(b), suffix) {
			b = b[:len(b)-len(suffix)]
		}
	}
	lb := strings.ToLower(b)
	if !strings.HasSuffix(lb, "/v1") && !strings.Contains(lb, "/inference/v1") {
		if strings.Contains(lb, "fireworks.ai") {
			b += "/inference/v1"
		} else {
			b += "/v1"
		}
	}
	return b + "/workflows/accounts/fireworks/models/" + fwModel + "/text_to_image"
}

func (s *Server) generateViaFireworks(
	ctx context.Context,
	cfg config.Config,
	prompt string,
	aspectRatio string,
	fwModel string,
	allowPoolFailover bool,
	routeReason string,
) (imageEngineResult, int, error) {
	providers := s.orderPoolProviders(s.collectFireworksProviders(cfg))
	if len(providers) == 0 {
		return imageEngineResult{}, 0, nil
	}

	steps := 4
	if fwModel == "flux-1-dev-fp8" {
		steps = 28
	}
	bodyBytes, _ := json.Marshal(map[string]any{
		"prompt":              prompt,
		"aspect_ratio":        aspectRatio,
		"guidance_scale":      3.5,
		"num_inference_steps": steps,
	})

	maxTries := 1
	if allowPoolFailover {
		maxTries = len(providers)
	}

	var lastErr error
	attempted := 0
	for i := 0; i < maxTries; i++ {
		p := providers[i]
		attempted++
		baseURL, err := config.ExpandProviderURL(p.BaseURL, p.AccountID)
		if err != nil {
			lastErr = &imageAttemptError{engine: "fireworks", providerID: p.ID, err: err}
			continue
		}
		endpoint := buildFireworksWorkflowURL(baseURL, fwModel)

		reqID := newImageReqID()
		s.inflight.Start(InFlightEvent{
			ID:          reqID,
			ProviderID:  p.ID,
			ModelID:     fwModel,
			ModelRef:    p.ID + "/" + fwModel,
			RouteReason: routeReason,
			Active:      true,
		})

		httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(bodyBytes))
		if err != nil {
			s.inflight.End(reqID)
			lastErr = &imageAttemptError{engine: "fireworks", providerID: p.ID, err: err}
			continue
		}
		httpReq.Header.Set("Content-Type", "application/json")
		httpReq.Header.Set("Accept", "image/jpeg")
		applyProviderAuth(httpReq, p)

		resp, err := s.imageHTTPClient().Do(httpReq)
		if err != nil {
			s.inflight.End(reqID)
			if s.guard != nil {
				s.guard.RecordFailure(p.ID, redactProviderSecrets(err.Error(), p))
			}
			lastErr = &imageAttemptError{engine: "fireworks", providerID: p.ID, err: errors.New(redactProviderSecrets(err.Error(), p))}
			continue
		}
		respBytes, readErr := io.ReadAll(io.LimitReader(resp.Body, maxImageUpstreamBytes))
		_ = resp.Body.Close()
		s.inflight.End(reqID)

		if readErr != nil {
			lastErr = &imageAttemptError{engine: "fireworks", providerID: p.ID, status: resp.StatusCode, err: readErr}
			continue
		}
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			if s.guard != nil {
				if resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode >= 500 {
					s.guard.RecordFailure(p.ID, fmt.Sprintf("HTTP %d", resp.StatusCode))
				} else {
					s.guard.RecordNeutral(p.ID)
				}
			}
			lastErr = &imageAttemptError{
				engine:     "fireworks",
				providerID: p.ID,
				status:     resp.StatusCode,
				err:        fmt.Errorf("HTTP %d: %s", resp.StatusCode, truncateErrText(respBytes)),
			}
			continue
		}

		imgBytes := respBytes
		mimeType, ok := detectImageMime(imgBytes)
		if !ok {
			var jResp struct {
				Base64 []string `json:"base64"`
			}
			if json.Unmarshal(respBytes, &jResp) == nil && len(jResp.Base64) > 0 {
				if dec, decErr := base64.StdEncoding.DecodeString(jResp.Base64[0]); decErr == nil {
					imgBytes = dec
					mimeType, ok = detectImageMime(imgBytes)
				}
			}
		}
		if !ok {
			lastErr = &imageAttemptError{
				engine:     "fireworks",
				providerID: p.ID,
				status:     http.StatusBadGateway,
				err:        errors.New("Fireworks response did not match PNG/JPEG/WEBP magic bytes"),
			}
			continue
		}

		if s.guard != nil {
			s.guard.RecordSuccess(p.ID)
		}
		return imageEngineResult{
			providerID: p.ID,
			engine:     "fireworks",
			model:      fwModel,
			mimeType:   mimeType,
			rawBytes:   imgBytes,
			statusCode: http.StatusOK,
		}, attempted, nil
	}
	return imageEngineResult{}, attempted, lastErr
}

func buildOpenAIImagesURL(baseURL string) string {
	v1 := normalizeV1BaseURL(baseURL)
	return v1 + "/images/generations"
}

func pickOpenAIImageModel(p config.ProviderConfig) string {
	for _, m := range p.Models {
		if !m.Enabled {
			continue
		}
		lm := strings.ToLower(strings.TrimSpace(m.ID))
		if strings.HasPrefix(lm, "gpt-image") || strings.HasPrefix(lm, "dall-e") {
			return strings.TrimSpace(m.ID)
		}
	}
	return "gpt-image-1"
}

func (s *Server) generateViaOpenAI(
	ctx context.Context,
	cfg config.Config,
	prompt string,
	openAISize string,
	outputFmt string,
	explicitOpenAI bool,
	allowPoolFailover bool,
	routeReason string,
) (imageEngineResult, int, error) {
	providers := s.orderPoolProviders(s.collectOpenAIImageProviders(cfg, explicitOpenAI))
	if len(providers) == 0 {
		return imageEngineResult{}, 0, nil
	}

	maxTries := 1
	if allowPoolFailover {
		maxTries = len(providers)
	}

	var lastErr error
	attempted := 0
	for i := 0; i < maxTries; i++ {
		p := providers[i]
		attempted++
		baseURL, err := config.ExpandProviderURL(p.BaseURL, p.AccountID)
		if err != nil {
			lastErr = &imageAttemptError{engine: "openai", providerID: p.ID, err: err}
			continue
		}
		endpoint := buildOpenAIImagesURL(baseURL)
		imgModel := pickOpenAIImageModel(p)

		reqBody := map[string]any{
			"model":  imgModel,
			"prompt": prompt,
			"n":      1,
			"size":   openAISize,
		}
		if strings.HasPrefix(strings.ToLower(imgModel), "gpt-image") {
			reqBody["output_format"] = outputFmt
		} else {
			reqBody["response_format"] = "b64_json"
		}
		bodyBytes, _ := json.Marshal(reqBody)

		reqID := newImageReqID()
		s.inflight.Start(InFlightEvent{
			ID:          reqID,
			ProviderID:  p.ID,
			ModelID:     imgModel,
			ModelRef:    p.ID + "/" + imgModel,
			RouteReason: routeReason,
			Active:      true,
		})

		httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(bodyBytes))
		if err != nil {
			s.inflight.End(reqID)
			lastErr = &imageAttemptError{engine: "openai", providerID: p.ID, err: err}
			continue
		}
		httpReq.Header.Set("Content-Type", "application/json")
		httpReq.Header.Set("Accept", "application/json")
		applyProviderAuth(httpReq, p)

		resp, err := s.imageHTTPClient().Do(httpReq)
		if err != nil {
			s.inflight.End(reqID)
			if s.guard != nil {
				s.guard.RecordFailure(p.ID, redactProviderSecrets(err.Error(), p))
			}
			lastErr = &imageAttemptError{engine: "openai", providerID: p.ID, err: errors.New(redactProviderSecrets(err.Error(), p))}
			continue
		}
		respBytes, readErr := io.ReadAll(io.LimitReader(resp.Body, maxImageUpstreamBytes))
		_ = resp.Body.Close()
		s.inflight.End(reqID)

		if readErr != nil {
			lastErr = &imageAttemptError{engine: "openai", providerID: p.ID, status: resp.StatusCode, err: readErr}
			continue
		}
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			if s.guard != nil {
				if resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode >= 500 {
					s.guard.RecordFailure(p.ID, fmt.Sprintf("HTTP %d", resp.StatusCode))
				} else {
					s.guard.RecordNeutral(p.ID)
				}
			}
			lastErr = &imageAttemptError{
				engine:     "openai",
				providerID: p.ID,
				status:     resp.StatusCode,
				err:        fmt.Errorf("HTTP %d: %s", resp.StatusCode, truncateErrText(respBytes)),
			}
			continue
		}

		var parsed struct {
			Data []struct {
				B64JSON       string `json:"b64_json"`
				URL           string `json:"url"`
				RevisedPrompt string `json:"revised_prompt"`
			} `json:"data"`
		}
		if err := json.Unmarshal(respBytes, &parsed); err != nil || len(parsed.Data) == 0 {
			lastErr = &imageAttemptError{engine: "openai", providerID: p.ID, status: http.StatusBadGateway, err: errors.New("OpenAI images response returned empty data")}
			continue
		}

		var imgBytes []byte
		if strings.TrimSpace(parsed.Data[0].B64JSON) != "" {
			dec, decErr := base64.StdEncoding.DecodeString(strings.TrimSpace(parsed.Data[0].B64JSON))
			if decErr != nil {
				lastErr = &imageAttemptError{engine: "openai", providerID: p.ID, status: http.StatusBadGateway, err: decErr}
				continue
			}
			imgBytes = dec
		} else if dlURL := strings.TrimSpace(parsed.Data[0].URL); dlURL != "" {
			if err := config.ValidateUpstreamURL(dlURL, cfg.Server.AllowInsecureLAN); err != nil {
				lastErr = &imageAttemptError{engine: "openai", providerID: p.ID, status: http.StatusBadGateway, err: err}
				continue
			}
			dlReq, err := http.NewRequestWithContext(ctx, http.MethodGet, dlURL, nil)
			if err != nil {
				lastErr = &imageAttemptError{engine: "openai", providerID: p.ID, err: err}
				continue
			}
			if config.SameBaseURLOrigin(dlURL, baseURL) {
				applyProviderAuth(dlReq, p)
			}
			dlResp, err := s.imageHTTPClient().Do(dlReq)
			if err != nil {
				lastErr = &imageAttemptError{engine: "openai", providerID: p.ID, err: err}
				continue
			}
			imgBytes, _ = io.ReadAll(io.LimitReader(dlResp.Body, maxImageUpstreamBytes))
			_ = dlResp.Body.Close()
		}

		mimeType, ok := detectImageMime(imgBytes)
		if !ok {
			lastErr = &imageAttemptError{engine: "openai", providerID: p.ID, status: http.StatusBadGateway, err: errors.New("OpenAI image payload did not match PNG/JPEG/WEBP magic bytes")}
			continue
		}
		if s.guard != nil {
			s.guard.RecordSuccess(p.ID)
		}
		return imageEngineResult{
			providerID:    p.ID,
			engine:        "openai",
			model:         imgModel,
			mimeType:      mimeType,
			rawBytes:      imgBytes,
			revisedPrompt: strings.TrimSpace(parsed.Data[0].RevisedPrompt),
			statusCode:    http.StatusOK,
		}, attempted, nil
	}
	return imageEngineResult{}, attempted, lastErr
}

func truncateErrText(raw []byte) string {
	s := strings.TrimSpace(string(raw))
	if len(s) > 360 {
		return s[:360] + "…"
	}
	if s == "" {
		return "(empty body)"
	}
	return s
}
