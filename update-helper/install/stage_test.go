//go:build linux || darwin

package install

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"testing"
	"time"

	"github.com/RL-realhyper/kite/update-helper/release"
)

func TestMain(m *testing.M) {
	if len(os.Args) == 3 && os.Args[1] == "apply" {
		if Apply(os.Args[2]) != nil {
			os.Exit(1)
		}
		return
	}
	if recordOpening(os.Args) {
		return
	}
	os.Exit(m.Run())
}

func describe(text string) release.File {
	sum := sha256.Sum256([]byte(text))
	return release.File{Kind: "appimage", Name: "Kite.AppImage", Size: int64(len(text)), SHA256: hex.EncodeToString(sum[:])}
}

func put(t *testing.T, path, text string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(text), 0o755); err != nil {
		t.Fatal(err)
	}
}

func TestReplacesTheFileOnlyAfterKiteCloses(t *testing.T) {
	folder := t.TempDir()
	t.Setenv("XDG_CACHE_HOME", filepath.Join(folder, "cache"))
	t.Setenv("HOME", folder)
	target, fresh, opened := filepath.Join(folder, "Kite.AppImage"), filepath.Join(folder, "download"), filepath.Join(folder, "opened")
	newer := "#!/bin/sh\necho \"$@\" > '" + opened + "'\n"
	put(t, target, "old")
	put(t, fresh, newer)
	browser := exec.Command("sleep", "2")
	if err := browser.Start(); err != nil {
		t.Fatal(err)
	}
	place := Place{Kind: "appimage", Target: target, Program: target, Automatic: true}
	plan, err := Stage(place, describe(newer), fresh, browser.Process.Pid)
	if err != nil {
		t.Fatal(err)
	}
	if err := Relaunch(plan); err != nil {
		t.Fatal(err)
	}
	time.Sleep(700 * time.Millisecond)
	if text, _ := os.ReadFile(target); string(text) != "old" {
		t.Fatal("the file was replaced while Kite was still open")
	}
	_ = browser.Wait()
	for i := 0; i < 50; i++ {
		time.Sleep(100 * time.Millisecond)
		if _, err := os.Stat(opened); err == nil {
			break
		}
	}
	if text, _ := os.ReadFile(target); string(text) != newer {
		t.Fatal("the file was not replaced")
	}
	if runtime.GOOS != "linux" {
		return
	}
	if text, _ := os.ReadFile(opened); string(text) != "--restore-last-session\n" {
		t.Fatalf("Kite was not opened again: %q", text)
	}
}

func TestRefusesChangedFiles(t *testing.T) {
	folder := t.TempDir()
	t.Setenv("XDG_CACHE_HOME", filepath.Join(folder, "cache"))
	t.Setenv("HOME", folder)
	target, fresh := filepath.Join(folder, "Kite.AppImage"), filepath.Join(folder, "download")
	put(t, target, "old")
	put(t, fresh, "bad!")
	place := Place{Kind: "appimage", Target: target, Program: target, Automatic: true}
	if _, err := Stage(place, describe("good"), fresh, os.Getpid()); !errors.Is(err, ErrFile) {
		t.Fatalf("a changed file was accepted: %v", err)
	}
	put(t, fresh, "good and more")
	if _, err := Stage(place, describe("good"), fresh, os.Getpid()); !errors.Is(err, ErrFile) {
		t.Fatalf("a longer file was accepted: %v", err)
	}
	if _, err := Stage(Place{Kind: "manual"}, describe("good"), fresh, os.Getpid()); !errors.Is(err, ErrPlace) {
		t.Fatalf("an unknown place was accepted: %v", err)
	}
	if left, _ := os.ReadDir(filepath.Join(folder, "cache", "kite-update")); len(left) != 0 {
		t.Fatal("a refused update left files behind")
	}
}

func TestPlanNamesStayInside(t *testing.T) {
	for _, id := range []string{"", "..", "../../etc/passwd", "0123456789abcdeg", "0123456789abcdef0"} {
		if err := Relaunch(id); err == nil {
			t.Errorf("%q was accepted", id)
		}
	}
}
