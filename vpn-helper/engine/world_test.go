package engine

import (
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"golang.org/x/net/dns/dnsmessage"
	"golang.zx2c4.com/wireguard/conn"
	"golang.zx2c4.com/wireguard/device"
	"golang.zx2c4.com/wireguard/tun/netstack"

	"github.com/RL-realhyper/kite/vpn-helper/tunnel"
)

const (
	gateway       = "10.64.0.1"
	clientAddress = "10.99.0.2"
	session       = "pretend"
)

var placeholderAccount = strings.Repeat("0", 16)

type world struct {
	t       *testing.T
	api     *httptest.Server
	relay   *device.Device
	key     string
	udpPort int
	tcpPort int
	states  chan State

	mu       sync.Mutex
	udpOpen  bool
	exit     bool
	devices  int
	expiry   time.Time
	asked    []string
	streams  []net.Conn
	authSeen bool
}

func newWorld(t *testing.T) *world {
	private, public, err := tunnel.NewKey()
	if err != nil {
		t.Fatal(err)
	}
	link, network, err := netstack.CreateNetTUN([]netip.Addr{netip.MustParseAddr(gateway)}, nil, 1280)
	if err != nil {
		t.Fatal(err)
	}
	w := &world{
		t:       t,
		relay:   device.NewDevice(link, conn.NewDefaultBind(), device.NewLogger(device.LogLevelSilent, "")),
		key:     public,
		udpOpen: true,
		exit:    true,
		expiry:  time.Now().Add(time.Hour),
		states:  make(chan State, 1000),
	}
	t.Cleanup(w.relay.Close)
	raw, _ := base64.StdEncoding.DecodeString(private)
	if err := w.relay.IpcSet("private_key=" + hex.EncodeToString(raw) + "\nlisten_port=0\n"); err != nil {
		t.Fatal(err)
	}
	if err := w.relay.Up(); err != nil {
		t.Fatal(err)
	}
	status, _ := w.relay.IpcGet()
	for line := range strings.Lines(status) {
		if value, ok := strings.CutPrefix(strings.TrimSpace(line), "listen_port="); ok {
			w.udpPort, _ = strconv.Atoi(value)
		}
	}
	w.serveDNS(network)
	w.serveSites(network)
	w.serveTCPRelay()
	w.api = httptest.NewServer(http.HandlerFunc(w.serveAPI))
	t.Cleanup(w.api.Close)
	return w
}

func (w *world) serveDNS(network *netstack.Net) {
	socket, err := network.ListenUDP(&net.UDPAddr{IP: net.ParseIP(gateway), Port: 53})
	if err != nil {
		w.t.Fatal(err)
	}
	go func() {
		buffer := make([]byte, 1500)
		for {
			size, from, err := socket.ReadFrom(buffer)
			if err != nil {
				return
			}
			var query dnsmessage.Message
			if query.Unpack(buffer[:size]) != nil || len(query.Questions) != 1 {
				continue
			}
			question := query.Questions[0]
			w.mu.Lock()
			w.asked = append(w.asked, question.Name.String())
			w.mu.Unlock()
			answer := dnsmessage.Message{
				Header:    dnsmessage.Header{ID: query.ID, Response: true, RecursionAvailable: true},
				Questions: query.Questions,
			}
			if question.Type == dnsmessage.TypeA {
				answer.Answers = []dnsmessage.Resource{{
					Header: dnsmessage.ResourceHeader{Name: question.Name, Type: dnsmessage.TypeA, Class: dnsmessage.ClassINET, TTL: 60},
					Body:   &dnsmessage.AResource{A: netip.MustParseAddr(gateway).As4()},
				}}
			}
			if packed, err := answer.Pack(); err == nil {
				_, _ = socket.WriteTo(packed, from)
			}
		}
	}()
}

func (w *world) serveSites(network *netstack.Net) {
	listener, err := network.ListenTCP(&net.TCPAddr{IP: net.ParseIP(gateway), Port: 80})
	if err != nil {
		w.t.Fatal(err)
	}
	go http.Serve(listener, http.HandlerFunc(func(reply http.ResponseWriter, r *http.Request) {
		w.mu.Lock()
		defer w.mu.Unlock()
		w.authSeen = w.authSeen || r.Header.Get("Proxy-Authorization") != ""
		switch r.URL.Path {
		case "/json":
			fmt.Fprintf(reply, `{"mullvad_exit_ip":%t}`, w.exit)
		case "/echo":
			_, _ = io.Copy(reply, r.Body)
		case "/proxy-login":
			reply.WriteHeader(http.StatusProxyAuthRequired)
		default:
			fmt.Fprintf(reply, "hello from %s", r.Host)
		}
	}))
}

