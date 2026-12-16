package engine

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/netip"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/RL-realhyper/kite/sync-helper/code"
	"github.com/RL-realhyper/kite/sync-helper/state"
)

type browser struct {
	t      *testing.T
	engine *Engine
	setup  Setup

	mu       sync.Mutex
	contents state.Contents
	devices  []Device
	problem  string
	work     chan struct{}
}

func newCode(t *testing.T) string {
	t.Helper()
	words, err := code.New()
	if err != nil {
		t.Fatal(err)
	}
	return words
}

func open(t *testing.T, name, words, folder string, nearby, joined bool) *browser {
	t.Helper()
	b := &browser{t: t, contents: state.Contents{state.Bookmarks: {}, state.Order: {}, state.Settings: {}}, work: make(chan struct{}, 1)}
	b.setup = Setup{Code: words, Device: name, Name: "Laptop " + name, System: "Linux", Joined: joined, Store: filepath.Join(t.TempDir(), "store"), Folder: folder, Nearby: nearby}
	b.engine = New(Options{FolderEvery: 20 * time.Millisecond, CallEvery: 50 * time.Millisecond, Emit: b.receive})
	if err := b.engine.Start(b.setup); err != nil {
		t.Fatal(err)
	}
	done := make(chan struct{})
	t.Cleanup(func() { b.engine.Stop(); close(done) })
	go func() {
		for {
			select {
			case <-done:
				return
			case <-b.work:
				b.tell()
			}
		}
	}()
	b.tell()
	return b
}

func (b *browser) receive(event Event) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if event.Devices != nil {
		b.devices = event.Devices
	}
	if event.Problem != nil {
		b.problem = *event.Problem
	}
	for collection, items := range event.Changes {
		for id, value := range items {
			if string(value) == "null" {
				delete(b.contents[collection], id)
			} else {
				b.contents[collection][id] = value
			}
		}
	}
	if len(event.Changes) > 0 {
		select {
		case b.work <- struct{}{}:
		default:
		}
	}
}

func (b *browser) tell() {
	b.mu.Lock()
	data, _ := json.Marshal(b.contents)
	b.mu.Unlock()
	var contents state.Contents
	_ = json.Unmarshal(data, &contents)
	_ = b.engine.Snapshot(contents)
}

func (b *browser) bookmark(id, title string) {
	b.mu.Lock()
	value, _ := json.Marshal(state.Bookmark{Title: title, URL: "https://" + id + ".example/?a=1&b=2", Parent: "bar"})
	b.contents[state.Bookmarks][id] = value
	b.mu.Unlock()
	b.tell()
}

func (b *browser) titles() map[string]string {
	b.mu.Lock()
	defer b.mu.Unlock()
	titles := map[string]string{}
	for id, value := range b.contents[state.Bookmarks] {
		var bookmark state.Bookmark
		_ = json.Unmarshal(value, &bookmark)
		titles[id] = bookmark.Title
	}
	return titles
}

func eventually(t *testing.T, what string, true func() bool) {
	t.Helper()
	deadline := time.Now().Add(15 * time.Second)
	for !true() {
		if time.Now().After(deadline) {
			t.Fatalf("never happened: %s", what)
		}
		time.Sleep(10 * time.Millisecond)
	}
}

func (b *browser) has(titles map[string]string) func() bool {
	return func() bool { return reflect.DeepEqual(b.titles(), titles) }
}

func TestThreeDevicesShareAFolder(t *testing.T) {
	folder, words := t.TempDir(), newCode(t)
	a := open(t, "a", words, folder, false, true)
	a.bookmark("one", "First page")
	b := open(t, "b", words, folder, false, false)
	c := open(t, "c", words, folder, false, false)
	b.bookmark("two", "Second page")
	everything := map[string]string{"one": "First page", "two": "Second page"}
	for _, device := range []*browser{a, b, c} {
		eventually(t, "both bookmarks everywhere", device.has(everything))
	}
	c.mu.Lock()
	delete(c.contents[state.Bookmarks], "one")
	c.mu.Unlock()
	c.tell()
	for _, device := range []*browser{a, b, c} {
		eventually(t, "the deletion everywhere", device.has(map[string]string{"two": "Second page"}))
	}
	files, err := os.ReadDir(filepath.Join(folder, folderName))
	if err != nil || len(files) != 3 {
		t.Fatalf("%d files, %v", len(files), err)
	}
	for _, file := range files {
		data, _ := os.ReadFile(filepath.Join(folder, folderName, file.Name()))
		for _, private := range []string{"page", "example", "Laptop", words} {
			if bytes.Contains(data, []byte(private)) || strings.Contains(file.Name(), private) {
				t.Fatalf("%q is readable in the shared folder", private)
			}
		}
	}
}

func (b *browser) address() netip.AddrPort {
	b.engine.mu.Lock()
	defer b.engine.mu.Unlock()
	return netip.AddrPortFrom(netip.MustParseAddr("127.0.0.1"), b.engine.port)
}

