package install

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

type Place struct {
	Kind      string `json:"kind"`
	Target    string `json:"-"`
	Program   string `json:"-"`
	Automatic bool   `json:"automatic"`
	Password  bool   `json:"password"`
}

var platforms = map[string]string{"windows": "windows", "darwin": "macos", "linux": "linux", "android": "android"}

var processors = map[string]string{"amd64": "x64", "arm64": "arm64"}

func Platform() string { return platforms[runtime.GOOS] }

func Arch() string { return processors[runtime.GOARCH] }

func Here() Place {
	self, err := os.Executable()
	if err != nil {
		return Place{Kind: "manual"}
	}
	if real, err := filepath.EvalSymlinks(self); err == nil {
		self = real
	}
	return find(runtime.GOOS, self, os.Getenv, exists)
}

func exists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

func find(system, self string, env func(string) string, exists func(string) bool) Place {
	switch system {
	case "windows":
		return onWindows(self, env)
	case "darwin":
		return onMac(self)
	case "linux":
		return onLinux(self, env, exists)
	case "android":
		return Place{Kind: "apk", Password: true}
	}
	return Place{Kind: "manual"}
}

func onWindows(self string, env func(string) string) Place {
	parts := strings.Split(self, `\`)
	if len(parts) < 4 || len(parts[0]) != 2 || parts[0][1] != ':' || forEveryone(self, env) {
		return Place{Kind: "manual"}
	}
	folder := parts[:len(parts)-2]
	if !strings.EqualFold(folder[len(folder)-1], "Application") {
		return Place{Kind: "manual"}
	}
	program := strings.Join(folder, `\`) + `\chrome.exe`
	return Place{Kind: "setup", Target: program, Program: program, Automatic: true}
}

func forEveryone(self string, env func(string) string) bool {
	for _, name := range []string{"ProgramFiles", "ProgramFiles(x86)", "ProgramW6432"} {
		folder := env(name)
		if folder != "" && strings.HasPrefix(strings.ToLower(self), strings.ToLower(folder+`\`)) {
			return true
		}
	}
	return false
}

func onMac(self string) Place {
	bundle, _, inside := strings.Cut(self, ".app/")
	if !inside || strings.HasPrefix(self, "/Volumes/") || strings.Contains(self, "/AppTranslocation/") {
		return Place{Kind: "manual"}
	}
	bundle += ".app"
	return Place{Kind: "dmg", Target: bundle, Program: bundle, Automatic: true}
}

func onLinux(self string, env func(string) string, exists func(string) bool) Place {
	if exists("/.flatpak-info") {
		return Place{Kind: "manual"}
	}
	if image := env("APPIMAGE"); image != "" && strings.HasPrefix(self, "/tmp/.mount_") {
		return Place{Kind: "appimage", Target: image, Program: image, Automatic: true}
	}
	name, _, packaged := strings.Cut(strings.TrimPrefix(self, "/opt/"), "/")
	if !packaged || !strings.HasPrefix(self, "/opt/kite") {
		return Place{Kind: "manual"}
	}
	program := "/opt/" + name + "/" + name
	switch {
	case exists("/var/lib/dpkg/info/" + name + ".list"):
		return Place{Kind: "deb", Target: "/opt/" + name, Program: program, Password: true}
	case exists("/usr/bin/rpm"):
		return Place{Kind: "rpm", Target: "/opt/" + name, Program: program, Password: true}
	}
	return Place{Kind: "manual"}
}
