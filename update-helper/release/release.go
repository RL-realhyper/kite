package release

import (
	"crypto/ed25519"
	_ "embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"strconv"
	"strings"
)

const MaxSize = 600 << 20

const downloads = "https://github.com/RL-realhyper/kite/releases/download/"

var (
	ErrSignature = errors.New("bad_signature")
	ErrManifest  = errors.New("bad_manifest")
)

//go:embed key.txt
var keyText string

type File struct {
	Platform string `json:"platform"`
	Arch     string `json:"arch"`
	Kind     string `json:"kind"`
	Name     string `json:"name"`
	URL      string `json:"url"`
	Size     int64  `json:"size"`
	SHA256   string `json:"sha256"`
}

type Release struct {
	Channel string `json:"channel"`
	Version string `json:"version"`
	Files   []File `json:"files"`
}

func Key() (ed25519.PublicKey, error) {
	key, err := base64.StdEncoding.DecodeString(strings.TrimSpace(keyText))
	if err != nil || len(key) != ed25519.PublicKeySize {
		return nil, ErrSignature
	}
	return key, nil
}

func Read(manifest, signature []byte, key ed25519.PublicKey) (Release, error) {
	var found Release
	mark, err := base64.StdEncoding.DecodeString(strings.TrimSpace(string(signature)))
	if err != nil || len(key) != ed25519.PublicKeySize || !ed25519.Verify(key, manifest, mark) {
		return found, ErrSignature
	}
	if json.Unmarshal(manifest, &found) != nil {
		return found, ErrManifest
	}
	return found, nil
}

func (r Release) FileFor(platform, arch, kind string) (File, bool) {
	for _, file := range r.Files {
		if file.Platform == platform && file.Arch == arch && file.Kind == kind && file.safe() {
			return file, true
		}
	}
	return File{}, false
}

func (f File) safe() bool {
	return strings.HasPrefix(f.URL, downloads) && !strings.Contains(f.URL, "..") &&
		len(f.SHA256) == 64 && f.Size > 0 && f.Size <= MaxSize &&
		f.Name != "" && !strings.ContainsAny(f.Name, `/\:`) && !strings.HasPrefix(f.Name, ".")
}

type version struct {
	numbers [3]int
	stage   string
	build   int
}

func parse(text string) (version, bool) {
	var parsed version
	core, rest, early := strings.Cut(text, "-")
	parts := strings.Split(core, ".")
	if len(parts) != 3 {
		return parsed, false
	}
	for i, part := range parts {
		number, err := strconv.Atoi(part)
		if err != nil || number < 0 {
			return parsed, false
		}
		parsed.numbers[i] = number
	}
	if !early {
		return parsed, true
	}
	stage, build, found := strings.Cut(rest, ".")
	number, err := strconv.Atoi(build)
	if !found || err != nil || number < 0 || stage == "" {
		return parsed, false
	}
	parsed.stage, parsed.build = stage, number
	return parsed, true
}

func (r Release) NewerThan(current string) bool {
	now, known := parse(current)
	channel := now.stage
	if channel == "" {
		channel = "stable"
	}
	return known && r.Channel == channel && Newer(current, r.Version)
}

func Newer(current, offered string) bool {
	now, known := parse(current)
	next, valid := parse(offered)
	if !known || !valid {
		return false
	}
	for i := range now.numbers {
		if now.numbers[i] != next.numbers[i] {
			return next.numbers[i] > now.numbers[i]
		}
	}
	if now.stage == "" || next.stage == "" {
		return now.stage != "" && next.stage == ""
	}
	return now.stage == next.stage && next.build > now.build
}