func TestDevicesOnTheSameNetwork(t *testing.T) {
	words := newCode(t)
	a := open(t, "a", words, "", true, true)
	b := open(t, "b", words, "", true, false)
	a.bookmark("one", "First page")
	b.bookmark("two", "Second page")
	if !b.engine.Visit(a.address()) {
		t.Fatal("the devices could not talk")
	}
	everything := map[string]string{"one": "First page", "two": "Second page"}
	eventually(t, "both bookmarks on a", a.has(everything))
	eventually(t, "both bookmarks on b", b.has(everything))
	stranger := open(t, "s", newCode(t), "", true, false)
	if stranger.engine.Visit(a.address()) {
		t.Fatal("a device with another code got in")
	}
	if len(stranger.titles()) != 0 {
		t.Fatal("a stranger received bookmarks")
	}
}

func TestWorkDoneWhileClosedIsNotLost(t *testing.T) {
	folder, words := t.TempDir(), newCode(t)
	a := open(t, "a", words, folder, false, true)
	a.bookmark("one", "First page")
	b := open(t, "b", words, folder, false, false)
	eventually(t, "the first bookmark on b", b.has(map[string]string{"one": "First page"}))
	b.tell()
	b.engine.Stop()
	a.bookmark("two", "Second page")
	b.mu.Lock()
	delete(b.contents[state.Bookmarks], "one")
	b.mu.Unlock()
	if err := b.engine.Start(b.setup); err != nil {
		t.Fatal(err)
	}
	b.tell()
	wanted := map[string]string{"two": "Second page"}
	eventually(t, "only the second bookmark on b", b.has(wanted))
	eventually(t, "only the second bookmark on a", a.has(wanted))
}

func TestOpenTabsAndLeaving(t *testing.T) {
	folder, words := t.TempDir(), newCode(t)
	a := open(t, "a", words, folder, false, true)
	b := open(t, "b", words, folder, false, false)
	if err := b.engine.OpenTabs([]Tab{{"A page", "https://open.example/"}, {"Settings", "chrome://settings"}}); err != nil {
		t.Fatal(err)
	}
	tabs := func() []Tab {
		a.mu.Lock()
		defer a.mu.Unlock()
		for _, device := range a.devices {
			if device.ID == "b" && device.Name == "Laptop b" && !device.Self {
				return device.Tabs
			}
		}
		return nil
	}
	eventually(t, "b's web page on a, without its settings page", func() bool {
		return reflect.DeepEqual(tabs(), []Tab{{"A page", "https://open.example/"}})
	})
	if err := b.engine.Leave(); err != nil {
		t.Fatal(err)
	}
	eventually(t, "b gone from a", func() bool {
		a.mu.Lock()
		defer a.mu.Unlock()
		return len(a.devices) == 1
	})
	if _, err := os.Stat(b.setup.Store); !os.IsNotExist(err) {
		t.Fatal("the saved copy stayed behind after leaving")
	}
}

func TestJoiningWaitsForTheBrowsersOwnBookmarks(t *testing.T) {
	folder, words := t.TempDir(), newCode(t)
	a := open(t, "a", words, folder, false, true)
	a.bookmark("a-one", "Same page")
	b := &browser{t: t, contents: state.Contents{state.Bookmarks: {}, state.Order: {}, state.Settings: {}}, work: make(chan struct{}, 1)}
	b.engine = New(Options{FolderEvery: 5 * time.Millisecond, Emit: b.receive})
	setup := Setup{Code: words, Device: "b", Store: filepath.Join(t.TempDir(), "store"), Folder: folder}
	if err := b.engine.Start(setup); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(b.engine.Stop)
	time.Sleep(100 * time.Millisecond)
	value, _ := json.Marshal(state.Bookmark{Title: "Same page", URL: "https://a-one.example/?a=1&b=2", Parent: "bar"})
	b.mu.Lock()
	b.contents[state.Bookmarks]["b-one"] = value
	b.mu.Unlock()
	b.tell()
	same := map[string]string{"a-one": "Same page"}
	eventually(t, "one copy on b", func() bool { b.tell(); return b.has(same)() })
	time.Sleep(100 * time.Millisecond)
	if !a.has(same)() || !b.has(same)() {
		t.Fatalf("the bookmark doubled: %v and %v", a.titles(), b.titles())
	}
}

func TestProblemsAreNamed(t *testing.T) {
	e := New(Options{})
	if err := e.Start(Setup{Code: "not a code", Device: "a"}); err != ErrCode {
		t.Fatalf("got %v", err)
	}
	if err := e.Snapshot(nil); err != ErrOff {
		t.Fatalf("got %v", err)
	}
	missing := filepath.Join(t.TempDir(), "gone")
	a := open(t, "a", newCode(t), missing, false, true)
	eventually(t, "a message about the folder", func() bool {
		a.mu.Lock()
		defer a.mu.Unlock()
		return a.problem == ErrFolder.Error()
	})
	if err := os.Mkdir(missing, 0o700); err != nil {
		t.Fatal(err)
	}
	eventually(t, "the message going away", func() bool {
		a.mu.Lock()
		defer a.mu.Unlock()
		return a.problem == ""
	})
}

func TestADamagedFileIsIgnored(t *testing.T) {
	folder, words := t.TempDir(), newCode(t)
	a := open(t, "a", words, folder, false, true)
	for i := range 5 {
		_ = os.WriteFile(filepath.Join(folder, folderName, fmt.Sprintf("%d%s", i, extension)), bytes.Repeat([]byte{1}, i*1000), 0o600)
	}
	b := open(t, "b", words, folder, false, false)
	b.bookmark("one", "First page")
	eventually(t, "the bookmark despite damaged files", a.has(map[string]string{"one": "First page"}))
}
