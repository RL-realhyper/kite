package install

import (
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"
)

const openedName = "opened"

func recordOpening(arguments []string) bool {
	self, err := os.Executable()
	if err != nil || len(arguments) != 2 || arguments[1] != "--restore-last-session" {
		return false
	}
	bundle := filepath.Dir(filepath.Dir(filepath.Dir(self)))
	version, _ := os.ReadFile(filepath.Join(bundle, "Contents/Resources/version"))
	return os.WriteFile(filepath.Join(filepath.Dir(bundle), openedName), version, 0o600) == nil
}

func run(t *testing.T, program string, arguments ...string) {
	t.Helper()
	if text, err := exec.Command(program, arguments...).CombinedOutput(); err != nil {
		t.Fatalf("%s: %v\n%s", program, err, text)
	}
}

func makeApp(t *testing.T, bundle, id, version string) {
	t.Helper()
	for _, folder := range []string{"MacOS", "Resources"} {
		if err := os.MkdirAll(filepath.Join(bundle, "Contents", folder), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	self, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	if err := copyFile(self, filepath.Join(bundle, "Contents/MacOS/Kite")); err != nil {
		t.Fatal(err)
	}
	put(t, filepath.Join(bundle, "Contents/Resources/version"), version)
	put(t, filepath.Join(bundle, "Contents/Info.plist"), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>`+id+`</string>
<key>CFBundleExecutable</key><string>Kite</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSUIElement</key><true/>
</dict></plist>
`)
	run(t, "/usr/bin/codesign", "--force", "--sign", "-", bundle)
}

func makeImage(t *testing.T, folder, id string) string {
	t.Helper()
	source := filepath.Join(folder, "source")
	makeApp(t, filepath.Join(source, "Kite.app"), id, "new")
	image := filepath.Join(folder, "download.dmg")
	run(t, "/usr/bin/hdiutil", "create", "-quiet", "-volname", "Kite", "-srcfolder", source, "-format", "UDZO", image)
	return image
}

func stageImage(t *testing.T, target, image string, browser int) (string, error) {
	t.Helper()
	text, err := os.ReadFile(image)
	if err != nil {
		t.Fatal(err)
	}
	file := describe(string(text))
	file.Kind, file.Name = "dmg", "Kite.dmg"
	return Stage(Place{Kind: "dmg", Target: target, Program: target, Automatic: true}, file, image, browser)
}

func TestReplacesAndReopensTheMacApp(t *testing.T) {
	folder := t.TempDir()
	t.Setenv("HOME", folder)
	applications := filepath.Join(folder, "Applications")
	target := filepath.Join(applications, "Kite.app")
	makeApp(t, target, "app.kite.updatetest", "old")
	image := makeImage(t, folder, "app.kite.updatetest")
	browser := exec.Command("sleep", "15")
	if err := browser.Start(); err != nil {
		t.Fatal(err)
	}
	plan, err := stageImage(t, target, image, browser.Process.Pid)
	if err != nil {
		t.Fatal(err)
	}
	if err := Relaunch(plan); err != nil {
		t.Fatal(err)
	}
	version := filepath.Join(target, "Contents/Resources/version")
	if text, _ := os.ReadFile(version); string(text) != "old" {
		t.Fatal("the app was replaced while Kite was still open")
	}
	_ = browser.Process.Kill()
	_ = browser.Wait()
	opened := filepath.Join(applications, openedName)
	for i := 0; i < 300; i++ {
		time.Sleep(100 * time.Millisecond)
		if _, err := os.Stat(opened); err == nil {
			break
		}
	}
	if text, _ := os.ReadFile(version); string(text) != "new" {
		t.Fatalf("the app was not replaced: %q", text)
	}
	if text, _ := os.ReadFile(opened); string(text) != "new" {
		t.Fatalf("the new Kite was not opened again: %q", text)
	}
	run(t, "/usr/bin/codesign", "--verify", "--deep", target)
	left, _ := filepath.Glob(filepath.Join(applications, ".*.app*"))
	if len(left) != 0 {
		t.Fatalf("files were left behind: %v", left)
	}
}

func TestRefusesAnotherMacApp(t *testing.T) {
	folder := t.TempDir()
	t.Setenv("HOME", folder)
	target := filepath.Join(folder, "Applications/Kite.app")
	makeApp(t, target, "app.kite.updatetest", "old")
	if _, err := stageImage(t, target, makeImage(t, folder, "app.other"), os.Getpid()); err == nil {
		t.Fatal("a different app was accepted")
	}
	if text, _ := os.ReadFile(filepath.Join(target, "Contents/Resources/version")); string(text) != "old" {
		t.Fatal("a refused update changed the app")
	}
}
