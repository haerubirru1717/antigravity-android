package server

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"

	"agy-byom/internal/config"
	"agy-byom/internal/telemetry"
)

func minimalTestPNG(extraPayloadBytes int) []byte {
	// Valid PNG signature + minimal IHDR + padding chunk so detectImageMime succeeds
	// even for >1.5 MB large SSE payload tests.
	sig := []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n', 0x00, 0x00, 0x00, 0x0d, 'I', 'H', 'D', 'R'}
	if extraPayloadBytes <= 0 {
		return append(sig, bytes.Repeat([]byte{0x42}, 32)...)
	}
	out := make([]byte, len(sig)+extraPayloadBytes)
	copy(out, sig)
	for i := len(sig); i < len(out); i++ {
		out[i] = byte((i * 31) & 0xff)
	}
	return out
}

func minimalTestJPEG() []byte {
	return []byte{0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 'J', 'F', 'I', 'F', 0x00, 0x01, 0xFF, 0xD9}
}

func TestImageGenMistralRoundRobinAndNoAuthOnSignedBlob(t *testing.T) {
	var blobCalls atomic.Int32
	blobSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		blobCalls.Add(1)
		// Azure Blob SAS returns 401 if Authorization header leaks from Mistral API call!
		if gotAuth := r.Header.Get("Authorization"); gotAuth != "" {
			w.WriteHeader(http.StatusUnauthorized)
			_, _ = w.Write([]byte("SAS must not carry Authorization header: " + gotAuth))
			return
		}
		if gotKey := r.Header.Get("x-api-key"); gotKey != "" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		w.Header().Set("Content-Type", "image/jpeg")
		_, _ = w.Write(minimalTestJPEG())
	}))
	defer blobSrv.Close()

	var m1Calls, m2Calls atomic.Int32
	var failM1 atomic.Bool

	m1Srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		m1Calls.Add(1)
		if r.URL.Path != "/v1/conversations" {
			http.NotFound(w, r)
			return
		}
		if r.Header.Get("Authorization") != "Bearer sk-mistral-1" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		if failM1.Load() {
			w.WriteHeader(http.StatusTooManyRequests)
			_, _ = w.Write([]byte(`{"message":"rate limit"}`))
			return
		}
		// Include \u0026 escaped query string like production Mistral Azure SAS markdown output.
		signedURL := blobSrv.URL + "/flux/out.jpg?se=2026\\u0026sig=ok"
		w.Header().Set("Content-Type", "application/json")
		_, _ = fmt.Fprintf(w, `{"outputs":[{"type":"message.output","content":[{"type":"text","text":"![Generated](%s)"}]}]}`, signedURL)
	}))
	defer m1Srv.Close()

	m2Srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		m2Calls.Add(1)
		if r.Header.Get("Authorization") != "Bearer sk-mistral-2" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		signedURL := blobSrv.URL + "/flux/out2.jpg?se=2026&amp;sig=ok2"
		w.Header().Set("Content-Type", "application/json")
		_, _ = fmt.Fprintf(w, `{"outputs":[{"type":"message.output","content":"Here is your image: %s"}]}`, signedURL)
	}))
	defer m2Srv.Close()

	dir := t.TempDir()
	store, err := config.NewStore(filepath.Join(dir, "config.json"))
	if err != nil {
		t.Fatal(err)
	}
	cfg := store.Get()
	cfg.Routing.ProviderPoolStrategy = "round-robin"
	cfg.Providers = []config.ProviderConfig{
		{
			ID: "mistral-1", Name: "Mistral | acct1", Enabled: true,
			API: "openai-compatible", BaseURL: m1Srv.URL + "/v1",
			AuthType: "bearer", APIKey: config.NewSecret("sk-mistral-1"),
			Models: []config.ModelConfig{{ID: "mistral-large-2512", Alias: "mistral-large-4", Enabled: true}},
		},
		{
			ID: "mistral-2", Name: "Mistral | acct2", Enabled: true,
			API: "openai-compatible", BaseURL: m2Srv.URL + "/v1",
			AuthType: "bearer", APIKey: config.NewSecret("sk-mistral-2"),
			Models: []config.ModelConfig{{ID: "mistral-large-2512", Alias: "mistral-large-4-b", Hidden: true, Enabled: true}},
		},
	}
	if err := store.Save(cfg); err != nil {
		t.Fatal(err)
	}

	srv := New(store, telemetry.NewStore(filepath.Join(dir, "telemetry")))

	doGen := func() ImageGenerateResponse {
		t.Helper()
		body := `{"prompt":"futuristic Jakarta coffee shop","provider":"mistral","aspectRatio":"16:9"}`
		req := httptest.NewRequest(http.MethodPost, "http://127.0.0.1:24180/api/v1/images/generate", strings.NewReader(body))
		req.Host = "127.0.0.1:24180"
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		srv.Handler().ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
		var out ImageGenerateResponse
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		return out
	}

	r1 := doGen()
	r2 := doGen()
	if r1.ProviderID == r2.ProviderID {
		t.Fatalf("expected round-robin across mistral-1 and mistral-2, got %q then %q", r1.ProviderID, r2.ProviderID)
	}
	if r1.MimeType != "image/jpeg" || r2.MimeType != "image/jpeg" {
		t.Fatalf("unexpected mimeType: %q / %q", r1.MimeType, r2.MimeType)
	}

	// Now force mistral-1 to return 429 and confirm automatic failover to mistral-2!
	failM1.Store(true)
	r3 := doGen()
	if r3.ProviderID != "mistral-2" {
		t.Fatalf("expected 429 failover to mistral-2, got %q", r3.ProviderID)
	}
	if blobCalls.Load() < 3 {
		t.Fatalf("expected >= 3 signed blob downloads without Authorization header, got %d", blobCalls.Load())
	}
}

