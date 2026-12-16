package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/RL-realhyper/kite/vpn-helper/engine"
)

func TestRepliesNeverRepeatTheAccount(t *testing.T) {
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		w.WriteHeader(http.StatusInternalServerError)
		_, _ = w.Write(body)
	}))
	defer api.Close()
	account := strings.Repeat("0", 16)
	in, feed := io.Pipe()
	out, results := io.Pipe()
	go func() {
		serve(in, results, engine.Options{API: api.URL})
		results.Close()
	}()
	go func() {
		_, _ = io.WriteString(feed, "not json\n")
		_, _ = io.WriteString(feed, `{"id":7,"command":"signIn","account":"`+account+`"}`+"\n")
	}()
	line := make([]byte, 4096)
	size, err := out.Read(line)
	if err != nil {
		t.Fatal(err)
	}
	feed.Close()
	if bytes.Contains(line[:size], []byte(account)) {
		t.Fatal("the reply repeats the account number")
	}
	var answer reply
	if err := json.Unmarshal(line[:size], &answer); err != nil {
		t.Fatal(err)
	}
	if answer.ID != 7 || answer.Problem != "server_problem" || answer.Result != nil {
		t.Fatalf("got %+v", answer)
	}
}
