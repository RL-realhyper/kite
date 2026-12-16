package engine

import (
	"bufio"
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/RL-realhyper/kite/vpn-helper/mullvad"
	"github.com/RL-realhyper/kite/vpn-helper/tunnel"
)

func (w *world) engine() *Engine {
	e := New(Options{
		API:      w.api.URL,
		Check:    "http://check.test/json",
		TCPPorts: []int{w.tcpPort},
		Patience: 1500 * time.Millisecond,
		Waits:    []time.Duration{0, 50 * time.Millisecond},
		Emit:     func(state State) { w.states <- state },
	})
	w.t.Cleanup(e.Disconnect)
	return e
}

func (w *world) signIn(e *Engine) Credentials {
	w.t.Helper()
	credentials, expiry, err := e.SignIn(context.Background(), placeholderAccount)
	if err != nil {
		w.t.Fatal(err)
	}
	if expiry.Before(time.Now()) {
		w.t.Fatalf("expiry %v", expiry)
	}
	return credentials
}

func (w *world) connect(e *Engine, credentials Credentials, route Route) {
	w.t.Helper()
	if err := e.Connect(credentials, route); err != nil {
		w.t.Fatal(err)
	}
}

func (w *world) waitFor(name string) State {
	w.t.Helper()
	deadline := time.After(20 * time.Second)
	var last State
	for {
		select {
		case last = <-w.states:
			if last.State == name {
				return last
			}
		case <-deadline:
			w.t.Fatalf("never became %s; last was %s %s", name, last.State, last.Problem)
		}
	}
}

func browser(state State, token string) *http.Client {
	return &http.Client{
		Timeout: 10 * time.Second,
		Transport: &http.Transport{
			DisableKeepAlives: true,
			Proxy: http.ProxyURL(&url.URL{
				Scheme: "http",
				User:   url.UserPassword("kite", token),
				Host:   fmt.Sprintf("127.0.0.1:%d", state.Port),
			}),
		},
	}
}

func load(t *testing.T, client *http.Client, address string) (int, string) {
	t.Helper()
	reply, err := client.Get(address)
	if err != nil {
		t.Fatal(err)
	}
	defer reply.Body.Close()
	body, _ := io.ReadAll(reply.Body)
	return reply.StatusCode, string(body)
}

func openThrough(t *testing.T, state State, target string) (net.Conn, *bufio.Reader) {
	t.Helper()
	stream, err := net.Dial("tcp", fmt.Sprintf("127.0.0.1:%d", state.Port))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { stream.Close() })
	login := base64.StdEncoding.EncodeToString([]byte("kite:" + state.Token))
	fmt.Fprintf(stream, "CONNECT %s HTTP/1.1\r\nHost: %s\r\nProxy-Authorization: Basic %s\r\n\r\n", target, target, login)
	reader := bufio.NewReader(stream)
	reply, err := http.ReadResponse(reader, &http.Request{Method: http.MethodConnect})
	if err != nil {
		t.Fatal(err)
	}
	if reply.StatusCode != http.StatusOK {
		t.Fatalf("CONNECT gave %d", reply.StatusCode)
	}
	return stream, reader
}