func (w *world) serveTCPRelay() {
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		w.t.Fatal(err)
	}
	w.t.Cleanup(func() { listener.Close() })
	w.tcpPort = listener.Addr().(*net.TCPAddr).Port
	go func() {
		for {
			stream, err := listener.Accept()
			if err != nil {
				return
			}
			w.mu.Lock()
			w.streams = append(w.streams, stream)
			w.mu.Unlock()
			go w.relayStream(stream)
		}
	}()
}

func (w *world) relayStream(stream net.Conn) {
	defer stream.Close()
	socket, err := net.Dial("udp4", fmt.Sprintf("127.0.0.1:%d", w.udpPort))
	if err != nil {
		return
	}
	defer socket.Close()
	go func() {
		buffer := make([]byte, 2+65535)
		for {
			size, err := socket.Read(buffer[2:])
			if err != nil {
				return
			}
			binary.BigEndian.PutUint16(buffer, uint16(size))
			if _, err := stream.Write(buffer[:2+size]); err != nil {
				return
			}
		}
	}()
	header := make([]byte, 2)
	for {
		if _, err := io.ReadFull(stream, header); err != nil {
			return
		}
		packet := make([]byte, binary.BigEndian.Uint16(header))
		if _, err := io.ReadFull(stream, packet); err != nil {
			return
		}
		if _, err := socket.Write(packet); err != nil {
			return
		}
	}
}

func (w *world) serveAPI(reply http.ResponseWriter, r *http.Request) {
	w.mu.Lock()
	defer w.mu.Unlock()
	fail := func(status int, code string) {
		reply.WriteHeader(status)
		fmt.Fprintf(reply, `{"code":%q}`, code)
	}
	if r.URL.Path == "/app/v1/relays" {
		w.sendServers(reply)
		return
	}
	if r.URL.Path == "/auth/v1/token" {
		var body map[string]string
		_ = json.NewDecoder(r.Body).Decode(&body)
		if body["account_number"] != placeholderAccount {
			fail(400, "INVALID_ACCOUNT")
			return
		}
		fmt.Fprintf(reply, `{"access_token":%q}`, session)
		return
	}
	if r.Header.Get("Authorization") != "Bearer "+session {
		fail(401, "INVALID_ACCESS_TOKEN")
		return
	}
	switch r.Method + " " + r.URL.Path {
	case "GET /accounts/v1/accounts/me":
		fmt.Fprintf(reply, `{"id":"me","expiry":%q}`, w.expiry.Format(time.RFC3339))
	case "POST /accounts/v1/devices":
		if w.devices >= 5 {
			fail(400, "MAX_DEVICES_REACHED")
			return
		}
		var body struct {
			Key string `json:"pubkey"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		raw, _ := base64.StdEncoding.DecodeString(body.Key)
		if err := w.relay.IpcSet("public_key=" + hex.EncodeToString(raw) + "\nallowed_ip=" + clientAddress + "/32\n"); err != nil {
			fail(500, "BAD_KEY")
			return
		}
		w.devices++
		reply.WriteHeader(http.StatusCreated)
		fmt.Fprintf(reply, `{"id":"device-1","name":"calm cloud","ipv4_address":%q,"ipv6_address":""}`, clientAddress+"/32")
	case "GET /accounts/v1/devices/device-1":
		if w.devices == 0 {
			fail(404, "DEVICE_NOT_FOUND")
			return
		}
		fmt.Fprint(reply, `{"id":"device-1"}`)
	case "DELETE /accounts/v1/devices/device-1":
		w.devices = 0
		reply.WriteHeader(http.StatusNoContent)
	default:
		fail(404, "NOT_FOUND")
	}
}

func (w *world) sendServers(reply io.Writer) {
	port := w.udpPort
	if !w.udpOpen {
		port = 1
	}
	_ = json.NewEncoder(reply).Encode(map[string]any{
		"locations": map[string]any{"se-sto": map[string]any{"country": "Sweden", "city": "Stockholm"}},
		"wireguard": map[string]any{
			"port_ranges":  [][2]int{{port, port}},
			"ipv4_gateway": gateway,
			"relays": []any{map[string]any{
				"hostname": "se-sto-test", "location": "se-sto", "active": true, "ipv4_addr_in": "127.0.0.1",
				"include_in_country": true, "weight": 1, "public_key": w.key,
			}},
		},
	})
}
