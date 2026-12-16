package tunnel

import (
	"encoding/binary"
	"errors"
	"io"
	"net"
	"net/netip"
	"sync"
	"time"

	"golang.zx2c4.com/wireguard/conn"
)

type tcpEndpoint struct{ address netip.AddrPort }

func (e *tcpEndpoint) ClearSrc()           {}
func (e *tcpEndpoint) SrcToString() string { return "" }
func (e *tcpEndpoint) DstToString() string { return e.address.String() }
func (e *tcpEndpoint) DstIP() netip.Addr   { return e.address.Addr() }
func (e *tcpEndpoint) SrcIP() netip.Addr   { return netip.Addr{} }
func (e *tcpEndpoint) DstToBytes() []byte {
	data, _ := e.address.MarshalBinary()
	return data
}

type tcpBind struct {
	server netip.AddrPort
	broken func()

	mu     sync.Mutex
	stream net.Conn
	write  sync.Mutex
}

func (b *tcpBind) Open(uint16) ([]conn.ReceiveFunc, uint16, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.stream != nil {
		return nil, 0, conn.ErrBindAlreadyOpen
	}
	stream, err := net.DialTimeout("tcp", b.server.String(), 8*time.Second)
	if err != nil {
		return nil, 0, err
	}
	b.stream = stream
	return []conn.ReceiveFunc{b.receiver(stream)}, 0, nil
}

func (b *tcpBind) receiver(stream net.Conn) conn.ReceiveFunc {
	endpoint := &tcpEndpoint{b.server}
	return func(packets [][]byte, sizes []int, endpoints []conn.Endpoint) (int, error) {
		size, err := readPacket(stream, packets[0])
		if err != nil {
			if !errors.Is(err, net.ErrClosed) {
				b.broken()
			}
			return 0, net.ErrClosed
		}
		sizes[0] = size
		endpoints[0] = endpoint
		return 1, nil
	}
}

func readPacket(stream io.Reader, packet []byte) (int, error) {
	var header [2]byte
	if _, err := io.ReadFull(stream, header[:]); err != nil {
		return 0, err
	}
	size := int(binary.BigEndian.Uint16(header[:]))
	if size > len(packet) {
		return 0, io.ErrShortBuffer
	}
	return io.ReadFull(stream, packet[:size])
}

func writePacket(stream io.Writer, packet []byte) error {
	if len(packet) > 0xffff {
		return io.ErrShortWrite
	}
	frame := make([]byte, 2+len(packet))
	binary.BigEndian.PutUint16(frame, uint16(len(packet)))
	copy(frame[2:], packet)
	_, err := stream.Write(frame)
	return err
}

func (b *tcpBind) Send(packets [][]byte, _ conn.Endpoint) error {
	b.mu.Lock()
	stream := b.stream
	b.mu.Unlock()
	if stream == nil {
		return net.ErrClosed
	}
	b.write.Lock()
	defer b.write.Unlock()
	for _, packet := range packets {
		if err := writePacket(stream, packet); err != nil {
			return err
		}
	}
	return nil
}

func (b *tcpBind) Close() error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.stream == nil {
		return nil
	}
	err := b.stream.Close()
	b.stream = nil
	return err
}

func (b *tcpBind) SetMark(uint32) error { return nil }
func (b *tcpBind) BatchSize() int       { return 1 }

func (b *tcpBind) ParseEndpoint(value string) (conn.Endpoint, error) {
	address, err := netip.ParseAddrPort(value)
	if err != nil {
		return nil, err
	}
	return &tcpEndpoint{address}, nil
}
