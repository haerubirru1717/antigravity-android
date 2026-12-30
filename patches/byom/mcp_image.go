package antigravity

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	"image/png"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const (
	mcpImageHTTPTimeout   = 180 * time.Second
	maxMCPImageBodyBytes  = 32 << 20 // 32 MB response ceiling for base64 PNG/JPEG
	maxMCPInputImageBytes = 10 << 20 // 10 MB per input reference image
)

func mcpGenerateImageToolDef() map[string]any {
	return map[string]any{
		"name":        "byom_generate_image",
		"description": "Generate a new image or edit reference images using connected agy-byom providers (Mistral FLUX multi-account pool, ChatGPT Codex OAuth gpt-image-2, Fireworks AI FLUX.1, or OpenAI gpt-image-1) and save it atomically to output_path.",
		"inputSchema": map[string]any{
			"type":     "object",
			"required": []string{"prompt", "output_path"},
			"properties": map[string]any{
				"prompt": map[string]any{
					"type":        "string",
					"description": "Detailed visual description of the image to create, or editing instructions when input_image_paths is provided.",
				},
				"output_path": map[string]any{
					"type":        "string",
					"description": "Local file path where the generated image will be saved (must end with .png, .jpg, .jpeg, or .webp).",
				},
				"provider": map[string]any{
					"type":        "string",
					"enum":        []string{"auto", "mistral", "codex", "fireworks", "openai"},
					"description": "Image engine to use. Defaults to 'auto' (uses codex gpt-image-2 when editing input_image_paths, otherwise follows BYOM routing default with automatic failover).",
				},
				"aspect_ratio": map[string]any{
					"type":        "string",
					"enum":        []string{"1:1", "16:9", "9:16", "4:3", "3:4"},
					"description": "Target aspect ratio. Defaults to '1:1'.",
				},
				"input_image_paths": map[string]any{
					"type":        "array",
					"items":       map[string]any{"type": "string"},
					"description": "Optional list of up to 4 local PNG/JPEG/WEBP file paths to edit or use as visual references (routed to ChatGPT Codex gpt-image-2).",
				},
			},
		},
	}
}

func normalizeAllowedImageExt(ext string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(ext)) {
	case ".png":
		return ".png", true
	case ".jpg", ".jpeg":
		return ".jpg", true
	case ".webp":
		return ".webp", true
	default:
		return "", false
	}
}

func resolveSafeImageTargetPath(rawPath string) (string, string, error) {
	p := strings.TrimSpace(rawPath)
	if p == "" {
		return "", "", errors.New("output_path is required")
	}
	if strings.HasPrefix(p, "~/") {
		if home, err := os.UserHomeDir(); err == nil && home != "" {
			p = filepath.Join(home, p[2:])
		}
	}
	for _, seg := range strings.Split(filepath.ToSlash(p), "/") {
		if seg == ".." {
			return "", "", errors.New("output_path must not contain '..' path traversal segments")
		}
	}
	if !filepath.IsAbs(p) {
		cwd, err := os.Getwd()
		if err != nil {
			return "", "", fmt.Errorf("resolve relative output_path: %w", err)
		}
		p = filepath.Join(cwd, p)
	}
	clean := filepath.Clean(p)
	normExt, ok := normalizeAllowedImageExt(filepath.Ext(clean))
	if !ok {
		return "", "", fmt.Errorf("output_path %q must end with .png, .jpg, .jpeg, or .webp", rawPath)
	}

	// Reject symlinks or directories at the target file itself before touching parent dirs.
	if fi, err := os.Lstat(clean); err == nil {
		if fi.Mode()&os.ModeSymlink != 0 {
			return "", "", fmt.Errorf("refusing to overwrite symlink at %q", clean)
		}
		if fi.IsDir() {
			return "", "", fmt.Errorf("output_path %q points to a directory", clean)
		}
	}

	parent := filepath.Dir(clean)
	if err := os.MkdirAll(parent, 0o755); err != nil {
		return "", "", fmt.Errorf("create parent directory %q: %w", parent, err)
	}
	// Resolve legitimate OS directory symlinks (such as Android /sdcard -> /storage/emulated/0)
	// after creating parent, then re-verify target Lstat inside resolved parent.
	realParent, err := filepath.EvalSymlinks(parent)
	if err != nil {
		realParent = parent
	}
	finalTarget := filepath.Join(realParent, filepath.Base(clean))
	if fi, err := os.Lstat(finalTarget); err == nil {
		if fi.Mode()&os.ModeSymlink != 0 {
			return "", "", fmt.Errorf("refusing to overwrite symlink at %q", finalTarget)
		}
		if fi.IsDir() {
			return "", "", fmt.Errorf("output_path %q points to a directory", finalTarget)
		}
	}
	return finalTarget, normExt, nil
}