func TestImageGenCodexLargeBase64SSEAndTypedMessage(t *testing.T) {
	issuer := newFakeSIWCIssuer(t)
	// Build a 1.35 MB binary PNG (~1.8 MB base64 on ONE single SSE line, >28x default 64KB bufio.Scanner limit!)
	largePNG := minimalTestPNG(1350 * 1024)
	largeB64 := base64.StdEncoding.EncodeToString(largePNG)

	var gotPayload map[string]any
	var gotHeaders http.Header

	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotHeaders = r.Header.Clone()
		if err := json.NewDecoder(r.Body).Decode(&gotPayload); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		_, _ = fmt.Fprintf(w, "data: {\"type\":\"response.created\",\"response\":{\"id\":\"resp_img1\",\"status\":\"in_progress\"}}\n\n")
		_, _ = fmt.Fprintf(w, "data: {\"type\":\"response.output_item.done\",\"item\":{\"id\":\"ig_1\",\"type\":\"image_generation_call\",\"status\":\"completed\",\"revised_prompt\":\"refined rocket icon\",\"result\":%q}}\n\n", largeB64)
		_, _ = fmt.Fprintf(w, "data: [DONE]\n\n")
	}))
	defer backend.Close()

	srv := newCodexTestServer(t, issuer, backend.URL)

	refPNG := base64.StdEncoding.EncodeToString(minimalTestPNG(0))
	reqPayload, _ := json.Marshal(ImageGenerateRequest{
		Prompt:      "turn this sketch into a glossy 3D app icon",
		Provider:    "auto", // auto + inputImages MUST route directly to codex!
		AspectRatio: "1:1",
		InputImages: []ImageInput{{MimeType: "image/png", Data: refPNG}},
	})
	req := httptest.NewRequest(http.MethodPost, "http://127.0.0.1:24180/api/v1/images/generate", bytes.NewReader(reqPayload))
	req.Host = "127.0.0.1:24180"
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("Codex image gen failed: status=%d body=%s", rec.Code, rec.Body.String())
	}
	var out ImageGenerateResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if out.Engine != "codex" || out.Model != "gpt-image-2" || out.MimeType != "image/png" {
		t.Fatalf("unexpected Codex output metadata: %+v", out)
	}
	if out.Bytes != len(largePNG) || out.RevisedPrompt != "refined rocket icon" {
		t.Fatalf("unexpected bytes=%d (want %d) or revisedPrompt=%q", out.Bytes, len(largePNG), out.RevisedPrompt)
	}

	// Verify strict Codex wire contract:
	// 1. Carrier model comes from cfg.Providers ("gpt-test"), NOT hardcoded "gpt-5.5"
	if gotPayload["model"] != "gpt-test" {
		t.Fatalf("carrier model = %v, want gpt-test from configured provider", gotPayload["model"])
	}
	if gotPayload["stream"] != true || gotPayload["store"] != false {
		t.Fatalf("expected stream=true & store=false, got stream=%v store=%v", gotPayload["stream"], gotPayload["store"])
	}
	// 2. Input item MUST have type: "message" and include both input_text + input_image
	inArr, _ := gotPayload["input"].([]any)
	if len(inArr) != 1 {
		t.Fatalf("expected 1 input item, got %v", gotPayload["input"])
	}
	msgItem, _ := inArr[0].(map[string]any)
	if msgItem["type"] != "message" || msgItem["role"] != "user" {
		t.Fatalf("expected typed user message item, got %v", msgItem)
	}
	contentArr, _ := msgItem["content"].([]any)
	if len(contentArr) != 2 {
		t.Fatalf("expected input_text + input_image content parts, got %d", len(contentArr))
	}
	// 3. Codex headers MUST include ChatGPT-Account-ID and OpenAI-Beta
	if gotHeaders.Get("ChatGPT-Account-ID") != "acct_test_1" {
		t.Fatalf("missing ChatGPT-Account-ID header: %v", gotHeaders)
	}
	if gotHeaders.Get("OpenAI-Beta") != "responses=experimental" {
		t.Fatalf("missing OpenAI-Beta header: %v", gotHeaders)
	}
}

