//go:build !windows

package install

import (
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"time"
)

func startAlone(program string, arguments ...string) error {
	command := exec.Command(program, arguments...)
	command.Dir = "/"
	command.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
	if err := command.Start(); err != nil {
		return err
	}
	return command.Process.Release()
}

func waitFor(process int) {
	for process > 1 && !errors.Is(syscall.Kill(process, 0), syscall.ESRCH) {
		time.Sleep(300 * time.Millisecond)
	}
}

func runQuietly(program string, arguments ...string) error {
	return exec.Command(program, arguments...).Run()
}

func open(plan Plan) error {
	if runtime.GOOS == "darwin" {
		return startAlone("/usr/bin/open", plan.Program, "--args", "--restore-last-session")
	}
	return startAlone(plan.Program, "--restore-last-session")
}

func bundleID(app string) string {
	text, err := exec.Command("/usr/bin/plutil", "-extract", "CFBundleIdentifier", "raw", filepath.Join(app, "Contents/Info.plist")).Output()
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(text))
}

func unpackImage(image, beside, target string) error {
	mount, err := os.MkdirTemp(filepath.Dir(image), "image")
	if err != nil {
		return err
	}
	if err := runQuietly("/usr/bin/hdiutil", "attach", "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", mount, image); err != nil {
		return ErrFile
	}
	defer func() { _ = runQuietly("/usr/bin/hdiutil", "detach", "-force", mount) }()
	apps, _ := filepath.Glob(filepath.Join(mount, "*.app"))
	if len(apps) != 1 || bundleID(apps[0]) == "" || bundleID(apps[0]) != bundleID(target) {
		return ErrFile
	}
	if err := runQuietly("/usr/bin/ditto", apps[0], beside); err != nil {
		return ErrPlace
	}
	if runQuietly("/usr/bin/codesign", "--verify", "--deep", beside) != nil {
		return ErrFile
	}
	return nil
}