func readSafeInputImage(rawPath string) (map[string]any, error) {
	p := strings.TrimSpace(rawPath)
	if p == "" {
		return nil, errors.New("empty path in input_image_paths")
	}
	if strings.HasPrefix(p, "~/") {
		if home, err := os.UserHomeDir(); err == nil && home != "" {
			p = filepath.Join(home, p[2:])
		}
	}
	if !filepath.IsAbs(p) {
		if cwd, err := os.Getwd(); err == nil {
			p = filepath.Join(cwd, p)
		}
	}
	clean := filepath.Clean(p)
	fi, err := os.Lstat(clean)
	if err != nil {
		return nil, fmt.Errorf("input image %q: %w", rawPath, err)
	}
	if fi.Mode()&os.ModeSymlink != 0 {
		return nil, fmt.Errorf("input image %q must not be a symlink", rawPath)
	}
	if !fi.Mode().IsRegular() {
		return nil, fmt.Errorf("input image %q is not a regular file", rawPath)
	}
	if fi.Size() > maxMCPInputImageBytes {
		return nil, fmt.Errorf("input image %q exceeds 10 MB limit", rawPath)
	}
	data, err := os.ReadFile(clean)
	if err != nil {
		return nil, fmt.Errorf("read input image %q: %w", rawPath, err)
	}
	mimeType, ok := detectMCPImageMime(data)
	if !ok {
		return nil, fmt.Errorf("input image %q is not a valid PNG, JPEG, or WEBP file", rawPath)
	}
	return map[string]any{
		"mimeType": mimeType,
		"data":     base64.StdEncoding.EncodeToString(data),
	}, nil
}

