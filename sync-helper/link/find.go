package link

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"net"
	"net/netip"
	"time"
)

const (
	callSize = 4 + tagSize + idSize + versionSize + 2
	tagSize  = 16
	idSize   = 8

	versionSize = 8
)

var (
	group  = &net.UDPAddr{IP: net.IPv4(239, 255, 75, 84), Port: 47584}
	prefix = []byte("KITE")
)

type Call struct {
	From    netip.AddrPort
	Sender  [idSize]byte
	Version [versionSize]byte
}

type Tagger func(use string) []byte

func tagAt(tag Tagger, at time.Time) []byte {
	return tag(fmt.Sprintf("call:%d", at.Unix()/3600))
}

func encodeCall(tag Tagger, at time.Time, sender [idSize]byte, version [versionSize]byte, port uint16) []byte {
	packet := make([]byte, 0, callSize)
	packet = append(packet, prefix...)
	packet = append(packet, tagAt(tag, at)...)
	packet = append(packet, sender[:]...)
	packet = append(packet, version[:]...)
	return binary.BigEndian.AppendUint16(packet, port)
}

func decodeCall(tag Tagger, at time.Time, from netip.Addr, packet []byte) (Call, bool) {
	if len(packet) != callSize || !bytes.HasPrefix(packet, prefix) {
		return Call{}, false
	}
	packet = packet[len(prefix):]
	known := false
	for _, hours := range []time.Duration{-1, 0, 1} {
		known = known || bytes.Equal(packet[:tagSize], tagAt(tag, at.Add(hours*time.Hour)))
	}
	if !known {
		return Call{}, false
	}
	packet = packet[tagSize:]
	var call Call
	copy(call.Sender[:], packet)
	copy(call.Version[:], packet[idSize:])
	call.From = netip.AddrPortFrom(from.Unmap(), binary.BigEndian.Uint16(packet[idSize+versionSize:]))
	return call, true
}

func Nearby(address netip.Addr) bool {
	address = address.Unmap()
	return address.IsPrivate() || address.IsLinkLocalUnicast() || address.IsLoopback()
}

func localNetworks() []net.Interface {
	all, err := net.Interfaces()
	if err != nil {
		return nil
	}
	var usable []net.Interface
	for _, one := range all {
		if one.Flags&net.FlagUp != 0 && one.Flags&net.FlagMulticast != 0 && one.Flags&net.FlagPointToPoint == 0 {
			usable = append(usable, one)
		}
	}
	return usable
}

func Listen(tag Tagger, heard func(Call)) func() {
	var sockets []*net.UDPConn
	for _, network := range localNetworks() {
		socket, err := net.ListenMulticastUDP("udp4", &network, group)
		if err != nil {
			continue
		}
		sockets = append(sockets, socket)
		go func() {
			packet := make([]byte, 512)
			for {
				size, from, err := socket.ReadFromUDPAddrPort(packet)
				if err != nil {
					return
				}
				if call, ok := decodeCall(tag, time.Now(), from.Addr(), packet[:size]); ok && Nearby(from.Addr()) {
					heard(call)
				}
			}
		}()
	}
	return func() {
		for _, socket := range sockets {
			socket.Close()
		}
	}
}

func Announce(tag Tagger, sender [idSize]byte, version [versionSize]byte, port uint16) {
	packet := encodeCall(tag, time.Now(), sender, version, port)
	for _, network := range localNetworks() {
		addresses, err := network.Addrs()
		if err != nil {
			continue
		}
		for _, address := range addresses {
			own, ok := address.(*net.IPNet)
			if !ok || own.IP.To4() == nil {
				continue
			}
			socket, err := net.DialUDP("udp4", &net.UDPAddr{IP: own.IP}, group)
			if err != nil {
				continue
			}
			_, _ = socket.Write(packet)
			socket.Close()
		}
	}
}
