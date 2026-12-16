package engine

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/netip"
	"sync"
	"sync/atomic"
	"time"

	"github.com/RL-realhyper/kite/vpn-helper/mullvad"
	"github.com/RL-realhyper/kite/vpn-helper/proxy"
	"github.com/RL-realhyper/kite/vpn-helper/tunnel"
)

const (
	Off          = "off"
	Connecting   = "connecting"
	Connected    = "connected"
	Reconnecting = "reconnecting"
	Failed       = "failed"

	fastest        = "fastest"
	everyDNSFilter = 63
)

var (
	errNoTunnel  = errors.New("the tunnel is down")
	errNotExit   = errors.New("not leaving through mullvad")
	errNoServers = errors.New("no server there")
)

type Options struct {
	API         string
	Check       string
	TCPPorts    []int
	Patience    time.Duration
	ServerDelay time.Duration
	Waits       []time.Duration
	Emit        func(State)
}

type Credentials struct {
	Account    string   `json:"account"`
	DeviceID   string   `json:"deviceId"`
	DeviceName string   `json:"deviceName"`
	PrivateKey string   `json:"privateKey"`
	Addresses  []string `json:"addresses"`
}

type Route struct {
	Location  string `json:"location"`
	Transport string `json:"transport"`
	Blocking  int    `json:"blocking"`
}

type State struct {
	State    string `json:"state"`
	Port     int    `json:"port,omitempty"`
	Token    string `json:"token,omitempty"`
	Country  string `json:"country,omitempty"`
	City     string `json:"city,omitempty"`
	Server   string `json:"server,omitempty"`
	Verified bool   `json:"verified,omitempty"`
	Problem  string `json:"problem,omitempty"`
}

type Engine struct {
	options Options
	api     *mullvad.Client
	current atomic.Pointer[tunnel.Tunnel]

	mu      sync.Mutex
	servers *mullvad.ServerList
	fetched time.Time
	proxy   *proxy.Proxy
	stop    context.CancelFunc
	stopped chan struct{}
}

func New(options Options) *Engine {
	if options.API == "" {
		options.API = mullvad.DefaultAPI
	}
	if options.Check == "" {
		options.Check = "https://am.i.mullvad.net/json"
	}
	if len(options.TCPPorts) == 0 {
		options.TCPPorts = []int{443, 80, 5001}
	}
	if options.Patience == 0 {
		options.Patience = 7 * time.Second
	}
	if options.ServerDelay == 0 {
		options.ServerDelay = 2 * time.Second
	}
	if len(options.Waits) == 0 {
		options.Waits = []time.Duration{0, time.Second, 3 * time.Second, 10 * time.Second, 30 * time.Second}
	}
	e := &Engine{options: options}
	e.api = mullvad.NewClient(options.API, e.dialAPI)
	return e
}

func (e *Engine) dialAPI(ctx context.Context, network, address string) (net.Conn, error) {
	if active := e.current.Load(); active != nil {
		return active.Dial(ctx, network, address)
	}
	return (&net.Dialer{Timeout: 10 * time.Second}).DialContext(ctx, network, address)
}

func (e *Engine) dialSite(ctx context.Context, network, address string) (net.Conn, error) {
	active := e.current.Load()
	if active == nil {
		return nil, errNoTunnel
	}
	return active.Dial(ctx, network, address)
}

func (e *Engine) SignIn(ctx context.Context, account string) (Credentials, time.Time, error) {
	private, public, err := tunnel.NewKey()
	if err != nil {
		return Credentials{}, time.Time{}, err
	}
	device, expiry, err := e.api.AddDevice(ctx, account, public)
	if err != nil {
		return Credentials{}, time.Time{}, err
	}
	return Credentials{
		Account:    account,
		DeviceID:   device.ID,
		DeviceName: device.Name,
		PrivateKey: private,
		Addresses:  device.Addresses,
	}, expiry, nil
}

func (e *Engine) SignOut(ctx context.Context, credentials Credentials) error {
	e.Disconnect()
	return e.api.RemoveDevice(ctx, credentials.Account, credentials.DeviceID)
}

