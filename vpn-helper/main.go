package main

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"io"
	"os"
	"sync"
	"time"

	"github.com/RL-realhyper/kite/vpn-helper/engine"
	"github.com/RL-realhyper/kite/vpn-helper/mullvad"
)

type request struct {
	ID          int                `json:"id"`
	Command     string             `json:"command"`
	Account     string             `json:"account"`
	Credentials engine.Credentials `json:"credentials"`
	Route       engine.Route       `json:"route"`
}

type reply struct {
	ID      int           `json:"id,omitempty"`
	Problem string        `json:"problem,omitempty"`
	Result  any           `json:"result,omitempty"`
	State   *engine.State `json:"state,omitempty"`
}

type signedIn struct {
	Credentials engine.Credentials `json:"credentials"`
	Expiry      int64              `json:"expiry"`
}

type timeLeft struct {
	Expiry int64 `json:"expiry"`
}

type service struct {
	engine *engine.Engine
	turn   sync.Mutex

	mu  sync.Mutex
	out *json.Encoder
}

func (s *service) send(message reply) {
	s.mu.Lock()
	defer s.mu.Unlock()
	_ = s.out.Encode(message)
}

func problemName(err error) string {
	var failure mullvad.Failure
	if errors.As(err, &failure) {
		return string(failure)
	}
	return "helper_problem"
}

func (s *service) run(r request) (any, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	switch r.Command {
	case "locations":
		return s.engine.Countries(ctx)
	case "account":
		expiry, err := s.engine.Account(ctx, r.Credentials)
		return timeLeft{expiry.Unix()}, err
	}
	s.turn.Lock()
	defer s.turn.Unlock()
	switch r.Command {
	case "signIn":
		credentials, expiry, err := s.engine.SignIn(ctx, r.Account)
		return signedIn{credentials, expiry.Unix()}, err
	case "signOut":
		return nil, s.engine.SignOut(ctx, r.Credentials)
	case "connect":
		return nil, s.engine.Connect(r.Credentials, r.Route)
	case "disconnect":
		s.engine.Disconnect()
		return nil, nil
	}
	return nil, errors.New("unknown command")
}

func (s *service) answer(r request) {
	result, err := s.run(r)
	if err != nil {
		s.send(reply{ID: r.ID, Problem: problemName(err)})
		return
	}
	s.send(reply{ID: r.ID, Result: result})
}

func serve(in io.Reader, out io.Writer, options engine.Options) {
	s := &service{out: json.NewEncoder(out)}
	options.Emit = func(state engine.State) { s.send(reply{State: &state}) }
	s.engine = engine.New(options)
	defer s.engine.Disconnect()
	lines := bufio.NewScanner(in)
	lines.Buffer(make([]byte, 4096), 64<<10)
	for lines.Scan() {
		var r request
		if json.Unmarshal(lines.Bytes(), &r) != nil || r.ID == 0 {
			continue
		}
		if r.Command == "connect" || r.Command == "disconnect" {
			s.answer(r)
			continue
		}
		go s.answer(r)
	}
}

func main() {
	serve(os.Stdin, os.Stdout, engine.Options{})
}