func detectMCPImageMime(data []byte) (string, bool) {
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

func alignBytesAndExtension(targetPath, wantExt, actualMime string, raw []byte) (string, string, []byte) {
	switch actualMime {
	case "image/png":
		if wantExt == ".png" {
			return targetPath, "image/png", raw
		}
		if wantExt == ".jpg" {
			if img, err := png.Decode(bytes.NewReader(raw)); err == nil {
				var buf bytes.Buffer
				if jpeg.Encode(&buf, img, &jpeg.Options{Quality: 94}) == nil {
					return targetPath, "image/jpeg", buf.Bytes()
				}
			}
		}
		return replaceFileExt(targetPath, ".png"), "image/png", raw

	case "image/jpeg":
		if wantExt == ".jpg" {
			return targetPath, "image/jpeg", raw
		}
		if wantExt == ".png" {
			if img, _, err := image.Decode(bytes.NewReader(raw)); err == nil {
				var buf bytes.Buffer
				if png.Encode(&buf, img) == nil {
					return targetPath, "image/png", buf.Bytes()
				}
			}
		}
		return replaceFileExt(targetPath, ".jpg"), "image/jpeg", raw

	case "image/webp":
		if wantExt == ".webp" {
			return targetPath, "image/webp", raw
		}
		return replaceFileExt(targetPath, ".webp"), "image/webp", raw
	}
	return targetPath, actualMime, raw
}

func replaceFileExt(p, newExt string) string {
	ext := filepath.Ext(p)
	return p[:len(p)-len(ext)] + newExt
}

func writeFileAtomically(finalPath string, data []byte) error {
	if fi, err := os.Lstat(finalPath); err == nil {
		if fi.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("refusing to overwrite symlink at %q", finalPath)
		}
		if fi.IsDir() {
			return fmt.Errorf("refusing to overwrite directory at %q", finalPath)
		}
	}
	parent := filepath.Dir(finalPath)
	tmp, err := os.CreateTemp(parent, ".byom-img-*.tmp")
	if err != nil {
		return err
	}
	tmpName := tmp.Name()
	cleanup := true
	defer func() {
		if cleanup {
			_ = os.Remove(tmpName)
		}
	}()
	if _, err := tmp.Write(data); err != nil {
		_ = tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	_ = os.Chmod(tmpName, 0o644)
	if err := os.Rename(tmpName, finalPath); err != nil {
		return err
	}
	cleanup = false
	return nil
}

func handleMCPGenerateImage(baseURL string, args map[string]any) (string, bool) {
	prompt, _ := args["prompt"].(string)
	prompt = strings.TrimSpace(prompt)
	if prompt == "" {
		return "prompt is required", true
	}
	rawOutPath, _ := args["output_path"].(string)
	targetPath, normExt, err := resolveSafeImageTargetPath(rawOutPath)
	if err != nil {
		return err.Error(), true
	}

	provider, _ := args["provider"].(string)
	provider = strings.ToLower(strings.TrimSpace(provider))
	if provider == "" {
		provider = "auto"
	}
	switch provider {
	case "auto", "mistral", "codex", "fireworks", "openai":
	default:
		return fmt.Sprintf("invalid provider %q (want auto, mistral, codex, fireworks, or openai)", provider), true
	}

	aspectRatio, _ := args["aspect_ratio"].(string)
	aspectRatio = strings.TrimSpace(aspectRatio)
	if aspectRatio == "" {
		aspectRatio = "1:1"
	}
	switch aspectRatio {
	case "1:1", "16:9", "9:16", "4:3", "3:4":
	default:
		return fmt.Sprintf("invalid aspect_ratio %q (want 1:1, 16:9, 9:16, 4:3, or 3:4)", aspectRatio), true
	}

	var inputImages []map[string]any
	if rawList, exists := args["input_image_paths"]; exists && rawList != nil {
		arr, ok := rawList.([]any)
		if !ok {
			return "input_image_paths must be an array of file path strings", true
		}
		if len(arr) > 4 {
			return "input_image_paths supports at most 4 images", true
		}
		for _, item := range arr {
			s, ok := item.(string)
			if !ok {
				return "input_image_paths entries must be strings", true
			}
			encImg, readErr := readSafeInputImage(s)
			if readErr != nil {
				return readErr.Error(), true
			}
			inputImages = append(inputImages, encImg)
		}
	}

	outputFmt := "png"
	switch normExt {
	case ".jpg":
		outputFmt = "jpeg"
	case ".webp":
		outputFmt = "webp"
	}

	reqBody := map[string]any{
		"prompt":       prompt,
		"provider":     provider,
		"aspectRatio":  aspectRatio,
		"outputFormat": outputFmt,
	}
	if len(inputImages) > 0 {
		reqBody["inputImages"] = inputImages
	}
	payloadBytes, err := json.Marshal(reqBody)
	if err != nil {
		return "marshal image request: " + err.Error(), true
	}

	imgClient := &http.Client{Timeout: mcpImageHTTPTimeout}
	endpoint := strings.TrimRight(baseURL, "/") + "/api/v1/images/generate"
	httpReq, err := http.NewRequest(http.MethodPost, endpoint, bytes.NewReader(payloadBytes))
	if err != nil {
		return "build gateway request: " + err.Error(), true
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "application/json")

	res, err := imgClient.Do(httpReq)
	if err != nil {
		return fmt.Sprintf("agy-byom gateway not reachable at %s: %v. Ensure Antigravity Dev BYOM gateway is running.", baseURL, err), true
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, maxMCPImageBodyBytes))
	if err != nil {
		return "failed to read gateway image response: " + err.Error(), true
	}

	var parsed struct {
		OK            bool   `json:"ok"`
		Error         string `json:"error"`
		ProviderID    string `json:"providerId"`
		AccountID     string `json:"accountId"`
		Engine        string `json:"engine"`
		Model         string `json:"model"`
		MimeType      string `json:"mimeType"`
		ImageBase64   string `json:"imageBase64"`
		LatencyMs     int64  `json:"latencyMs"`
		RevisedPrompt string `json:"revisedPrompt"`
		RouteReason   string `json:"routeReason"`
		FallbackUsed  bool   `json:"fallbackUsed"`
	}
	_ = json.Unmarshal(body, &parsed)
	if res.StatusCode < 200 || res.StatusCode >= 300 || !parsed.OK || strings.TrimSpace(parsed.ImageBase64) == "" {
		msg := strings.TrimSpace(parsed.Error)
		if msg == "" {
			msg = strings.TrimSpace(string(body))
		}
		return fmt.Sprintf("image generation failed (HTTP %d): %s", res.StatusCode, msg), true
	}

	rawImg, err := base64.StdEncoding.DecodeString(strings.TrimSpace(parsed.ImageBase64))
	if err != nil {
		return "decode imageBase64 from gateway: " + err.Error(), true
	}
	actualMime, ok := detectMCPImageMime(rawImg)
	if !ok {
		return "gateway returned invalid image bytes", true
	}

	savedPath, finalMime, finalBytes := alignBytesAndExtension(targetPath, normExt, actualMime, rawImg)
	if err := writeFileAtomically(savedPath, finalBytes); err != nil {
		return "save generated image: " + err.Error(), true
	}

	out := map[string]any{
		"ok":         true,
		"savedPath":  savedPath,
		"mimeType":   finalMime,
		"bytes":      len(finalBytes),
		"providerId": parsed.ProviderID,
		"engine":     parsed.Engine,
		"model":      parsed.Model,
		"latencyMs":  parsed.LatencyMs,
	}
	if parsed.AccountID != "" {
		out["accountId"] = parsed.AccountID
	}
	if parsed.RevisedPrompt != "" {
		out["revisedPrompt"] = parsed.RevisedPrompt
	}
	if parsed.RouteReason != "" {
		out["routeReason"] = parsed.RouteReason
	}
	if parsed.FallbackUsed {
		out["fallbackUsed"] = true
	}
	b, _ := json.MarshalIndent(out, "", "  ")
	return string(b), false
}