func (e *Engine) Account(ctx context.Context, credentials Credentials) (time.Time, error) {
	return e.api.CheckDevice(ctx, credentials.Account, credentials.DeviceID)
}

func (e *Engine) Countries(ctx context.Context) ([]mullvad.Country, error) {
	servers, err := e.serverList(ctx)
	if err != nil {
		return nil, err
	}
	return servers.Countries(), nil
}

func (e *Engine) serverList(ctx context.Context) (*mullvad.ServerList, error) {
	e.mu.Lock()
	known, age := e.servers, time.Since(e.fetched)
	e.mu.Unlock()
	if known != nil && age < 6*time.Hour {
		return known, nil
	}
	fresh, err := e.api.Servers(ctx)
	if err != nil {
		if known != nil {
			return known, nil
		}
		return nil, err
	}
	e.mu.Lock()
	e.servers, e.fetched = fresh, time.Now()
	e.mu.Unlock()
	return fresh, nil
}

func (e *Engine) Connect(credentials Credentials, route Route) error {
	addresses, err := mullvad.ParseAddresses(credentials.Addresses)
	if err != nil {
		return mullvad.DeviceRemoved
	}
	e.Disconnect()
	entry, err := proxy.Start(e.dialSite)
	if err != nil {
		return err
	}
	ctx, cancel := context.WithCancel(context.Background())
	stopped := make(chan struct{})
	e.mu.Lock()
	e.proxy, e.stop, e.stopped = entry, cancel, stopped
	e.mu.Unlock()
	go func() {
		defer close(stopped)
		e.keepConnected(ctx, entry, credentials, addresses, route)
	}()
	return nil
}

func (e *Engine) Disconnect() {
	e.mu.Lock()
	entry, stop, stopped := e.proxy, e.stop, e.stopped
	e.proxy, e.stop, e.stopped = nil, nil, nil
	e.mu.Unlock()
	if entry == nil {
		return
	}
	stop()
	entry.Close()
	<-stopped
	e.emit(State{State: Off})
}

func (e *Engine) emit(state State) {
	if e.options.Emit != nil {
		e.options.Emit(state)
	}
}

func (e *Engine) keepConnected(ctx context.Context, entry *proxy.Proxy, credentials Credentials, addresses []netip.Addr, route Route) {
	report := func(state State) {
		if ctx.Err() == nil {
			state.Port, state.Token = entry.Port, entry.Token
			e.emit(state)
		}
	}
	phase := Connecting
	report(State{State: phase})
	for attempt := 0; ctx.Err() == nil; attempt++ {
		if !pause(ctx, e.options.Waits[min(attempt, len(e.options.Waits)-1)]) {
			return
		}
		active, state, err := e.connectOnce(ctx, credentials, addresses, route)
		if err != nil {
			problem, final := e.explain(ctx, credentials, err)
			if final {
				report(State{State: Failed, Problem: problem})
				return
			}
			report(State{State: phase, Problem: problem})
			continue
		}
		report(state)
		select {
		case <-ctx.Done():
		case <-active.Done():
		}
		e.current.Store(nil)
		active.Close()
		entry.CloseConnections()
		phase, attempt = Reconnecting, -1
		report(State{State: phase, Country: state.Country, City: state.City})
	}
}

func pause(ctx context.Context, wait time.Duration) bool {
	if wait == 0 {
		return ctx.Err() == nil
	}
	select {
	case <-ctx.Done():
		return false
	case <-time.After(wait):
		return true
	}
}

func (e *Engine) explain(ctx context.Context, credentials Credentials, err error) (string, bool) {
	if errors.Is(err, errNoServers) {
		return "no_servers", true
	}
	if errors.Is(err, errNotExit) {
		return "not_protected", false
	}
	if !errors.Is(err, tunnel.ErrNoAnswer) {
		var failure mullvad.Failure
		if errors.As(err, &failure) {
			return string(failure), false
		}
		return "no_answer", false
	}
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	expiry, err := e.api.CheckDevice(ctx, credentials.Account, credentials.DeviceID)
	switch {
	case errors.Is(err, mullvad.DeviceRemoved), errors.Is(err, mullvad.InvalidAccount):
		return err.Error(), true
	case err != nil:
		return string(mullvad.Offline), false
	case expiry.Before(time.Now()):
		return "no_time_left", true
	default:
		return "no_answer", false
	}
}

