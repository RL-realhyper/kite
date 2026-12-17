package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"io"
	"os"

	"github.com/RL-realhyper/kite/update-helper/install"
	"github.com/RL-realhyper/kite/update-helper/release"
)

type request struct {
	ID        int    `json:"id"`
	Command   string `json:"command"`
	Manifest  string `json:"manifest"`
	Signature string `json:"signature"`
	Current   string `json:"current"`
	File      string `json:"file"`
	Browser   int    `json:"browser"`
	Plan      string `json:"plan"`
}

type reply struct {
	ID      int    `json:"id"`
	Problem string `json:"problem,omitempty"`
	Result  any    `json:"result,omitempty"`
}

type offer struct {
	install.Place
	Newer   bool   `json:"newer"`
	Version string `json:"version"`
	URL     string `json:"url,omitempty"`
	Size    int64  `json:"size,omitempty"`
}

func look(r request, place install.Place) (offer, release.File, error) {
	found := offer{Place: place}
	key, err := release.Key()
	if err != nil {
		return found, release.File{}, err
	}
	list, err := release.Read([]byte(r.Manifest), []byte(r.Signature), key)
	if err != nil {
		return found, release.File{}, err
	}
	found.Version = list.Version
	found.Newer = list.NewerThan(r.Current)
	file, ok := list.FileFor(install.Platform(), install.Arch(), place.Kind)
	if !ok {
		found.Automatic, found.Password = false, false
		return found, file, nil
	}
	found.URL, found.Size = file.URL, file.Size
	return found, file, nil
}

func run(r request, place install.Place) (any, error) {
	switch r.Command {
	case "look":
		found, _, err := look(r, place)
		return found, err
	case "stage":
		found, file, err := look(r, place)
		if err != nil {
			return nil, err
		}
		if !found.Newer || found.URL == "" {
			return nil, install.ErrPlace
		}
		return install.Stage(place, file, r.File, r.Browser)
	case "relaunch":
		return nil, install.Relaunch(r.Plan)
	case "password":
		return nil, install.WithPassword(r.Plan)
	}
	return nil, errors.New("unknown command")
}

func problemName(err error) string {
	for _, known := range []error{release.ErrSignature, release.ErrManifest, install.ErrFile, install.ErrPlace, install.ErrPassword} {
		if errors.Is(err, known) {
			return known.Error()
		}
	}
	return "helper_problem"
}

func serve(in io.Reader, out io.Writer, place install.Place) {
	encoder := json.NewEncoder(out)
	encoder.SetEscapeHTML(false)
	lines := bufio.NewScanner(in)
	lines.Buffer(make([]byte, 64<<10), 1<<20)
	for lines.Scan() {
		var r request
		if json.Unmarshal(lines.Bytes(), &r) != nil || r.ID == 0 {
			continue
		}
		result, err := run(r, place)
		if err != nil {
			_ = encoder.Encode(reply{ID: r.ID, Problem: problemName(err)})
			continue
		}
		_ = encoder.Encode(reply{ID: r.ID, Result: result})
	}
}

func main() {
	if len(os.Args) == 3 && os.Args[1] == "apply" {
		if install.Apply(os.Args[2]) != nil {
			os.Exit(1)
		}
		return
	}
	serve(os.Stdin, os.Stdout, install.Here())
}
