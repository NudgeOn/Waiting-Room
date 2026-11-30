// SPDX-License-Identifier: Apache-2.0
package adminserver

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestApplicationUIRoutes(t *testing.T) {
	for _, path := range []string{"/auth/session", "/rooms", "/rooms/new", "/settings", "/dashboard/runtime", "/dashboard/admissions", "/rooms/sale", "/rooms/sale/operations", "/rooms/sale/settings", "/rooms/sale/schedule", "/rooms/sale/verification"} {
		if !applicationUIRoute(path, false) {
			t.Errorf("valid route rejected: %s", path)
		}
		if applicationUIRoute(path, true) {
			t.Errorf("setup listener exposes application: %s", path)
		}
	}
	for _, path := range []string{"//example.test", "/rooms/%73ale", "/rooms/SALE", "/rooms/sale/unknown", "/rooms/sale/", "/rooms/sale?tab=settings", "/rooms/../settings", "/api/admin/v1/config/draft", "/assets/missing.js"} {
		if applicationUIRoute(path, false) {
			t.Errorf("invalid route accepted: %s", path)
		}
	}
}

func TestMissingConsolePageKeepsStatusAndOffersReturnLink(t *testing.T) {
	for _, method := range []string{"GET", "HEAD"} {
		r := httptest.NewRequest(method, "/missing", nil)
		r.Header.Set("Accept", "text/html")
		w := httptest.NewRecorder()
		boundaryError(w, r, 404, "NOT_FOUND")
		if w.Code != 404 || !strings.HasPrefix(w.Header().Get("Content-Type"), "text/html") {
			t.Fatalf("unexpected response for %s", method)
		}
		if method == "GET" && !strings.Contains(w.Body.String(), `href="/"`) || method == "HEAD" && w.Body.Len() != 0 {
			t.Fatalf("unexpected body for %s", method)
		}
	}
}