func (e *Engine) connectOnce(ctx context.Context, credentials Credentials, addresses []netip.Addr, route Route) (*tunnel.Tunnel, State, error) {
	servers, err := e.serverList(ctx)
	if err != nil {
		return nil, State{}, err
	}
	location := route.Location
	if location == "" || location == fastest {
		location, err = e.nearest(ctx, servers)
		if err != nil {
			return nil, State{}, err
		}
	}
	server, ok := servers.Pick(location)
	if !ok {
		return nil, State{}, errNoServers
	}
	active, err := e.reach(ctx, credentials, addresses, route, servers, server)
	if err != nil {
		return nil, State{}, err
	}
	verified, err := e.verify(ctx, active)
	if err != nil {
		active.Close()
		return nil, State{}, err
	}
	e.current.Store(active)
	place := servers.Places[server.Location]
	return active, State{
		State:    Connected,
		Country:  place.Country,
		City:     place.City,
		Server:   server.Hostname,
		Verified: verified,
	}, nil
}

func (e *Engine) reach(ctx context.Context, credentials Credentials, addresses []netip.Addr, route Route, servers *mullvad.ServerList, server mullvad.Server) (*tunnel.Tunnel, error) {
	address := netip.MustParseAddr(server.Address)
	config := tunnel.Config{
		PrivateKey: credentials.PrivateKey,
		Addresses:  addresses,
		DNS:        resolver(servers.WireGuard.DNS, route.Blocking),
		ServerKey:  server.PublicKey,
	}
	if route.Transport != "tcp" {
		config.Server = netip.AddrPortFrom(address, uint16(servers.Port()))
		active, err := tunnel.Open(ctx, config, e.options.Patience)
		if err == nil || route.Transport == "udp" {
			return active, err
		}
	}
	config.OverTCP = true
	for _, port := range e.options.TCPPorts {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		config.Server = netip.AddrPortFrom(address, uint16(port))
		if active, err := tunnel.Open(ctx, config, e.options.Patience); err == nil {
			return active, nil
		}
	}
	return nil, tunnel.ErrNoAnswer
}

func resolver(gateway string, blocking int) netip.Addr {
	if filters := blocking & everyDNSFilter; filters != 0 {
		return netip.AddrFrom4([4]byte{100, 64, 0, byte(filters)})
	}
	address, err := netip.ParseAddr(gateway)
	if err != nil {
		return netip.AddrFrom4([4]byte{10, 64, 0, 1})
	}
	return address
}

func (e *Engine) verify(ctx context.Context, active *tunnel.Tunnel) (bool, error) {
	client := &http.Client{
		Timeout:   8 * time.Second,
		Transport: &http.Transport{DialContext: active.Dial, DisableKeepAlives: true},
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, e.options.Check, nil)
	if err != nil {
		return false, nil
	}
	request.Header.Set("User-Agent", "kite")
	reply, err := client.Do(request)
	if err != nil {
		return false, nil
	}
	defer reply.Body.Close()
	var answer struct {
		Exit *bool `json:"mullvad_exit_ip"`
	}
	err = json.NewDecoder(io.LimitReader(reply.Body, 64<<10)).Decode(&answer)
	if err != nil || answer.Exit == nil {
		return false, nil
	}
	if !*answer.Exit {
		return false, errNotExit
	}
	return true, nil
}

func (e *Engine) nearest(ctx context.Context, servers *mullvad.ServerList) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, e.options.ServerDelay)
	defer cancel()
	candidates := servers.OnePerCity()
	answers := make(chan string, len(candidates))
	for _, server := range candidates {
		go func() {
			address := netip.AddrPortFrom(netip.MustParseAddr(server.Address), uint16(e.options.TCPPorts[0]))
			stream, err := (&net.Dialer{}).DialContext(ctx, "tcp", address.String())
			if err != nil {
				answers <- ""
				return
			}
			stream.Close()
			answers <- server.Location
		}()
	}
	for range candidates {
		if location := <-answers; location != "" {
			return location, nil
		}
	}
	return "", mullvad.Offline
}