func TestImageGenFireworksAndCrossEngineFailover(t *testing.T) {
	mistralFail := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
		_, _ = w.Write([]byte(`{"error":"mistral upstream outage"}`))
	}))
	defer mistralFail.Close()

	var fwPath string
	fwSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fwPath = r.URL.Path
		if r.Header.Get("Authorization") != "Bearer fw-secret" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		w.Header().Set("Content-Type", "image/jpeg")
		_, _ = w.Write(minimalTestJPEG())
	}))
	defer fwSrv.Close()

	dir := t.TempDir()
	store, err := config.NewStore(filepath.Join(dir, "config.json"))
	if err != nil {
		t.Fatal(err)
	}
	cfg := store.Get()
	cfg.Routing.ImageProvider = "mistral"
	cfg.Routing.FireworksImageModel = "flux-1-dev-fp8"
	cfg.Providers = []config.ProviderConfig{
		{
			ID: "mistral-main", Name: "Mistral", Enabled: true,
			API: "openai-compatible", BaseURL: mistralFail.URL + "/v1",
			AuthType: "bearer", APIKey: config.NewSecret("sk-m"),
		},
		{
			ID: "fireworks", Name: "Fireworks AI", Enabled: true,
			API: "openai-compatible", BaseURL: fwSrv.URL + "/inference/v1",
			AuthType: "bearer", APIKey: config.NewSecret("fw-secret"),
		},
	}
	if err := store.Save(cfg); err != nil {
		t.Fatal(err)
	}

	srv := New(store, telemetry.NewStore(filepath.Join(dir, "telemetry")))
	req := httptest.NewRequest(http.MethodPost, "http://127.0.0.1:24180/api/v1/images/generate",
		strings.NewReader(`{"prompt":"mountain sunrise","provider":"auto","aspectRatio":"16:9"}`))
	req.Host = "127.0.0.1:24180"
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("cross-engine failover failed: status=%d body=%s", rec.Code, rec.Body.String())
	}
	var out ImageGenerateResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if out.Engine != "fireworks" || out.Model != "flux-1-dev-fp8" || !out.FallbackUsed {
		t.Fatalf("expected failover to fireworks flux-1-dev-fp8 with FallbackUsed=true, got %+v", out)
	}
	wantSuffix := "/workflows/accounts/fireworks/models/flux-1-dev-fp8/text_to_image"
	if !strings.HasSuffix(fwPath, wantSuffix) {
		t.Fatalf("Fireworks URL path = %q, want suffix %q", fwPath, wantSuffix)
	}
}

func TestImageGenCrossOriginBlocked(t *testing.T) {
	dir := t.TempDir()
	store, err := config.NewStore(filepath.Join(dir, "config.json"))
	if err != nil {
		t.Fatal(err)
	}
	srv := New(store, telemetry.NewStore(filepath.Join(dir, "telemetry")))

	req := httptest.NewRequest(http.MethodPost, "http://127.0.0.1:24180/api/v1/images/generate",
		strings.NewReader(`{"prompt":"csrf test"}`))
	req.Host = "127.0.0.1:24180"
	req.Header.Set("Origin", "https://evil.example")
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for cross-origin POST /api/v1/images/generate, got %d", rec.Code)
	}
}
