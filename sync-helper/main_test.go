package main

import (
	"bufio"
	"encoding/json"
	"io"
	"path/filepath"
	"strings"
	"testing"

	"github.com/RL-realhyper/kite/sync-helper/engine"
)

func TestTheBrowserCanTalkToIt(t *testing.T) {
	in, feed := io.Pipe()
	out, results := io.Pipe()
	go func() {
		serve(in, results, engine.Options{})
		results.Close()
	}()
	lines := bufio.NewScanner(out)
	ask := func(message any) map[string]any {
		t.Helper()
		encoded, _ := json.Marshal(message)
		go func() { _, _ = feed.Write(append(encoded, '\n')) }()
		for lines.Scan() {
			var answer map[string]any
			if err := json.Unmarshal(lines.Bytes(), &answer); err != nil {
				t.Fatal(err)
			}
			if answer["id"] != nil {
				return answer
			}
		}
		t.Fatal("no answer")
		return nil
	}
	made := ask(map[string]any{"id": 1, "command": "create"})["result"].(map[string]any)
	if words := strings.Fields(made["code"].(string)); len(words) != 12 {
		t.Fatalf("got %d words", len(words))
	}
	if answer := ask(map[string]any{"id": 2, "command": "join", "code": "wrong words"}); answer["problem"] != "wrong_code" {
		t.Fatalf("got %v", answer["problem"])
	}
	setup := map[string]any{"code": made["code"], "device": made["device"], "name": "Desk", "system": "Linux", "joined": true, "store": filepath.Join(t.TempDir(), "store")}
	if answer := ask(map[string]any{"id": 3, "command": "start", "setup": setup}); answer["problem"] != nil {
		t.Fatalf("got %v", answer["problem"])
	}
	contents := map[string]any{"settings": map[string]any{"theme": 2}}
	if answer := ask(map[string]any{"id": 4, "command": "snapshot", "contents": contents}); answer["problem"] != nil {
		t.Fatalf("got %v", answer["problem"])
	}
	feed.Close()
	for lines.Scan() {
	}
}
