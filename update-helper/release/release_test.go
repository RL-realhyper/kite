package release

import (
	"crypto/ed25519"
	"encoding/base64"
	"errors"
	"strings"
	"testing"
)

func signed(t *testing.T, text string) ([]byte, []byte, ed25519.PublicKey) {
	t.Helper()
	public, private, err := ed25519.GenerateKey(nil)
	if err != nil {
		t.Fatal(err)
	}
	return []byte(text), []byte(base64.StdEncoding.EncodeToString(ed25519.Sign(private, []byte(text)))), public
}

const sample = `{"channel":"beta","version":"0.1.0-beta.2","files":[
{"platform":"windows","arch":"x64","kind":"setup","name":"kite.exe","url":"https://github.com/RL-realhyper/kite/releases/download/v0.1.0-beta.2/kite.exe","size":10,"sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},
{"platform":"macos","arch":"arm64","kind":"dmg","name":"kite.dmg","url":"https://evil.example/kite.dmg","size":10,"sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},
{"platform":"linux","arch":"x64","kind":"deb","name":"../kite.deb","url":"https://github.com/RL-realhyper/kite/releases/download/v/kite.deb","size":10,"sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}]}`

func TestReadsOnlySignedLists(t *testing.T) {
	manifest, signature, key := signed(t, sample)
	found, err := Read(manifest, signature, key)
	if err != nil || found.Version != "0.1.0-beta.2" {
		t.Fatalf("got %v %v", found, err)
	}
	changed := []byte(strings.Replace(sample, "beta.2", "beta.3", 1))
	if _, err := Read(changed, signature, key); !errors.Is(err, ErrSignature) {
		t.Fatalf("a changed list was accepted: %v", err)
	}
	if _, err := Read(manifest, []byte("nonsense"), key); !errors.Is(err, ErrSignature) {
		t.Fatalf("a missing signature was accepted: %v", err)
	}
	_, _, other := signed(t, sample)
	if _, err := Read(manifest, signature, other); !errors.Is(err, ErrSignature) {
		t.Fatalf("another key was accepted: %v", err)
	}
	if _, err := Read(manifest, signature, nil); !errors.Is(err, ErrSignature) {
		t.Fatalf("no key was accepted: %v", err)
	}
}

func TestPicksSafeFiles(t *testing.T) {
	manifest, signature, key := signed(t, sample)
	found, _ := Read(manifest, signature, key)
	if _, ok := found.FileFor("windows", "x64", "setup"); !ok {
		t.Fatal("the Windows file is missing")
	}
	if _, ok := found.FileFor("windows", "arm64", "setup"); ok {
		t.Fatal("the wrong processor was accepted")
	}
	if _, ok := found.FileFor("macos", "arm64", "dmg"); ok {
		t.Fatal("a file from another site was accepted")
	}
	if _, ok := found.FileFor("linux", "x64", "deb"); ok {
		t.Fatal("a file name with a path was accepted")
	}
}

func TestNewer(t *testing.T) {
	for _, item := range []struct {
		current, offered string
		want             bool
	}{
		{"0.1.0-beta.1", "0.1.0-beta.2", true},
		{"0.1.0-beta.9", "0.1.0-beta.10", true},
		{"0.1.0-beta.2", "0.1.0-beta.2", false},
		{"0.1.0-beta.2", "0.1.0-beta.1", false},
		{"0.1.0-beta.2", "0.1.0", true},
		{"0.1.0", "0.1.0-beta.3", false},
		{"0.1.9", "0.2.0-beta.1", true},
		{"1.0.0", "0.9.9", false},
		{"0.1.0-beta.1", "", false},
		{"0.1.0-beta.1", "latest", false},
		{"0.1.0-beta.1", "0.1.0-nightly.20261217", false},
	} {
		if got := Newer(item.current, item.offered); got != item.want {
			t.Errorf("Newer(%q, %q) = %v", item.current, item.offered, got)
		}
	}
}

func TestStaysOnItsChannel(t *testing.T) {
	beta := Release{Channel: "beta", Version: "0.1.0-beta.2"}
	stable := Release{Channel: "stable", Version: "0.2.0"}
	if !beta.NewerThan("0.1.0-beta.1") || beta.NewerThan("0.0.9") || stable.NewerThan("0.1.0-beta.1") || !stable.NewerThan("0.1.0") {
		t.Fatal("an update from another channel was offered")
	}
}

func TestShippedKeyIsValid(t *testing.T) {
	if _, err := Key(); err != nil {
		t.Fatal("key.txt does not hold a public key")
	}
}
