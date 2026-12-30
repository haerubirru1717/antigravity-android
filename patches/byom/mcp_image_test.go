package antigravity

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func makeLargeMCPTestPNG(minRawBytes int) []byte {
	var buf bytes.Buffer
	img := image.NewNRGBA(image.Rect(0, 0, 16, 16))
	for y := 0; y < 16; y++ {
		for x := 0; x < 16; x++ {
			img.SetNRGBA(x, y, color.NRGBA{R: uint8(x * 15), G: uint8(y * 15), B: 180, A: 255})
		}
	}
	_ = png.Encode(&buf, img)
	raw := buf.Bytes()
	if len(raw) >= minRawBytes {
		return raw
	}
	// Pad after IEND so raw size exceeds 1.5 MB (>2 MB base64 JSON, proving 1 MB LimitReader is bypassed!)
	out := make([]byte, minRawBytes)
	copy(out, raw)
	for i := len(raw); i < len(out); i++ {
		out[i] = byte((i * 17) & 0xff)
	}
	return out
}

func TestMCPGenerateImageLargePayloadAndPathSafety(t *testing.T) {
	largePNG := makeLargeMCPTestPNG(1600 * 1024) // 1.6 MB raw -> ~2.15 MB base64 JSON (>1 MB old LimitReader!)
	largeB64 := base64.StdEncoding.EncodeToString(largePNG)

	var gotReq map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/v1/images/generate" || r.Method != http.MethodPost {
			http.NotFound(w, r)
			return
		}
		_ = json.NewDecoder(r.Body).Decode(&gotReq)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"ok":            true,
			"providerId":    "mistral-1",
			"engine":        "mistral",
			"model":         "flux-image",
			"mimeType":      "image/png",
			"imageBase64":   largeB64,
			"bytes":         len(largePNG),
			"latencyMs":     4120,
			"revisedPrompt": "clean 3D rocket icon",
		})
	}))
	defer srv.Close()

	dir := t.TempDir()
	outFile := filepath.Join(dir, "nested", "rocket.png")

	results := callMCPBatch(t, srv.URL, map[string]any{
		"name": "byom_generate_image",
		"arguments": map[string]any{
			"prompt":       "minimal 3D rocket icon",
			"output_path":  outFile,
			"provider":     "mistral",
			"aspect_ratio": "16:9",
		},
	})
	if results[0].IsError {
		t.Fatalf("byom_generate_image unexpectedly failed: %s", results[0].Text)
	}
	if strings.Contains(results[0].Text, "imageBase64") || len(results[0].Text) > 2048 {
		t.Fatalf("MCP response must stay compact and omit raw base64, got len=%d: %s", len(results[0].Text), results[0].Text)
	}

	var meta map[string]any
	if err := json.Unmarshal([]byte(results[0].Text), &meta); err != nil {
		t.Fatalf("unmarshal MCP output: %v\n%s", err, results[0].Text)
	}
	savedPath, _ := meta["savedPath"].(string)
	diskBytes, err := os.ReadFile(savedPath)
	if err != nil {
		t.Fatalf("read saved image %q: %v", savedPath, err)
	}
	if !bytes.Equal(diskBytes, largePNG) {
		t.Fatalf("saved bytes len=%d, want %d", len(diskBytes), len(largePNG))
	}
	if gotReq["aspectRatio"] != "16:9" || gotReq["provider"] != "mistral" {
		t.Fatalf("unexpected gateway request body: %#v", gotReq)
	}

	// Security checks: reject non-image extensions, path traversal, and symlink overwrite!
	victim := filepath.Join(dir, "secret.json")
	if err := os.WriteFile(victim, []byte(`{"keep":true}`), 0o600); err != nil {
		t.Fatal(err)
	}
	symlinkPNG := filepath.Join(dir, "evil.png")
	if err := os.Symlink(victim, symlinkPNG); err != nil {
		t.Fatal(err)
	}

	badCalls := []map[string]any{
		{"name": "byom_generate_image", "arguments": map[string]any{"prompt": "x", "output_path": filepath.Join(dir, "bad.json")}},
		{"name": "byom_generate_image", "arguments": map[string]any{"prompt": "x", "output_path": dir + "/../escape.png"}},
		{"name": "byom_generate_image", "arguments": map[string]any{"prompt": "x", "output_path": symlinkPNG}},
	}
	for i, res := range callMCPBatch(t, srv.URL, badCalls...) {
		if !res.IsError {
			t.Fatalf("unsafe call %d unexpectedly succeeded: %#v", i, res)
		}
	}
	victimAfter, _ := os.ReadFile(victim)
	if string(victimAfter) != `{"keep":true}` {
		t.Fatalf("symlink victim was modified: %q", string(victimAfter))
	}
}
