package link

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"net"
	"net/netip"
	"slices"
	"strings"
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

var systemChoice = []*net.Interface{nil}

func localNetworks() []*net.Interface {
	all, err := net.Interfaces()
	if err != nil {
		return systemChoice
	}
	return usable(all)
}

func usable(all []net.Interface) []*net.Interface {
	var kept []*net.Interface
	for _, one := range all {
		if one.Flags&net.FlagUp != 0 && one.Flags&net.FlagMulticast != 0 && one.Flags&net.FlagPointToPoint == 0 {
			kept = append(kept, &one)
		}
	}
	return kept
}

func ownAddresses(network *net.Interface) []net.IP {
	if network == nil {
		return systemAddress()
	}
	addresses, err := network.Addrs()
	if err != nil {
		return nil
	}
	var own []net.IP
	for _, address := range addresses {
		if found, ok := address.(*net.IPNet); ok && found.IP.To4() != nil {
			own = append(own, found.IP)
		}
	}
	return own
}

func systemAddress() []net.IP {
	socket, err := net.DialUDP("udp4", nil, group)
	if err != nil {
		return nil
	}
	defer socket.Close()
	return []net.IP{socket.LocalAddr().(*net.UDPAddr).IP}
}

func Here() string {
	var places []string
	for _, network := range localNetworks() {
		for _, address := range ownAddresses(network) {
			places = append(places, address.String())
		}
	}
	slices.Sort(places)
	return strings.Join(places, " ")
}

func Listen(tag Tagger, heard func(Call)) func() {
	var sockets []*net.UDPConn
	for _, network := range localNetworks() {
		socket, err := net.ListenMulticastUDP("udp4", network, group)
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
		for _, own := range ownAddresses(network) {
			socket, err := net.DialUDP("udp4", &net.UDPAddr{IP: own}, group)
			if err != nil {
				continue
			}
			_, _ = socket.Write(packet)
			socket.Close()
		}
	}
}
