package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"io"
	"os"
	"sync"

	"github.com/RL-realhyper/kite/sync-helper/code"
	"github.com/RL-realhyper/kite/sync-helper/engine"
	"github.com/RL-realhyper/kite/sync-helper/seal"
	"github.com/RL-realhyper/kite/sync-helper/state"
)

type request struct {
	ID       int            `json:"id"`
	Command  string         `json:"command"`
	Code     string         `json:"code"`
	Setup    engine.Setup   `json:"setup"`
	Contents state.Contents `json:"contents"`
	Tabs     []engine.Tab   `json:"tabs"`
}

type reply struct {
	ID      int           `json:"id,omitempty"`
	Problem string        `json:"problem,omitempty"`
	Result  any           `json:"result,omitempty"`
	Event   *engine.Event `json:"event,omitempty"`
}

type created struct {
	Code   string `json:"code"`
	Device string `json:"device"`
}

func run(e *engine.Engine, r request) (any, error) {
	switch r.Command {
	case "create":
		words, err := code.New()
		if err != nil {
			return nil, err
		}
		device, err := engine.NewDeviceID()
		return created{words, device}, err
	case "join":
		if _, err := code.Secret(r.Code); err != nil {
			return nil, engine.ErrCode
		}
		device, err := engine.NewDeviceID()
		return created{r.Code, device}, err
	case "start":
		return nil, e.Start(r.Setup)
	case "snapshot":
		return nil, e.Snapshot(r.Contents)
	case "tabs":
		return nil, e.OpenTabs(r.Tabs)
	case "stop":
		e.Stop()
		return nil, nil
	case "leave":
		return nil, e.Leave()
	}
	return nil, errors.New("unknown command")
}

func problemName(err error) string {
	for _, known := range []error{engine.ErrCode, engine.ErrFolder, engine.ErrStore, engine.ErrOff} {
		if errors.Is(err, known) {
			return known.Error()
		}
	}
	return "helper_problem"
}

func serve(in io.Reader, out io.Writer, options engine.Options) {
	var mu sync.Mutex
	encoder := json.NewEncoder(out)
	encoder.SetEscapeHTML(false)
	send := func(message reply) {
		mu.Lock()
		defer mu.Unlock()
		_ = encoder.Encode(message)
	}
	options.Emit = func(event engine.Event) { send(reply{Event: &event}) }
	e := engine.New(options)
	defer e.Stop()
	lines := bufio.NewScanner(in)
	lines.Buffer(make([]byte, 64<<10), seal.MaxSize)
	for lines.Scan() {
		var r request
		if json.Unmarshal(lines.Bytes(), &r) != nil || r.ID == 0 {
			continue
		}
		result, err := run(e, r)
		if err != nil {
			send(reply{ID: r.ID, Problem: problemName(err)})
			continue
		}
		send(reply{ID: r.ID, Result: result})
	}
}

func main() {
	serve(os.Stdin, os.Stdout, engine.Options{})
}
