package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestStudioTopLevelNavigationGuard(t *testing.T) {
	srv := newBrowserGuardServer(t)

	// 1. Tapping http://127.0.0.1:24180/studio from another Android app sends
	// Sec-Fetch-Site: cross-site with Sec-Fetch-Mode: navigate + Sec-Fetch-Dest: document
	// and no Origin header -> must be allowed on loopback Host.
	req := httptest.NewRequest(http.MethodGet, "/studio", nil)
	req.Host = "127.0.0.1:24180"
	req.Header.Set("Sec-Fetch-Site", "cross-site")
	req.Header.Set("Sec-Fetch-Mode", "navigate")
	req.Header.Set("Sec-Fetch-Dest", "document")
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)
	if rec.Code == http.StatusForbidden {
		t.Fatalf("expected top-level GET /studio navigation to be allowed, got 403: %s", rec.Body.String())
	}

	// 2. Non-loopback Host (DNS rebinding) must STILL be blocked on /studio.
	reqRebind := httptest.NewRequest(http.MethodGet, "/studio", nil)
	reqRebind.Host = "rebind.example:24180"
	reqRebind.Header.Set("Sec-Fetch-Site", "cross-site")
	reqRebind.Header.Set("Sec-Fetch-Mode", "navigate")
	reqRebind.Header.Set("Sec-Fetch-Dest", "document")
	recRebind := httptest.NewRecorder()
	srv.Handler().ServeHTTP(recRebind, reqRebind)
	if recRebind.Code != http.StatusForbidden {
		t.Fatalf("expected DNS-rebind Host on /studio to be 403, got %d", recRebind.Code)
	}

	// 3. Cross-origin fetch/CORS request to /studio must STILL be blocked.
	reqFetch := httptest.NewRequest(http.MethodGet, "/studio", nil)
	reqFetch.Host = "127.0.0.1:24180"
	reqFetch.Header.Set("Origin", "https://evil.example")
	reqFetch.Header.Set("Sec-Fetch-Site", "cross-site")
	reqFetch.Header.Set("Sec-Fetch-Mode", "cors")
	reqFetch.Header.Set("Sec-Fetch-Dest", "empty")
	recFetch := httptest.NewRecorder()
	srv.Handler().ServeHTTP(recFetch, reqFetch)
	if recFetch.Code != http.StatusForbidden {
		t.Fatalf("expected cross-origin fetch to /studio to be 403, got %d", recFetch.Code)
	}

	// 4. Admin API routes must STILL block cross-site even with navigate headers.
	reqAPI := httptest.NewRequest(http.MethodGet, "/api/v1/overview", nil)
	reqAPI.Host = "127.0.0.1:24180"
	reqAPI.Header.Set("Sec-Fetch-Site", "cross-site")
	reqAPI.Header.Set("Sec-Fetch-Mode", "navigate")
	reqAPI.Header.Set("Sec-Fetch-Dest", "document")
	recAPI := httptest.NewRecorder()
	srv.Handler().ServeHTTP(recAPI, reqAPI)
	if recAPI.Code != http.StatusForbidden {
		t.Fatalf("expected cross-site GET /api/v1/overview to remain 403, got %d", recAPI.Code)
	}
}
