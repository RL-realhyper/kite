package tunnel

import (
	"context"
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"net"
	"net/netip"
	"strconv"
	"strings"
	"sync"
	"time"

	"golang.zx2c4.com/wireguard/conn"
	"golang.zx2c4.com/wireguard/device"
	"golang.zx2c4.com/wireguard/tun/netstack"
)

const (
	packetSize    = 1280
	keepAlive     = 25
	staleAfter    = 200 * time.Second
	checkInterval = 5 * time.Second
)

var ErrNoAnswer = errors.New("the server did not answer")

type Config struct {
	PrivateKey string
	Addresses  []netip.Addr
	DNS        netip.Addr
	ServerKey  string
	Server     netip.AddrPort
	OverTCP    bool
}

type Tunnel struct {
	device  *device.Device
	network *netstack.Net
	done    chan struct{}
	finish  sync.Once
}

func NewKey() (private, public string, err error) {
	key, err := ecdh.X25519().GenerateKey(rand.Reader)
	if err != nil {
		return "", "", err
	}
	encode := base64.StdEncoding.EncodeToString
	return encode(key.Bytes()), encode(key.PublicKey().Bytes()), nil
}

func hexKey(value string) (string, error) {
	key, err := base64.StdEncoding.DecodeString(value)
	if err != nil || len(key) != 32 {
		return "", errors.New("bad key")
	}
	return hex.EncodeToString(key), nil
}

func Open(ctx context.Context, config Config, patience time.Duration) (*Tunnel, error) {
	private, err := hexKey(config.PrivateKey)
	if err != nil {
		return nil, err
	}
	server, err := hexKey(config.ServerKey)
	if err != nil {
		return nil, err
	}
	link, network, err := netstack.CreateNetTUN(config.Addresses, []netip.Addr{config.DNS}, packetSize)
	if err != nil {
		return nil, err
	}
	t := &Tunnel{network: network, done: make(chan struct{})}
	bind := conn.NewDefaultBind()
	if config.OverTCP {
		bind = &tcpBind{server: config.Server, broken: t.end}
	}
	t.device = device.NewDevice(link, bind, device.NewLogger(device.LogLevelSilent, ""))
	settings := fmt.Sprintf(
		"private_key=%s\nreplace_peers=true\npublic_key=%s\nendpoint=%s\nallowed_ip=0.0.0.0/0\nallowed_ip=::/0\npersistent_keepalive_interval=%d\n",
		private, server, config.Server, keepAlive)
	if err := t.device.IpcSet(settings); err != nil {
		t.Close()
		return nil, errors.New("bad tunnel settings")
	}
	if err := t.device.Up(); err != nil {
		t.Close()
		return nil, ErrNoAnswer
	}
	if err := t.waitForHandshake(ctx, patience); err != nil {
		t.Close()
		return nil, err
	}
	go t.watch()
	return t, nil
}

func (t *Tunnel) waitForHandshake(ctx context.Context, patience time.Duration) error {
	ctx, cancel := context.WithTimeout(ctx, patience)
	defer cancel()
	tick := time.NewTicker(50 * time.Millisecond)
	defer tick.Stop()
	for {
		if !t.lastHandshake().IsZero() {
			return nil
		}
		select {
		case <-ctx.Done():
			return ErrNoAnswer
		case <-t.done:
			return ErrNoAnswer
		case <-tick.C:
		}
	}
}

func (t *Tunnel) lastHandshake() time.Time {
	status, err := t.device.IpcGet()
	if err != nil {
		return time.Time{}
	}
	for line := range strings.Lines(status) {
		value, found := strings.CutPrefix(strings.TrimSpace(line), "last_handshake_time_sec=")
		if !found {
			continue
		}
		seconds, err := strconv.ParseInt(value, 10, 64)
		if err == nil && seconds > 0 {
			return time.Unix(seconds, 0)
		}
	}
	return time.Time{}
}

func (t *Tunnel) watch() {
	tick := time.NewTicker(checkInterval)
	defer tick.Stop()
	for {
		select {
		case <-t.done:
			return
		case <-tick.C:
			if time.Since(t.lastHandshake()) > staleAfter {
				t.end()
				return
			}
		}
	}
}

func (t *Tunnel) end() { t.finish.Do(func() { close(t.done) }) }

func (t *Tunnel) Done() <-chan struct{} { return t.done }

func (t *Tunnel) Dial(ctx context.Context, network, address string) (net.Conn, error) {
	return t.network.DialContext(ctx, network, address)
}

func (t *Tunnel) Close() {
	t.end()
	t.device.Close()
}
