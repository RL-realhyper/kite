package proxy

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"io"
	"log"
	"net"
	"net/http"
	"net/textproto"
	"strings"
	"sync"
	"time"
)

const user = "kite"

type Dialer func(ctx context.Context, network, address string) (net.Conn, error)

type Proxy struct {
	Port  int
	Token string

	dial     Dialer
	expected []byte
	server   *http.Server
	forward  *http.Transport

	mu    sync.Mutex
	open  map[net.Conn]struct{}
	ended bool
}

func Start(dial Dialer) (*Proxy, error) {
	secret := make([]byte, 32)
	if _, err := rand.Read(secret); err != nil {
		return nil, err
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return nil, err
	}
	token := hex.EncodeToString(secret)
	p := &Proxy{
		Port:     listener.Addr().(*net.TCPAddr).Port,
		Token:    token,
		dial:     dial,
		expected: []byte("Basic " + base64.StdEncoding.EncodeToString([]byte(user+":"+token))),
		open:     map[net.Conn]struct{}{},
	}
	p.forward = &http.Transport{
		DialContext:         dial,
		DisableCompression:  true,
		MaxIdleConnsPerHost: 8,
		IdleConnTimeout:     60 * time.Second,
	}
	p.server = &http.Server{
		Handler:           p,
		ReadHeaderTimeout: 30 * time.Second,
		ErrorLog:          log.New(io.Discard, "", 0),
	}
	go p.server.Serve(listener)
	return p, nil
}

func (p *Proxy) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	given := []byte(r.Header.Get("Proxy-Authorization"))
	if subtle.ConstantTimeCompare(given, p.expected) != 1 {
		w.Header().Set("Proxy-Authenticate", `Basic realm="Kite VPN"`)
		w.Header().Set("Content-Length", "0")
		w.WriteHeader(http.StatusProxyAuthRequired)
		return
	}
	switch {
	case r.Method == http.MethodConnect:
		p.connect(w, r)
	case r.URL.Scheme == "http" && r.URL.Host != "":
		p.plain(w, r)
	default:
		http.Error(w, "Not supported", http.StatusBadRequest)
	}
}

func (p *Proxy) connect(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	remote, err := p.dial(ctx, "tcp", r.Host)
	cancel()
	if err != nil {
		http.Error(w, "The VPN could not reach this site.", http.StatusBadGateway)
		return
	}
	local, buffered, err := http.NewResponseController(w).Hijack()
	if err != nil {
		remote.Close()
		return
	}
	if !p.track(local, remote) {
		return
	}
	defer p.release(local, remote)
	if _, err := io.WriteString(local, "HTTP/1.1 200 Connected\r\n\r\n"); err != nil {
		return
	}
	finished := make(chan struct{})
	go func() {
		pour(remote, buffered.Reader)
		close(finished)
	}()
	pour(local, remote)
	<-finished
}

func pour(to net.Conn, from io.Reader) {
	_, err := io.Copy(to, from)
	if half, ok := to.(interface{ CloseWrite() error }); ok && err == nil {
		_ = half.CloseWrite()
		return
	}
	_ = to.Close()
}

func (p *Proxy) track(connections ...net.Conn) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	for _, connection := range connections {
		if p.ended {
			connection.Close()
			continue
		}
		p.open[connection] = struct{}{}
	}
	return !p.ended
}

func (p *Proxy) release(connections ...net.Conn) {
	p.mu.Lock()
	defer p.mu.Unlock()
	for _, connection := range connections {
		connection.Close()
		delete(p.open, connection)
	}
}

func (p *Proxy) CloseConnections() {
	p.mu.Lock()
	defer p.mu.Unlock()
	for connection := range p.open {
		connection.Close()
	}
	p.forward.CloseIdleConnections()
}

func (p *Proxy) Close() {
	p.mu.Lock()
	p.ended = true
	p.mu.Unlock()
	p.CloseConnections()
	_ = p.server.Close()
}

var hopHeaders = []string{
	"Connection", "Keep-Alive", "Proxy-Authenticate", "Proxy-Authorization",
	"Proxy-Connection", "Te", "Trailer", "Transfer-Encoding", "Upgrade",
}

func dropHopHeaders(header http.Header) {
	for _, line := range header.Values("Connection") {
		for name := range strings.SplitSeq(line, ",") {
			header.Del(textproto.TrimString(name))
		}
	}
	for _, name := range hopHeaders {
		header.Del(name)
	}
}

func (p *Proxy) plain(w http.ResponseWriter, r *http.Request) {
	request := r.Clone(r.Context())
	request.RequestURI = ""
	request.Close = false
	dropHopHeaders(request.Header)
	if _, sent := request.Header["User-Agent"]; !sent {
		request.Header.Set("User-Agent", "")
	}
	if r.ContentLength == 0 {
		request.Body = nil
	}
	reply, err := p.forward.RoundTrip(request)
	if err != nil {
		http.Error(w, "The VPN could not reach this site.", http.StatusBadGateway)
		return
	}
	defer reply.Body.Close()
	if reply.StatusCode == http.StatusProxyAuthRequired {
		http.Error(w, "This site sent an answer Kite does not accept.", http.StatusBadGateway)
		return
	}
	dropHopHeaders(reply.Header)
	for name, values := range reply.Header {
		w.Header()[name] = values
	}
	w.WriteHeader(reply.StatusCode)
	stream(w, reply.Body)
}

func stream(w http.ResponseWriter, body io.Reader) {
	controller := http.NewResponseController(w)
	buffer := make([]byte, 32<<10)
	for {
		size, err := body.Read(buffer)
		if size > 0 {
			if _, writeErr := w.Write(buffer[:size]); writeErr != nil {
				return
			}
			_ = controller.Flush()
		}
		if err != nil {
			return
		}
	}
}
