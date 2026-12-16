package mullvad

import (
	"encoding/base64"
	"math/rand/v2"
	"net/netip"
	"slices"
	"strings"
)

type Place struct {
	Country string `json:"country"`
	City    string `json:"city"`
}

type Server struct {
	Hostname         string `json:"hostname"`
	Location         string `json:"location"`
	Active           bool   `json:"active"`
	Address          string `json:"ipv4_addr_in"`
	IncludeInCountry bool   `json:"include_in_country"`
	Weight           int    `json:"weight"`
	PublicKey        string `json:"public_key"`
}

type ServerList struct {
	Places    map[string]Place `json:"locations"`
	WireGuard struct {
		Ports   [][2]int `json:"port_ranges"`
		DNS     string   `json:"ipv4_gateway"`
		Servers []Server `json:"relays"`
	} `json:"wireguard"`
}

type City struct {
	Code string `json:"code"`
	Name string `json:"name"`
}

type Country struct {
	Code   string `json:"code"`
	Name   string `json:"name"`
	Cities []City `json:"cities"`
}

func (l *ServerList) keepUsable() {
	l.WireGuard.Servers = slices.DeleteFunc(l.WireGuard.Servers, func(s Server) bool {
		key, err := base64.StdEncoding.DecodeString(s.PublicKey)
		_, addressErr := netip.ParseAddr(s.Address)
		_, known := l.Places[s.Location]
		return !s.Active || err != nil || len(key) != 32 || addressErr != nil || !known
	})
	l.WireGuard.Ports = slices.DeleteFunc(l.WireGuard.Ports, func(r [2]int) bool {
		return r[0] < 1 || r[1] > 65535 || r[0] > r[1]
	})
}

func (l *ServerList) Countries() []Country {
	var countries []Country
	seen := map[string]bool{}
	for _, server := range l.WireGuard.Servers {
		if seen[server.Location] {
			continue
		}
		seen[server.Location] = true
		place := l.Places[server.Location]
		code, _, _ := strings.Cut(server.Location, "-")
		at := slices.IndexFunc(countries, func(c Country) bool { return c.Code == code })
		if at < 0 {
			countries = append(countries, Country{Code: code, Name: place.Country})
			at = len(countries) - 1
		}
		countries[at].Cities = append(countries[at].Cities, City{Code: server.Location, Name: place.City})
	}
	for _, country := range countries {
		slices.SortFunc(country.Cities, func(a, b City) int { return strings.Compare(a.Name, b.Name) })
	}
	slices.SortFunc(countries, func(a, b Country) int { return strings.Compare(a.Name, b.Name) })
	return countries
}

func (l *ServerList) Pick(location string) (Server, bool) {
	var candidates []Server
	total := 0
	for _, server := range l.WireGuard.Servers {
		country, _, _ := strings.Cut(server.Location, "-")
		if server.Location != location && (country != location || !server.IncludeInCountry) {
			continue
		}
		server.Weight = max(server.Weight, 1)
		total += server.Weight
		candidates = append(candidates, server)
	}
	if total == 0 {
		return Server{}, false
	}
	roll := rand.IntN(total)
	for _, server := range candidates {
		if roll < server.Weight {
			return server, true
		}
		roll -= server.Weight
	}
	return candidates[0], true
}

func (l *ServerList) OnePerCity() []Server {
	var picked []Server
	for _, country := range l.Countries() {
		for _, city := range country.Cities {
			if server, ok := l.Pick(city.Code); ok {
				picked = append(picked, server)
			}
		}
	}
	return picked
}

func (l *ServerList) Port() int {
	total := 0
	for _, ports := range l.WireGuard.Ports {
		total += ports[1] - ports[0] + 1
	}
	if total == 0 {
		return 51820
	}
	roll := rand.IntN(total)
	for _, ports := range l.WireGuard.Ports {
		size := ports[1] - ports[0] + 1
		if roll < size {
			return ports[0] + roll
		}
		roll -= size
	}
	return l.WireGuard.Ports[0][0]
}