func TestPagesLoadThroughTheTunnel(t *testing.T) {
	w := newWorld(t)
	e := w.engine()
	w.connect(e, w.signIn(e), Route{Location: "se", Transport: "udp"})
	state := w.waitFor(Connected)
	if !state.Verified || state.City != "Stockholm" || state.Server != "se-sto-test" {
		t.Fatalf("got %s %s verified=%t", state.City, state.Server, state.Verified)
	}
	client := browser(state, state.Token)
	if status, body := load(t, client, "http://site.test/"); status != 200 || body != "hello from site.test" {
		t.Fatalf("got %d %q", status, body)
	}
	long := strings.Repeat("cloud ", 100_000)
	reply, err := client.Post("http://site.test/echo", "text/plain", strings.NewReader(long))
	if err != nil {
		t.Fatal(err)
	}
	echoed, _ := io.ReadAll(reply.Body)
	reply.Body.Close()
	if string(echoed) != long {
		t.Fatalf("sent %d bytes, got %d back", len(long), len(echoed))
	}
	stream, reader := openThrough(t, state, "secure.test:80")
	fmt.Fprint(stream, "GET / HTTP/1.1\r\nHost: secure.test\r\nConnection: close\r\n\r\n")
	answer, err := io.ReadAll(reader)
	if err != nil || !strings.Contains(string(answer), "hello from secure.test") {
		t.Fatalf("got %q %v", answer, err)
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	if asked := strings.Join(w.asked, " "); !strings.Contains(asked, " site.test.") || !strings.Contains(asked, "secure.test.") {
		t.Fatalf("names were not looked up inside the tunnel: %s", asked)
	}
	if w.authSeen {
		t.Fatal("a website was sent the proxy password")
	}
}

func TestStrangersCannotUseTheProxy(t *testing.T) {
	w := newWorld(t)
	e := w.engine()
	w.connect(e, w.signIn(e), Route{Location: "se", Transport: "udp"})
	state := w.waitFor(Connected)
	if status, _ := load(t, browser(state, "wrong"), "http://site.test/"); status != http.StatusProxyAuthRequired {
		t.Fatalf("wrong password gave %d", status)
	}
	if status, _ := load(t, http.DefaultClient, fmt.Sprintf("http://127.0.0.1:%d/", state.Port)); status != http.StatusProxyAuthRequired {
		t.Fatalf("no password gave %d", status)
	}
	if status, _ := load(t, browser(state, state.Token), "http://site.test/proxy-login"); status != http.StatusBadGateway {
		t.Fatalf("a website asking for the proxy password gave %d", status)
	}
}

func TestAutomaticFallsBackToTCP(t *testing.T) {
	w := newWorld(t)
	w.udpOpen = false
	e := w.engine()
	w.connect(e, w.signIn(e), Route{Transport: "auto"})
	state := w.waitFor(Connected)
	if status, body := load(t, browser(state, state.Token), "http://site.test/"); status != 200 {
		t.Fatalf("got %d %q", status, body)
	}
}

func TestDroppedTunnelBlocksThenReconnects(t *testing.T) {
	w := newWorld(t)
	e := w.engine()
	w.connect(e, w.signIn(e), Route{Location: "se-sto", Transport: "tcp"})
	first := w.waitFor(Connected)
	stream, reader := openThrough(t, first, "secure.test:80")
	w.mu.Lock()
	for _, relayed := range w.streams {
		relayed.Close()
	}
	w.mu.Unlock()
	w.waitFor(Reconnecting)
	_ = stream.SetReadDeadline(time.Now().Add(5 * time.Second))
	var slow net.Error
	if _, err := reader.ReadByte(); err == nil || errors.As(err, &slow) && slow.Timeout() {
		t.Fatalf("an old connection stayed open: %v", err)
	}
	second := w.waitFor(Connected)
	if second.Port != first.Port || second.Token != first.Token {
		t.Fatal("the browser would have to change its proxy after a reconnect")
	}
	if status, _ := load(t, browser(second, second.Token), "http://site.test/"); status != 200 {
		t.Fatalf("got %d after reconnecting", status)
	}
}

func TestNothingLoadsWithoutATunnel(t *testing.T) {
	w := newWorld(t)
	w.exit = false
	e := w.engine()
	w.connect(e, w.signIn(e), Route{Location: "se", Transport: "udp"})
	state := w.waitFor(Connecting)
	if status, _ := load(t, browser(state, state.Token), "http://site.test/"); status != http.StatusBadGateway {
		t.Fatalf("got %d while not connected", status)
	}
	for state.Problem != "not_protected" {
		state = w.waitFor(Connecting)
	}
	if status, _ := load(t, browser(state, state.Token), "http://site.test/"); status != http.StatusBadGateway {
		t.Fatalf("got %d through an unverified server", status)
	}
	e.Disconnect()
	if _, err := net.DialTimeout("tcp", fmt.Sprintf("127.0.0.1:%d", state.Port), time.Second); err == nil {
		t.Fatal("the proxy is still open after disconnecting")
	}
}

func TestAccountProblemsAreNamed(t *testing.T) {
	w := newWorld(t)
	e := w.engine()
	if _, _, err := e.SignIn(context.Background(), "wrong"); !errors.Is(err, mullvad.InvalidAccount) {
		t.Fatalf("got %v", err)
	}
	credentials := w.signIn(e)
	w.mu.Lock()
	w.devices = 5
	w.mu.Unlock()
	if _, _, err := e.SignIn(context.Background(), placeholderAccount); !errors.Is(err, mullvad.TooManyDevices) {
		t.Fatalf("got %v", err)
	}
	if err := e.SignOut(context.Background(), credentials); err != nil {
		t.Fatal(err)
	}
	credentials.PrivateKey, _, _ = tunnel.NewKey()
	w.connect(e, credentials, Route{Location: "se", Transport: "udp"})
	if state := w.waitFor(Failed); state.Problem != string(mullvad.DeviceRemoved) {
		t.Fatalf("got %s", state.Problem)
	}
	w.mu.Lock()
	w.devices, w.expiry = 1, time.Now().Add(-time.Hour)
	w.mu.Unlock()
	w.connect(e, credentials, Route{Location: "se", Transport: "udp"})
	if state := w.waitFor(Failed); state.Problem != "no_time_left" {
		t.Fatalf("got %s", state.Problem)
	}
}

func TestBlockingChoosesTheResolver(t *testing.T) {
	cases := map[int]string{0: gateway, 1: "100.64.0.1", 7: "100.64.0.7", 64: gateway}
	for blocking, want := range cases {
		if got := resolver(gateway, blocking); got.String() != want {
			t.Errorf("%d gave %s", blocking, got)
		}
	}
}
