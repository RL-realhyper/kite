package mullvad

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"time"
)

const (
	DefaultAPI = "https://api.mullvad.net"
	maxReply   = 8 << 20
)

type Dialer func(ctx context.Context, network, address string) (net.Conn, error)

type Failure string

func (f Failure) Error() string { return string(f) }

const (
	Offline        Failure = "offline"
	InvalidAccount Failure = "invalid_account"
	TooManyDevices Failure = "too_many_devices"
	SlowDown       Failure = "slow_down"
	DeviceRemoved  Failure = "device_removed"
	ServerProblem  Failure = "server_problem"
)

type Client struct {
	base string
	http *http.Client
}

type Device struct {
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	Addresses []string `json:"addresses"`
}

func NewClient(base string, dial Dialer) *Client {
	return &Client{
		base: strings.TrimSuffix(base, "/"),
		http: &http.Client{
			Timeout: 15 * time.Second,
			Transport: &http.Transport{
				DialContext:         dial,
				DisableKeepAlives:   true,
				TLSHandshakeTimeout: 10 * time.Second,
			},
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		},
	}
}

func (c *Client) call(ctx context.Context, method, path, token string, body, result any) error {
	var payload io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			return ServerProblem
		}
		payload = bytes.NewReader(encoded)
	}
	request, err := http.NewRequestWithContext(ctx, method, c.base+path, payload)
	if err != nil {
		return ServerProblem
	}
	request.Header.Set("User-Agent", "kite")
	request.Header.Set("Accept", "application/json")
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		request.Header.Set("Authorization", "Bearer "+token)
	}
	reply, err := c.http.Do(request)
	if err != nil {
		return Offline
	}
	defer reply.Body.Close()
	data, err := io.ReadAll(io.LimitReader(reply.Body, maxReply))
	if err != nil {
		return Offline
	}
	if reply.StatusCode < 200 || reply.StatusCode > 299 {
		return failureFrom(reply.StatusCode, data)
	}
	if result == nil {
		return nil
	}
	if json.Unmarshal(data, result) != nil {
		return ServerProblem
	}
	return nil
}

func failureFrom(status int, data []byte) Failure {
	var problem struct {
		Code string `json:"code"`
	}
	_ = json.Unmarshal(data, &problem)
	code := strings.ToUpper(problem.Code)
	switch {
	case status == http.StatusTooManyRequests || code == "THROTTLED":
		return SlowDown
	case strings.Contains(code, "MAX_DEVICES") || strings.Contains(code, "MAXDEVICES"):
		return TooManyDevices
	case code == "INVALID_ACCOUNT":
		return InvalidAccount
	case status == http.StatusNotFound:
		return DeviceRemoved
	default:
		return ServerProblem
	}
}

func (c *Client) token(ctx context.Context, account string) (string, error) {
	var reply struct {
		AccessToken string `json:"access_token"`
	}
	err := c.call(ctx, http.MethodPost, "/auth/v1/token", "", map[string]string{"account_number": account}, &reply)
	if err != nil {
		return "", err
	}
	if reply.AccessToken == "" {
		return "", ServerProblem
	}
	return reply.AccessToken, nil
}

func (c *Client) AddDevice(ctx context.Context, account, publicKey string) (Device, time.Time, error) {
	token, err := c.token(ctx, account)
	if err != nil {
		return Device{}, time.Time{}, err
	}
	expiry, err := c.expiry(ctx, token)
	if err != nil {
		return Device{}, time.Time{}, err
	}
	var reply struct {
		ID   string `json:"id"`
		Name string `json:"name"`
		IPv4 string `json:"ipv4_address"`
		IPv6 string `json:"ipv6_address"`
	}
	body := map[string]any{"pubkey": publicKey, "hijack_dns": false}
	if err := c.call(ctx, http.MethodPost, "/accounts/v1/devices", token, body, &reply); err != nil {
		return Device{}, time.Time{}, err
	}
	device := Device{ID: reply.ID, Name: reply.Name}
	for _, address := range []string{reply.IPv4, reply.IPv6} {
		if address != "" {
			device.Addresses = append(device.Addresses, address)
		}
	}
	if device.ID == "" {
		return Device{}, time.Time{}, ServerProblem
	}
	if _, err := ParseAddresses(device.Addresses); err != nil {
		return Device{}, time.Time{}, ServerProblem
	}
	return device, expiry, nil
}

func (c *Client) RemoveDevice(ctx context.Context, account, id string) error {
	token, err := c.token(ctx, account)
	if err != nil {
		return err
	}
	err = c.call(ctx, http.MethodDelete, "/accounts/v1/devices/"+id, token, nil, nil)
	if errors.Is(err, DeviceRemoved) {
		return nil
	}
	return err
}

func (c *Client) CheckDevice(ctx context.Context, account, id string) (time.Time, error) {
	token, err := c.token(ctx, account)
	if err != nil {
		return time.Time{}, err
	}
	if err := c.call(ctx, http.MethodGet, "/accounts/v1/devices/"+id, token, nil, nil); err != nil {
		return time.Time{}, err
	}
	return c.expiry(ctx, token)
}

func (c *Client) expiry(ctx context.Context, token string) (time.Time, error) {
	var reply struct {
		Expiry time.Time `json:"expiry"`
	}
	if err := c.call(ctx, http.MethodGet, "/accounts/v1/accounts/me", token, nil, &reply); err != nil {
		return time.Time{}, err
	}
	return reply.Expiry, nil
}

func (c *Client) Servers(ctx context.Context) (*ServerList, error) {
	var list ServerList
	if err := c.call(ctx, http.MethodGet, "/app/v1/relays", "", nil, &list); err != nil {
		return nil, err
	}
	list.keepUsable()
	if len(list.WireGuard.Servers) == 0 {
		return nil, ServerProblem
	}
	return &list, nil
}

func ParseAddresses(values []string) ([]netip.Addr, error) {
	var addresses []netip.Addr
	for _, value := range values {
		if prefix, err := netip.ParsePrefix(value); err == nil {
			addresses = append(addresses, prefix.Addr())
			continue
		}
		address, err := netip.ParseAddr(value)
		if err != nil {
			return nil, err
		}
		addresses = append(addresses, address)
	}
	if len(addresses) == 0 {
		return nil, errors.New("no tunnel address")
	}
	return addresses, nil
}
