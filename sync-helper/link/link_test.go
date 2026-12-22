package link

import (
	"bytes"
	"errors"
	"io"
	"net"
	"net/netip"
	"testing"
	"time"
)

type recorder struct {
	net.Conn
	seen *bytes.Buffer
}

func (r recorder) Write(data []byte) (int, error) {
	r.seen.Write(data)
	return r.Conn.Write(data)
}

func give(data []byte) func() ([]byte, error) {
	return func() ([]byte, error) { return data, nil }
}

func pair(t *testing.T) (net.Conn, net.Conn) {
	t.Helper()
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	a, err := net.Dial("tcp4", listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	b, err := listener.Accept()
	if err != nil {
		t.Fatal(err)
	}
	return a, b
}

func TestTwoDevicesSwap(t *testing.T) {
	a, b := pair(t)
	var seen bytes.Buffer
	large := bytes.Repeat([]byte("private pages "), 60_000)
	got := make(chan []byte, 1)
	go func() {
		received, _ := Swap(b, []byte("code"), false, give([]byte("from b")))
		got <- received
	}()
	received, err := Swap(recorder{a, &seen}, []byte("code"), true, give(large))
	if err != nil || string(received) != "from b" {
		t.Fatalf("got %q %v", received, err)
	}
	if !bytes.Equal(<-got, large) {
		t.Fatal("the large copy arrived broken")
	}
	if bytes.Contains(seen.Bytes(), []byte("private")) {
		t.Fatal("the text is readable on the network")
	}
}

func TestStrangersLearnNothing(t *testing.T) {
	a, b := pair(t)
	asked := false
	failed := make(chan error, 1)
	go func() {
		_, err := Swap(b, []byte("code"), false, func() ([]byte, error) {
			asked = true
			return []byte("private"), nil
		})
		failed <- err
	}()
	if _, err := Swap(a, []byte("guess"), true, give([]byte("hello"))); err == nil {
		t.Fatal("a stranger got in")
	}
	if err := <-failed; !errors.Is(err, ErrStranger) || asked {
		t.Fatalf("got %v, data prepared %t", err, asked)
	}
}

func TestNoiseIsRefused(t *testing.T) {
	a, b := pair(t)
	go func() {
		_, _ = a.Write(bytes.Repeat([]byte{7}, 4096))
		_, _ = io.Copy(io.Discard, a)
	}()
	if _, err := Swap(b, []byte("code"), false, give(nil)); err == nil {
		t.Fatal("noise was accepted")
	}
	a.Close()
}

func tagger(secret string) Tagger {
	return func(use string) []byte {
		tag := make([]byte, tagSize)
		copy(tag, secret+use[len(use)-4:])
		return tag
	}
}

func TestCallsAreOnlyUnderstoodWithTheCode(t *testing.T) {
	now := time.Unix(1_800_000_000, 0)
	from := netip.MustParseAddr("192.168.1.20")
	packet := encodeCall(tagger("mine"), now, [8]byte{1}, [8]byte{2}, 4040)
	call, ok := decodeCall(tagger("mine"), now.Add(50*time.Minute), from, packet)
	if !ok || call.From.String() != "192.168.1.20:4040" || call.Sender != [8]byte{1} || call.Version != [8]byte{2} {
		t.Fatalf("got %+v %t", call, ok)
	}
	if _, ok := decodeCall(tagger("other"), now, from, packet); ok {
		t.Fatal("understood with another code")
	}
	if _, ok := decodeCall(tagger("mine"), now.Add(5*time.Hour), from, packet); ok {
		t.Fatal("an old call was accepted")
	}
	if _, ok := decodeCall(tagger("mine"), now, from, packet[:10]); ok {
		t.Fatal("a cut call was accepted")
	}
}

func TestOnlyNearbyAddresses(t *testing.T) {
	for address, want := range map[string]bool{"192.168.0.4": true, "10.1.2.3": true, "169.254.3.3": true, "127.0.0.1": true, "::ffff:192.168.0.4": true, "8.8.8.8": false, "2001:db8::1": false} {
		if Nearby(netip.MustParseAddr(address)) != want {
			t.Errorf("%s", address)
		}
	}
}

func TestUsableNetworks(t *testing.T) {
	all := []net.Interface{
		{Name: "home", Flags: net.FlagUp | net.FlagMulticast},
		{Name: "asleep", Flags: net.FlagMulticast},
		{Name: "tunnel", Flags: net.FlagUp | net.FlagMulticast | net.FlagPointToPoint},
	}
	kept := usable(all)
	if len(kept) != 1 || kept[0].Name != "home" {
		t.Fatalf("kept %v", kept)
	}
}

func TestSystemChoice(t *testing.T) {
	socket, err := net.ListenMulticastUDP("udp4", systemChoice[0], group)
	if err != nil {
		t.Skip("this computer has no network")
	}
	defer socket.Close()
	for _, address := range ownAddresses(systemChoice[0]) {
		if address.To4() == nil || address.IsUnspecified() {
			t.Fatalf("own address %v", address)
		}
	}
}
