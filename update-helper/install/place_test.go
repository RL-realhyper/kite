package install

import "testing"

func TestFindsHowKiteWasInstalled(t *testing.T) {
	none := func(string) string { return "" }
	local := func(name string) string {
		return map[string]string{"ProgramFiles": `C:\Program Files`, "APPIMAGE": "/home/me/Kite.AppImage"}[name]
	}
	nowhere := func(string) bool { return false }
	has := func(wanted string) func(string) bool { return func(path string) bool { return path == wanted } }
	for _, item := range []struct {
		name, system, self string
		env                func(string) string
		exists             func(string) bool
		kind, target       string
		automatic          bool
	}{
		{"installer", "windows", `C:\Users\me\AppData\Local\Kite Beta\Application\159.0.8154.58\kite-update.exe`, local, nowhere, "setup", `C:\Users\me\AppData\Local\Kite Beta\Application\chrome.exe`, true},
		{"msi", "windows", `C:\Program Files\Kite Beta\Application\159.0.8154.58\kite-update.exe`, local, nowhere, "manual", "", false},
		{"moved", "windows", `D:\Apps\Kite Beta\Application\159.0.8154.58\kite-update.exe`, local, nowhere, "setup", `D:\Apps\Kite Beta\Application\chrome.exe`, true},
		{"network", "windows", `\\nas\Kite Beta\Application\159.0.8154.58\kite-update.exe`, local, nowhere, "manual", "", false},
		{"zip", "windows", `D:\kite\kite-update.exe`, local, nowhere, "manual", "", false},
		{"mac", "darwin", "/Applications/Kite Beta.app/Contents/Frameworks/Kite.framework/Helpers/kite-update", none, nowhere, "dmg", "/Applications/Kite Beta.app", true},
		{"from the disk image", "darwin", "/Volumes/Kite Beta/Kite Beta.app/Contents/kite-update", none, nowhere, "manual", "", false},
		{"translocated", "darwin", "/private/var/folders/x/AppTranslocation/1/d/Kite Beta.app/Contents/kite-update", none, nowhere, "manual", "", false},
		{"appimage", "linux", "/tmp/.mount_KiteAb/opt/kite-update", local, nowhere, "appimage", "/home/me/Kite.AppImage", true},
		{"flatpak", "linux", "/app/kite/kite-update", none, has("/.flatpak-info"), "manual", "", false},
		{"deb", "linux", "/opt/kite-beta/kite-update", none, has("/var/lib/dpkg/info/kite-beta.list"), "deb", "/opt/kite-beta", false},
		{"rpm", "linux", "/opt/kite-beta/kite-update", none, has("/usr/bin/rpm"), "rpm", "/opt/kite-beta", false},
		{"android", "android", "/apex/com.android.runtime/bin/linker64", none, nowhere, "apk", "", false},
		{"unpacked", "linux", "/home/me/kite/kite-update", none, nowhere, "manual", "", false},
	} {
		got := find(item.system, item.self, item.env, item.exists)
		if got.Kind != item.kind || got.Target != item.target || got.Automatic != item.automatic {
			t.Errorf("%s: got %+v", item.name, got)
		}
	}
}
