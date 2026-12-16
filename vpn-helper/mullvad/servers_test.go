package mullvad

import (
	"encoding/base64"
	"testing"
)

func sampleServers() *ServerList {
	key := base64.StdEncoding.EncodeToString(make([]byte, 32))
	list := &ServerList{Places: map[string]Place{
		"se-sto": {Country: "Sweden", City: "Stockholm"},
		"se-got": {Country: "Sweden", City: "Gothenburg"},
		"al-tia": {Country: "Albania", City: "Tirana"},
	}}
	list.WireGuard.Ports = [][2]int{{53, 53}, {4000, 4010}, {9, 1}, {60000, 70000}}
	list.WireGuard.Servers = []Server{
		{Hostname: "se-sto-1", Location: "se-sto", Active: true, Address: "192.0.2.1", IncludeInCountry: true, Weight: 100, PublicKey: key},
		{Hostname: "se-got-1", Location: "se-got", Active: true, Address: "192.0.2.2", Weight: 100, PublicKey: key},
		{Hostname: "al-tia-1", Location: "al-tia", Active: true, Address: "192.0.2.3", IncludeInCountry: true, PublicKey: key},
		{Hostname: "off", Location: "al-tia", Address: "192.0.2.4", PublicKey: key},
		{Hostname: "bad-key", Location: "al-tia", Active: true, Address: "192.0.2.5", PublicKey: "short"},
		{Hostname: "bad-address", Location: "al-tia", Active: true, Address: "nope", PublicKey: key},
		{Hostname: "unknown-place", Location: "xx-yyy", Active: true, Address: "192.0.2.6", PublicKey: key},
	}
	list.keepUsable()
	return list
}

func TestOnlyUsableServersStay(t *testing.T) {
	list := sampleServers()
	if len(list.WireGuard.Servers) != 3 {
		t.Fatalf("kept %d servers", len(list.WireGuard.Servers))
	}
	if len(list.WireGuard.Ports) != 2 {
		t.Fatalf("kept ports %v", list.WireGuard.Ports)
	}
}

func TestCountriesAreSorted(t *testing.T) {
	countries := sampleServers().Countries()
	if len(countries) != 2 || countries[0].Code != "al" || countries[1].Name != "Sweden" {
		t.Fatalf("got %+v", countries)
	}
	if cities := countries[1].Cities; len(cities) != 2 || cities[0].Name != "Gothenburg" {
		t.Fatalf("got %+v", cities)
	}
}

func TestPickRespectsLocation(t *testing.T) {
	list := sampleServers()
	for range 200 {
		if server, ok := list.Pick("se"); !ok || server.Hostname != "se-sto-1" {
			t.Fatalf("country pick gave %+v", server)
		}
		if server, ok := list.Pick("se-got"); !ok || server.Hostname != "se-got-1" {
			t.Fatalf("city pick gave %+v", server)
		}
		if port := list.Port(); port != 53 && (port < 4000 || port > 4010) {
			t.Fatalf("picked port %d", port)
		}
	}
	if _, ok := list.Pick("zz"); ok {
		t.Fatal("picked a server in a country that has none")
	}
}

func TestFailureNames(t *testing.T) {
	cases := []struct {
		status int
		body   string
		want   Failure
	}{
		{400, `{"code":"INVALID_ACCOUNT"}`, InvalidAccount},
		{400, `{"code":"MAX_DEVICES_REACHED"}`, TooManyDevices},
		{429, ``, SlowDown},
		{404, ``, DeviceRemoved},
		{500, `<html>`, ServerProblem},
	}
	for _, c := range cases {
		if got := failureFrom(c.status, []byte(c.body)); got != c.want {
			t.Errorf("%d %s gave %s", c.status, c.body, got)
		}
	}
}
