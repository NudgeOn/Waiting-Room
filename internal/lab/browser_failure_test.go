// SPDX-License-Identifier: Apache-2.0
package lab

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

type failedBrowserTransport struct{}

func (failedBrowserTransport) RoundTrip(*http.Request) (*http.Response, error) {
	return nil, errors.New("unreachable fixture coordinator")
}

func TestBrowserNavigationTransportFailure(t *testing.T) {
	for _, existing := range []bool{false, true} {
		for _, method := range []string{"GET", "HEAD"} {
			for _, html := range []bool{false, true} {
				b, err := newBrowserGateway("http://127.0.0.1:1", "service", nil, failedBrowserTransport{}, "calm")
				if err != nil {
					t.Fatal(err)
				}
				r := httptest.NewRequest(method, "http://127.0.0.1:18080/shop?private=hidden", nil)
				if html {
					r.Header.Set("Accept", "text/html")
				}
				if existing {
					r.AddCookie(&http.Cookie{Name: b.queueCookie(), Value: "private-ticket"})
				}
				prepareTestBrowser(t, b, r)
				w := httptest.NewRecorder()
				b.join(w, r)
				if w.Code != 503 || w.Header().Get("Cache-Control") != "no-store" {
					t.Fatalf("failure contract: %d", w.Code)
				}
				if html {
					if !strings.HasPrefix(w.Header().Get("Content-Type"), "text/html") {
						t.Errorf("existing=%v method=%s: navigation failure lacks HTML retry page", existing, method)
					}
					if method == "GET" && !strings.Contains(w.Body.String(), "다시 확인하기") {
						t.Error("missing retry link")
					}
					if method == "HEAD" && w.Body.Len() != 0 {
						t.Error("HEAD response has body")
					}
				} else if !strings.Contains(w.Header().Get("Content-Type"), "json") {
					t.Error("app failure must remain JSON")
				}
				for _, secret := range []string{"private-ticket", "private=hidden", "unreachable fixture coordinator"} {
					if strings.Contains(w.Body.String(), secret) {
						t.Error("failure page leaked request or transport details")
					}
				}
			}
		}
	}
}

func TestOriginFailureDistinguishesNavigationFromAPI(t *testing.T) {
	upstream, err := url.Parse("http://127.0.0.1:1")
	if err != nil {
		t.Fatal(err)
	}
	gateway, err := newBrowserGateway(upstream.String(), "fixture", nil, failedBrowserTransport{}, "calm")
	if err != nil {
		t.Fatal(err)
	}
	handler := gatewayHandler(upstream, upstream, "fixture", nil, failedBrowserTransport{}, failedBrowserTransport{}, gateway, true, nil, "OFF")
	for _, accept := range []string{"text/html", "application/json"} {
		req := httptest.NewRequest("GET", "http://127.0.0.1:18080/shop", nil)
		req.Header.Set("Accept", accept)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req)
		if w.Code != 503 {
			t.Fatalf("expected origin failure, got %d", w.Code)
		}
		if accept == "text/html" {
			if !strings.Contains(w.Body.String(), "서비스에 연결할 수 없어요") || strings.Contains(w.Body.String(), "잠시 입장을 멈췄어요") {
				t.Error("origin failure shown as paused admission")
			}
		} else if !strings.Contains(w.Header().Get("Content-Type"), "json") || !strings.Contains(w.Body.String(), "QUEUE_UNAVAILABLE") {
			t.Error("API error contract changed")
		}
	}
}
